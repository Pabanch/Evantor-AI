import { NextResponse } from "next/server";
import { chatbotReply } from "@/lib/ai";
import { currentUser, events as catalogEvents } from "@/lib/data";
import type { EventCategory, EventItem, UserProfile } from "@/lib/types";

export async function POST(request: Request) {
  const { message, user, history } = await request.json();
  const text = String(message ?? "");
  const profile = isUserProfile(user) ? user : currentUser;
  const eventContext = await buildEventContext(text, profile, request.url);
  const geminiAnswer = await answerWithGemini(text, profile, Array.isArray(history) ? history : [], eventContext);
  if (geminiAnswer) {
    return NextResponse.json({
      answer: geminiAnswer,
      events: eventContext.events.map((event, index) => ({
        id: event.id,
        title: event.title,
        reason: event.sourceUrl ? "Matched from Evantor AI event data with a source URL" : "Matched from Evantor AI event catalog",
        score: Math.max(70, 96 - index * 5)
      })),
      suggestions: eventContext.suggestions.length ? eventContext.suggestions : ["Find events near me", "Ask anything", "Open map distance view"]
    });
  }

  if (eventContext.fallbackAnswer) {
    return NextResponse.json({
      answer: eventContext.fallbackAnswer,
      events: eventContext.events.map((event, index) => ({
        id: event.id,
        title: event.title,
        reason: event.sourceUrl ? "Verified event source match" : "Catalog event match",
        score: Math.max(70, 94 - index * 5)
      })),
      suggestions: eventContext.suggestions.length ? eventContext.suggestions : ["Search another city", "Events near me", "Ask a general question"]
    });
  }

  const fallback = await chatbotReply(text, profile);
  if (fallback.answer) return NextResponse.json(fallback);

  return NextResponse.json(
    {
      answer: "e-vento could not reach Gemini properly just now. Please try again in a moment.",
      events: [],
      suggestions: ["Try again", "Ask a shorter question", "Check live events"]
    },
    { status: 503 }
  );
}

function isUserProfile(value: unknown): value is UserProfile {
  return Boolean(value && typeof value === "object" && "id" in value && "interests" in value && "location" in value);
}

type CityEventResponse = {
  city: string;
  updatedAt: string;
  sourceCount: number;
  sources: Array<{ name: string; count: number; status: string }>;
  events: EventItem[];
};

type ChatHistoryItem = {
  role?: "user" | "assistant";
  text?: string;
};

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
};

type EventContext = {
  summary: string;
  events: EventItem[];
  suggestions: string[];
  fallbackAnswer: string;
};

async function answerWithGemini(message: string, user: UserProfile, history: ChatHistoryItem[], eventContext: EventContext) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return "";

  const contents = [
    ...history
      .filter((item) => item.text && (item.role === "user" || item.role === "assistant"))
      .slice(-8)
      .map((item) => ({
        role: item.role === "assistant" ? "model" : "user",
        parts: [{ text: String(item.text).slice(0, 1600) }]
      })),
    { role: "user", parts: [{ text: message.slice(0, 2400) }] }
  ];

  try {
    const models = [process.env.GEMINI_MODEL, "gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"].filter(Boolean) as string[];
    for (const model of [...new Set(models)]) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: buildGeminiSystemInstruction(user, eventContext) }]
          },
          contents,
          generationConfig: {
            temperature: 0.72,
            topP: 0.9,
            maxOutputTokens: 900
          }
        })
      });
      if (!response.ok) continue;
      const data = (await response.json()) as GeminiResponse;
      const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim() ?? "";
      if (text) return text;
    }
    return "";
  } catch {
    return "";
  }
}

