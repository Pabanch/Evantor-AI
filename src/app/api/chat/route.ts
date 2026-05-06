import { NextResponse } from "next/server";
import { chatbotReply } from "@/lib/ai";
import { currentUser } from "@/lib/data";
import type { EventCategory, EventItem, UserProfile } from "@/lib/types";

export async function POST(request: Request) {
  const { message, user } = await request.json();
  const text = String(message ?? "");
  const profile = isUserProfile(user) ? user : currentUser;
  const liveAnswer = await answerLiveEventQuestion(text, profile, request.url);
  if (liveAnswer) return NextResponse.json(liveAnswer);
  return NextResponse.json(await chatbotReply(text, profile));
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

async function answerLiveEventQuestion(message: string, user: UserProfile, requestUrl: string) {
  const normalized = message.toLowerCase();
  if (!isLiveEventQuestion(normalized)) return null;

  const location = extractCity(normalized) ?? user.location;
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
    const matches = filterLiveEvents(data.events ?? [], normalized).slice(0, 5);
    const topic = eventTopic(normalized);
    const used = matches.length ? matches : topic ? [] : (data.events ?? []).slice(0, 5);

    if (!used.length) {
      const nearby = (data.events ?? []).slice(0, 3);
      const nearbyText = nearby.length
        ? `\n\nClosest live listings I did find in ${data.city}:\n${nearby
            .map((event, index) => `${index + 1}. ${event.title} - ${new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.startsAt))}. Source: ${event.sourceUrl}`)
            .join("\n")}`
        : "";
      return {
        answer: `I searched live public event sources for ${topic ? `${topic} events in ` : "events in "}${data.city}, but I could not find a verified upcoming ${topic || "event"} listing right now. Evantor AI only answers from sources with real URLs and future dates, so I won't invent one.${nearbyText}`,
        events: nearby.map((event, index) => ({ id: event.id, title: event.title, reason: "Other verified live listing in this city", score: Math.max(60, 82 - index * 5) })),
        suggestions: [`Try ${data.city} this weekend`, "Search another city", "Show popular events nearby"]
      };
    }

    const lines = used.map((event, index) => {
      const date = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(event.startsAt));
      return `${index + 1}. ${event.title} - ${date}, ${event.address || event.city}. Source: ${event.sourceUrl}`;
    });
    return {
      answer: `I searched the real-time ${data.city} event feed and found ${used.length} verified upcoming ${topic ? `${topic} ` : ""}match${used.length === 1 ? "" : "es"} from ${data.sourceCount} live source${data.sourceCount === 1 ? "" : "s"}.\n\n${lines.join("\n")}`,
      events: used.map((event, index) => ({
        id: event.id,
        title: event.title,
        reason: event.sourceUrl ? "Live source match with official URL" : "Live source match",
        score: Math.max(70, 96 - index * 5)
      })),
      suggestions: [`More events in ${data.city}`, `${topic || "music"} events in Sydney`, `Free events in ${data.city}`]
    };
  } catch {
    return {
      answer: `I tried to search the live event sources for ${location.city}, but the real-time lookup is not reachable right now. Please try again in a moment.`,
      events: [],
      suggestions: ["Try again", "Search another city", "Events near me"]
    };
  }
}

function isLiveEventQuestion(normalized: string) {
  if (/\b(weather|rain|temperature|forecast|profile|account|login|friend request|message|ticket wallet|qr|where do i|how do i)\b/.test(normalized)) return false;
  return /\b(event|events|festival|concert|show|gig|tournament|basketball|cricket|football|music|comedy|market|workshop|conference|meetup|party|tonight|weekend|near me|what's on|what is on)\b/.test(normalized);
}

function extractCity(normalized: string) {
  const match = Object.entries(cityIndex).find(([key]) => normalized.includes(key));
  return match?.[1];
}

function eventTopic(normalized: string) {
  const topics = ["basketball", "cricket", "football", "music", "comedy", "food", "tech", "business", "festival", "market", "workshop", "conference", "party"];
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
      const wordMatch = words.length === 0 || words.some((word) => text.includes(word));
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