function buildGeminiSystemInstruction(user: UserProfile, eventContext: EventContext) {
  return `You are e-vento, Evantor AI's assistant inside the event app.

Identity and product context:
- The app has Timeline, Messages, Map distance measuring, Profile, Organizer mode, MIT Events, notifications, friend requests, and live city event discovery.
- The AI chat is opened from a floating bottom-right button and displayed in a Messenger-style conversation UI.
- Timeline/event answers should respect real event data. If a user asks for live events, the server may answer before you; if you answer, do not invent official events or URLs.
- For event questions, use the Evantor event context below first. If the context has a matching event, answer from it with date, city, venue, source, and a short recommendation. If the context has no match, say you could not verify an upcoming listing in the app/live feed and then give a cautious general answer.
- If a user asks "when is the next Metallica concert" or similar, check the context for Metallica, tribute, rock, stadium, and music matches before answering.
- The Map feature measures event distance from the user's current discovery location and estimates travel time.
- Messages is the friend chat area. Profile is only account details and summary.

User context:
- Name/avatar: ${user.name} / ${user.avatar}
- Location: ${user.location.label ?? user.location.city}
- Interests: ${user.interests.join(", ")}
- Budget: ${user.budget}
- Preferences: ${user.eventTypePreferences.join(", ")}
- Booked events: ${user.bookedEventIds.length}

Evantor event/app context for this exact request:
${eventContext.summary || "No event-specific context was needed for this request."}

Conversation style:
- Be warm, concise, emotionally intelligent, and practical.
- Use a calm modern tone. No fake hype, no toxic positivity, no pressure.
- Help with events, planning, messages, profile, organizer advice, map distance, routines, and app navigation.
- Also answer normal general-knowledge questions like Gemini would: science, coding, writing, studying, explanations, brainstorming, travel, food, creativity, and everyday decisions.
- Do not force every answer back to events. If the user asks a random question, answer it directly first, then optionally offer a short app-relevant follow-up only if useful.
- For general knowledge, be clear and accurate. Correct obvious mistakes in the user query gently.
- For current facts outside the supplied Evantor event/live context, say when you cannot verify live/current information instead of pretending.
- If the user asks about health, stress, migraines, or exhaustion, give gentle non-medical support and suggest professional help or urgent care for severe or worrying symptoms.
- Do not claim to be a doctor, therapist, lawyer, or financial adviser.
- Keep answers short unless the user asks for depth.`;
}

const cityIndex: Record<string, { city: string; lat: number; lng: number }> = {
  melbourne: { city: "Melbourne", lat: -37.8136, lng: 144.9631 },
  sydney: { city: "Sydney", lat: -33.8688, lng: 151.2093 },
  brisbane: { city: "Brisbane", lat: -27.4698, lng: 153.0251 },
  perth: { city: "Perth", lat: -31.9523, lng: 115.8613 },
  adelaide: { city: "Adelaide", lat: -34.9285, lng: 138.6007 },
  canberra: { city: "Canberra", lat: -35.2809, lng: 149.13 },
  hobart: { city: "Hobart", lat: -42.8821, lng: 147.3272 },
  darwin: { city: "Darwin", lat: -12.4634, lng: 130.8456 },
  "gold coast": { city: "Gold Coast", lat: -28.0167, lng: 153.4 },
  newcastle: { city: "Newcastle", lat: -32.9283, lng: 151.7817 },
  wollongong: { city: "Wollongong", lat: -34.4278, lng: 150.8931 },
  geelong: { city: "Geelong", lat: -38.1499, lng: 144.3617 },
  cairns: { city: "Cairns", lat: -16.9186, lng: 145.7781 },
  townsville: { city: "Townsville", lat: -19.259, lng: 146.8169 },
  auckland: { city: "Auckland", lat: -36.8509, lng: 174.7645 },
  wellington: { city: "Wellington", lat: -41.2924, lng: 174.7787 },
  christchurch: { city: "Christchurch", lat: -43.5321, lng: 172.6362 },
  hamilton: { city: "Hamilton", lat: -37.787, lng: 175.2793 },
  tauranga: { city: "Tauranga", lat: -37.6878, lng: 176.1651 },
  dunedin: { city: "Dunedin", lat: -45.8788, lng: 170.5028 },
  queenstown: { city: "Queenstown", lat: -45.0312, lng: 168.6626 },
  dhaka: { city: "Dhaka", lat: 23.8103, lng: 90.4125 }
};

async function buildEventContext(message: string, user: UserProfile, requestUrl: string): Promise<EventContext> {
  const normalized = message.toLowerCase();
  if (!isEventOrAppQuestion(normalized)) {
    return { summary: "", events: [], suggestions: [], fallbackAnswer: "" };
  }

  if (!isLiveEventQuestion(normalized)) {
    return {
      summary:
        "This is an app/navigation question. Relevant app facts: Timeline is for event discovery and filters; Map measures distance and travel context from the user's selected location; Messages is friend chat; Profile manages preferences; Organizer mode shows dashboard, analytics, AI planning suggestions, and event operations; MIT Events lists MIT Melbourne event items; booked states affect recommendations.",
      events: [],
      suggestions: ["Open map distance view", "Update profile interests", "Switch to organizer mode"],
      fallbackAnswer: ""
    };
  }

  const location = extractCity(normalized) ?? user.location;
  const topic = eventTopic(normalized);
  const catalogMatches = filterLiveEvents(catalogEvents, normalized).slice(0, 6);
  const contextLines: string[] = [];
  const suggestions = ["Events near me", "Open map distance view", "Ask about this app"];
  let liveMatches: EventItem[] = [];
  let sourceCount = 0;
  let liveCity = location.city;

  if (catalogMatches.length) {
    contextLines.push(`Matching events already in Evantor AI catalog/system:`);
    contextLines.push(...catalogMatches.map((event, index) => formatEventContextLine(event, index + 1)));
  }

  if (!isLiveEventQuestion(normalized)) {
    return {
      summary: contextLines.join("\n"),
      events: catalogMatches,
      suggestions,
      fallbackAnswer: catalogMatches.length ? deterministicEventAnswer(catalogMatches, "Evantor AI catalog") : ""
    };
  }

  const params = new URLSearchParams({
    city: location.city,
    lat: String(location.lat),
    lng: String(location.lng)
  });
  const url = new URL(`/api/city-events?${params.toString()}`, requestUrl);

  try {
    const response = await fetch(url, { next: { revalidate: 120 } });
    if (!response.ok) throw new Error("Live event search failed");
    const data = (await response.json()) as CityEventResponse;
    liveCity = data.city;
    sourceCount = data.sourceCount;
    const matches = filterLiveEvents(data.events ?? [], normalized).slice(0, 6);
    liveMatches = matches.length ? matches : topic ? [] : (data.events ?? []).slice(0, 5);

    contextLines.push(
      `Live event lookup: searched ${data.city}; ${data.sourceCount} source${data.sourceCount === 1 ? "" : "s"} returned listings.`
    );
    if (liveMatches.length) {
      contextLines.push(`Matching live/upcoming listings:`);
      contextLines.push(...liveMatches.map((event, index) => formatEventContextLine(event, index + 1)));
    } else {
      contextLines.push(`No verified upcoming live listing matched "${topic || message}" in ${data.city}. Do not invent a specific date, price, venue, or URL.`);
      const nearby = (data.events ?? []).slice(0, 3);
      if (nearby.length) {
        contextLines.push(`Other nearby live listings in ${data.city}, not exact topic matches:`);
        contextLines.push(...nearby.map((event, index) => formatEventContextLine(event, index + 1)));
      }
      liveMatches = topic ? [] : nearby;
    }
  } catch {
    contextLines.push(`Live event lookup for ${location.city} failed. If answering an event question, use catalog/system matches if available and mention the live feed could not be reached.`);
  }

  const combined = dedupeEvents([...catalogMatches, ...liveMatches]).slice(0, 8);
  return {
    summary: contextLines.join("\n"),
    events: combined,
    suggestions: [`More events in ${liveCity}`, topic ? `${topic} events in Melbourne` : "Music events in Melbourne", "Ask a random question"],
    fallbackAnswer:
      combined.length > 0
        ? deterministicEventAnswer(combined, sourceCount ? `${liveCity} live feed and Evantor AI catalog` : "Evantor AI catalog")
        : `I could not verify an upcoming ${topic || "event"} listing in the current Evantor AI event sources. I can still help explain what to search for or try another city.`
  };
}

function isEventOrAppQuestion(normalized: string) {
  return (
    isLiveEventQuestion(normalized) ||
    /\b(app|evantor|e-vento|evento|profile|map|messages|friend|organizer|dashboard|analytics|ticket|qr|login|account)\b/.test(normalized)
  );
}

function isLiveEventQuestion(normalized: string) {
  if (/\b(weather|rain|temperature|forecast|profile|account|login|friend request|message|ticket wallet|qr|where do i|how do i)\b/.test(normalized)) return false;
  const hasEventNoun = /\b(event|events|festival|concert|gig|tour|show|tournament|basketball|cricket|football|comedy|market|workshop|conference|meetup|party)\b/.test(normalized);
  const hasDiscoveryIntent = /\b(near me|what's on|what is on|this weekend|tonight|happening|find|search|any)\b/.test(normalized);
  const knownPerformerIntent = /\b(metallica|guns n roses|g n r|gnr|rams|49ers|australia v england|melbourne cup)\b/.test(normalized);
  return hasEventNoun || knownPerformerIntent || (hasDiscoveryIntent && /\b(event|events|music|food|tech|art|sports|wellness|business)\b/.test(normalized));
}

function extractCity(normalized: string) {
  const match = Object.entries(cityIndex).find(([key]) => normalized.includes(key));
  return match?.[1];
}

function eventTopic(normalized: string) {
  const topics = [
    "metallica",
    "guns n roses",
    "basketball",
    "cricket",
    "football",
    "music",
    "comedy",
    "food",
    "tech",
    "business",
    "festival",
    "market",
    "workshop",
    "conference",
    "party"
  ];
  return topics.find((topic) => normalized.includes(topic)) ?? "";
}

function filterLiveEvents(events: EventItem[], normalized: string) {
  const category = categoryFromMessage(normalized);
  const words = normalized
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !["event", "events", "there", "with", "this", "that", "near", "show", "find", "any", "the"].includes(word));
  return events
    .filter((event) => {
      const text = `${event.title} ${event.description} ${event.category} ${event.tags.join(" ")} ${event.city}`.toLowerCase();
      const categoryMatch = !category || event.category === category;
      const wordMatch = words.length === 0 || words.some((word) => text.includes(word)) || knownAliasMatch(event, normalized);
      return categoryMatch && wordMatch;
    })
    .sort((a, b) => eventScore(b, words, category) - eventScore(a, words, category));
}

function categoryFromMessage(normalized: string): EventCategory | undefined {
  if (/\b(ai|tech|startup|software|hackathon)\b/.test(normalized)) return "Tech";
  if (/\b(music|concert|gig|dj|jazz)\b/.test(normalized)) return "Music";
  if (/\b(sport|basketball|cricket|football|rugby|soccer|tournament)\b/.test(normalized)) return "Sports";
  if (/\b(food|cake|birthday|brunch|dinner|market)\b/.test(normalized)) return "Food";
  if (/\b(art|theatre|film|comedy|poetry|culture)\b/.test(normalized)) return "Arts";
  if (/\b(business|networking|conference|career)\b/.test(normalized)) return "Business";
  if (/\b(yoga|wellness|health|fitness)\b/.test(normalized)) return "Wellness";
  return undefined;
}

function eventScore(event: EventItem, words: string[], category?: EventCategory) {
  const text = `${event.title} ${event.description} ${event.tags.join(" ")}`.toLowerCase();
  const keywordScore = words.reduce((score, word) => score + (text.includes(word) ? 10 : 0), 0);
  const categoryScore = category && event.category === category ? 18 : 0;
  const soonScore = Math.max(0, 30 - Math.floor((new Date(event.startsAt).getTime() - Date.now()) / 86400000));
  return keywordScore + categoryScore + soonScore;
}

function knownAliasMatch(event: EventItem, normalized: string) {
  const text = `${event.title} ${event.description} ${event.tags.join(" ")}`.toLowerCase();
  if (normalized.includes("metallica") && text.includes("metallica")) return true;
  if ((normalized.includes("guns n roses") || normalized.includes("gnr") || normalized.includes("g n r")) && text.includes("guns n roses")) return true;
  if (normalized.includes("melbourne cup") && text.includes("melbourne cup")) return true;
  if (normalized.includes("nfl") && text.includes("nfl")) return true;
  return false;
}

function formatEventContextLine(event: EventItem, index: number) {
  const date = new Intl.DateTimeFormat("en-AU", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Australia/Sydney"
  }).format(new Date(event.startsAt));
  const price = event.priceLabel ?? (event.price === 0 ? "Free" : `$${event.price}`);
  return `${index}. ${event.title} | ${date} | ${event.address || event.city} | ${price} | category ${event.category} | source ${event.sourceUrl || "Evantor catalog"}`;
}

function deterministicEventAnswer(events: EventItem[], sourceLabel: string) {
  const lines = events.slice(0, 5).map((event, index) => {
    const date = new Intl.DateTimeFormat("en-AU", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Australia/Sydney"
    }).format(new Date(event.startsAt));
    return `${index + 1}. ${event.title} - ${date}, ${event.address || event.city}. ${event.sourceUrl ? `Source: ${event.sourceUrl}` : "Source: Evantor AI catalog."}`;
  });
  return `I found these relevant upcoming matches from ${sourceLabel}:\n\n${lines.join("\n")}`;
}

function dedupeEvents(events: EventItem[]) {
  const seen = new Set<string>();
  return events.filter((event) => {
    const key = `${event.title.toLowerCase()}-${event.startsAt}-${event.sourceUrl || event.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
