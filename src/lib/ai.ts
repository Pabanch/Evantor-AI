import { currentUser, demoUsers, events, getEvent, organizerTrend } from "@/lib/data";
import { distanceKm } from "@/lib/geo";
import type { CrowdPrediction, EventCategory, EventItem, Recommendation, UserProfile } from "@/lib/types";

const categorySynonyms: Record<string, EventCategory> = {
  ai: "Tech",
  tech: "Tech",
  startup: "Tech",
  music: "Music",
  jazz: "Music",
  food: "Food",
  dinner: "Food",
  sport: "Sports",
  football: "Sports",
  yoga: "Wellness",
  wellness: "Wellness",
  business: "Business"
};

export function rankEvents(user: UserProfile = currentUser, pool: EventItem[] = events): Recommendation[] {
  const collaborativeScores = collaborativeFilteringScores(user);
  return pool
    .map((event) => {
      const km = distanceKm(user.location, event);
      const popularity = normalize(event.interested + event.booked * 4 + event.views / 20, 0, 120000);
      const location = locationAffinity(km);
      const category = user.interests.includes(event.category) ? 1 : 0.18;
      const localInterestMatch = location >= 0.72 && category >= 0.9 ? 1 : 0;
      const collaborative = collaborativeScores.get(event.id) ?? 0;
      const behavior =
        event.tags.some((tag) => user.searchHistory.join(" ").toLowerCase().includes(tag)) ||
        user.eventTypePreferences.some((pref) => event.tags.includes(pref))
          ? 1
          : 0.35;
      const scarcity = event.capacity - event.booked < event.capacity * 0.2 ? 0.7 : 0.35;
      const score = Math.round(
        (localInterestMatch * 0.28 +
          location * 0.27 +
          category * 0.24 +
          behavior * 0.09 +
          collaborative * 0.07 +
          popularity * 0.04 +
          scarcity * 0.01) *
          100
      );
      const reason = reasonFor(event, user, location, category, behavior, collaborative, km);
      const model: Recommendation["model"] = localInterestMatch ? "hybrid" : collaborative > 0.65 ? "collaborative" : "cold-start";
      return { event, score, reason, model, km, localInterestMatch };
    })
    .sort((a, b) => {
      if (b.localInterestMatch !== a.localInterestMatch) return Number(b.localInterestMatch) - Number(a.localInterestMatch);
      if (Math.abs(a.km - b.km) > 8 && b.score - a.score < 8) return a.km - b.km;
      return b.score - a.score;
    })
    .map(({ event, score, reason, model }) => ({ event, score, reason, model }));
}

function locationAffinity(km: number) {
  if (km <= 5) return 1;
  if (km <= 15) return 0.92;
  if (km <= 30) return 0.78;
  if (km <= 75) return 0.52;
  if (km <= 250) return 0.28;
  return 0.08;
}

export function collaborativeFilteringScores(user: UserProfile, peers: UserProfile[] = demoUsers) {
  const scores = new Map<string, number>();
  const userVector = userInteractionSet(user);

  peers
    .filter((peer) => peer.id !== user.id)
    .map((peer) => ({ peer, similarity: jaccard(userVector, userInteractionSet(peer)) }))
    .filter(({ similarity }) => similarity > 0)
    .forEach(({ peer, similarity }) => {
      [...peer.savedEventIds, ...peer.bookedEventIds, ...peer.bookedEventIds].forEach((eventId) => {
        if (userVector.has(eventId)) return;
        scores.set(eventId, (scores.get(eventId) ?? 0) + similarity);
      });
    });

  const max = Math.max(0, ...scores.values());
  if (!max) return scores;
  scores.forEach((value, key) => scores.set(key, value / max));
  return scores;
}

function userInteractionSet(user: UserProfile) {
  return new Set([...user.interests, ...user.eventTypePreferences, ...user.savedEventIds, ...user.bookedEventIds, ...user.followingOrganizerIds]);
}

function jaccard(a: Set<string>, b: Set<string>) {
  const union = new Set([...a, ...b]);
  if (!union.size) return 0;
  const intersection = [...a].filter((value) => b.has(value)).length;
  return intersection / union.size;
}

export function similarEvents(eventId: string) {
  const event = getEvent(eventId);
  if (!event) return [];
  return events
    .filter((candidate) => candidate.id !== eventId)
    .map((candidate) => ({
      event: candidate,
      score:
        (candidate.category === event.category ? 45 : 0) +
        candidate.tags.filter((tag) => event.tags.includes(tag)).length * 18 +
        Math.max(0, 20 - distanceKm(event, candidate)),
      reason:
        candidate.category === event.category
          ? `Similar ${event.category.toLowerCase()} audience and overlapping tags`
          : "Nearby audience overlap and engagement similarity",
      model: "embedding" as const
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export function parseSmartSearch(query: string) {
  const normalized = query.toLowerCase();
  const category = Object.entries(categorySynonyms).find(([key]) => normalized.includes(key))?.[1];
  const freeOnly = normalized.includes("free") || normalized.includes("cheap");
  const tonight = normalized.includes("tonight");
  const weekend = normalized.includes("weekend");
  const nearMe = normalized.includes("near me") || normalized.includes("nearby");
  return { category, freeOnly, tonight, weekend, nearMe };
}

export function searchEvents(query: string, user: UserProfile = currentUser) {
  const intent = parseSmartSearch(query);
  const ranked = rankEvents(user);
  const words = query.toLowerCase().split(/\s+/).filter((word) => word.length > 2);
  return ranked.filter(({ event }) => {
    const text = `${event.title} ${event.description} ${event.category} ${event.tags.join(" ")}`.toLowerCase();
    const categoryMatch = !intent.category || event.category === intent.category;
    const priceMatch = !intent.freeOnly || event.price <= 25;
    const textMatch = words.length === 0 || words.some((word) => text.includes(word));
    return categoryMatch && priceMatch && textMatch;
  }).sort((a, b) => searchRelevance(b.event, words) - searchRelevance(a.event, words));
}

function searchRelevance(event: EventItem, words: string[]) {
  const title = event.title.toLowerCase();
  const tags = event.tags.join(" ").toLowerCase();
  const description = event.description.toLowerCase();
  return words.reduce((score, word) => {
    if (title.includes(word)) return score + 5;
    if (tags.includes(word)) return score + 4;
    if (description.includes(word)) return score + 2;
    return score;
  }, 0);
}

export function predictCrowd(event: EventItem): CrowdPrediction {
  const demandRatio = event.booked / event.capacity;
  const trendLift = event.interested / Math.max(event.views, 1);
  const venueScale = getVenueScale(event);
  const sourceReliability = event.sourceUrl ? 1.08 : 1;
  const interestConversion = event.capacity > 10000 ? 0.08 : event.capacity > 1000 ? 0.16 : 0.28;
  const clickConversion = event.capacity > 10000 ? 0.05 : event.capacity > 1000 ? 0.1 : 0.18;
  const projectedDemand = event.booked + event.interested * interestConversion + event.clicks * clickConversion;
  const attendanceRate = event.category === "Music" ? 0.93 : event.tags.includes("nfl") ? 0.96 : event.tags.includes("cricket") ? 0.88 : 0.9;
  const expectedAttendance = Math.min(
    event.capacity,
    Math.max(
      event.booked,
      Math.round(projectedDemand * attendanceRate * venueScale * sourceReliability)
    )
  );
  const selloutProbability = getSelloutProbability(event, expectedAttendance);
  return {
    expectedAttendance,
    peakArrivalTime: getPeakArrivalTime(event),
    noShowProbability: Number(getNoShowProbability(event, demandRatio, expectedAttendance).toFixed(2)),
    selloutProbability: Number(selloutProbability.toFixed(2)),
    demandForecast: organizerTrend.map((point, index) => ({
      ...point,
      joins: Math.round((expectedAttendance / 7) * (0.72 + index * 0.08)),
      revenue: Math.round((event.price || 45) * (expectedAttendance / 7) * (0.72 + index * 0.08))
    })),
    heatmap: [
      { zone: "Entry", intensity: Math.round(62 + demandRatio * 28) },
      { zone: "Stage", intensity: Math.round(70 + trendLift * 500) },
      { zone: "Food", intensity: event.category === "Food" ? 96 : 54 },
      { zone: "Networking", intensity: event.tags.includes("networking") ? 91 : 48 }
    ]
  };
}

function getVenueScale(event: EventItem) {
  const majorVenue = event.capacity >= 40000;
  if (event.tags.includes("guns n roses")) return 1.02;
  if (event.tags.includes("nfl")) return 1.04;
  if (event.tags.includes("melbourne cup")) return 1;
  if (event.tags.includes("cricket")) return 0.92;
  return majorVenue ? 0.96 : 1;
}

function getPeakArrivalTime(event: EventItem) {
  if (event.tags.includes("melbourne cup")) return "1:45 PM";
  if (event.tags.includes("nfl")) return formatEventTime(event.startsAt, -60);
  if (event.tags.includes("cricket")) return formatEventTime(event.startsAt, -50);
  if (event.tags.includes("guns n roses")) return formatEventTime(event.startsAt, -45);
  if (event.tags.includes("tribute") || event.tags.includes("nightlife")) return formatEventTime(event.startsAt, 25);
  if (event.category === "Tech" || event.category === "Business") return formatEventTime(event.startsAt, -20);
  if (event.category === "Food") return formatEventTime(event.startsAt, 60);
  if (event.category === "Wellness") return formatEventTime(event.startsAt, -15);
  return formatEventTime(event.startsAt, -30);
}

function getSelloutProbability(event: EventItem, expectedAttendance: number) {
  const bookedRatio = event.booked / event.capacity;
  const expectedRatio = expectedAttendance / event.capacity;
  const interestPressure = Math.min(1, event.interested / event.capacity);
  const clickPressure = Math.min(1, event.clicks / Math.max(event.capacity * 0.45, 1));
  const officialBoost = event.sourceUrl ? 0.04 : 0;
  const ticketingPenalty = event.priceLabel?.toLowerCase().includes("tba") ? -0.14 : 0;
  const majorEventBoost = event.capacity >= 40000 ? 0.06 : 0;
  const probability =
    bookedRatio * 0.34 +
    expectedRatio * 0.3 +
    interestPressure * 0.18 +
    clickPressure * 0.12 +
    officialBoost +
    ticketingPenalty +
    majorEventBoost;
  return Math.max(0.02, Math.min(0.98, probability));
}

function getNoShowProbability(event: EventItem, demandRatio: number, expectedAttendance: number) {
  const expectedRatio = expectedAttendance / event.capacity;
  let base = 0.14;
  if (event.tags.includes("nfl")) base = 0.05;
  else if (event.tags.includes("guns n roses")) base = 0.06;
  else if (event.tags.includes("melbourne cup")) base = 0.09;
  else if (event.tags.includes("cricket")) base = 0.12;
  else if (event.category === "Music") base = event.capacity > 10000 ? 0.07 : 0.1;
  else if (event.price === 0) base = 0.18;

  const paidCommitmentAdjustment = event.price > 75 ? -0.015 : event.price === 0 ? 0.035 : 0;
  const demandAdjustment = Math.min(0.04, demandRatio * 0.025 + expectedRatio * 0.02);
  return Math.max(0.03, Math.min(0.24, base + paidCommitmentAdjustment - demandAdjustment));
}

function formatEventTime(value: string, offsetMinutes: number) {
  const date = new Date(value);
  date.setMinutes(date.getMinutes() + offsetMinutes);
  return new Intl.DateTimeFormat("en-AU", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Sydney"
  }).format(date);
}

export function generateOrganizerAssistant(event: Partial<EventItem>) {
  const category = event.category ?? "Tech";
  const price = event.price ?? 35;
  return {
    title: `${category} Night: ${event.city ?? "Sydney"} Edition`,
    description:
      "Bring together a focused audience with a clear program arc: arrival, short expert-led moments, community connection, and a memorable closing experience.",
    bestTime: category === "Business" || category === "Tech" ? "Thursday 6:00 PM" : "Saturday 3:00 PM",
    suggestedPrice: price === 0 ? 0 : Math.max(12, Math.round(price * 1.08)),
    marketingText:
      "Seats are moving quickly. Invite your crew, save your spot, and join a curated crowd built around shared interests.",
    spamRisk: 0.04,
    fakeEventRisk: 0.03
  };
}

export async function chatbotReply(message: string, user: UserProfile = currentUser) {
  const normalized = message.toLowerCase();
  const matchedEvent = findEventInMessage(normalized);
  const results = searchEvents(message, user).slice(0, 3);
  const intent = detectAssistantIntent(normalized);

  if (matchedEvent) {
    return answerEventQuestion(matchedEvent, normalized, user);
  }

  if (intent === "app-help") {
    return answerAppHelp(normalized, user);
  }

  if (intent === "weather") {
    const weather = await getWeatherForMessage(message, user);
    return {
      answer: weather,
      suggestions: ["Will it rain this weekend?", "Events near me tonight", "Outdoor events with good weather"]
    };
  }

  if (intent === "time") {
    return {
      answer: `It is ${new Intl.DateTimeFormat("en-AU", {
        dateStyle: "full",
        timeStyle: "short",
        timeZone: "Australia/Sydney"
      }).format(new Date())} in Sydney.`,
      suggestions: ["What's on tonight?", "Events this weekend", "Best time to host a tech event"]
    };
  }

  if (intent === "tickets") {
    const nextBooked = user.bookedEventIds.map((id) => getEvent(id)).find(Boolean);
    return {
      answer: nextBooked
        ? `Your next ticket is for ${nextBooked.title} on ${new Intl.DateTimeFormat("en-AU", {
            weekday: "short",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit"
          }).format(new Date(nextBooked.startsAt))}. Your QR ticket is available in the Tickets view.`
        : "You do not have any booked tickets yet. I can help you find free events or paid tickets that match your interests.",
      suggestions: ["Show my tickets", "Find free events", "What should I book next?"]
    };
  }

  if (intent === "profile") {
    return {
      answer: `Your recommendation profile is weighted toward ${user.interests.join(", ")} near ${user.location.city}, with a ${user.budget.toLowerCase()} budget preference. Recent searches like "${user.searchHistory[0]}" also influence ranking.`,
      suggestions: ["Update my interests", "Recommended events", "Why was this recommended?"]
    };
  }

  if (normalized.includes("price") || normalized.includes("organizer") || normalized.includes("host") || normalized.includes("create event")) {
    const assistant = generateOrganizerAssistant({
      category: normalized.includes("music") ? "Music" : normalized.includes("food") ? "Food" : "Tech",
      city: user.location.city,
      price: normalized.includes("free") ? 0 : 45
    });
    return {
      answer: `For organizer planning, I would use "${assistant.title}", schedule around ${assistant.bestTime}, and start pricing at $${assistant.suggestedPrice}. Marketing angle: ${assistant.marketingText}`,
      suggestions: ["Generate event title", "Predict attendance", "Suggest marketing copy"]
    };
  }

  if (normalized.includes("trend") || normalized.includes("popular")) {
    const top = rankEvents(user).slice(0, 3);
    return {
      answer: `Trending near you: ${top.map(({ event }) => event.title).join(", ")}. ${top[0].event.title} is leading because it has ${top[0].event.interested.toLocaleString()} interested users and strong category fit.`,
      events: top.map(({ event, reason, score }) => ({ id: event.id, title: event.title, reason, score })),
      suggestions: ["Popular near me", "Cheap events", "Weekend events"]
    };
  }

  if (results.length === 0) {
    return {
      answer:
        "I can help with event discovery, weather, tickets, organizer planning, time/date questions, and your recommendation profile. Try asking: \"What's the weather?\", \"Cheap music events\", or \"How should I price my event?\"",
      suggestions: ["What's the weather?", "Show trending events", "Events this weekend"]
    };
  }
  return {
    answer: `I found ${results.length} strong matches. Top pick: ${results[0].event.title}, because ${results[0].reason.toLowerCase()}.`,
    events: results.map(({ event, reason, score }) => ({ id: event.id, title: event.title, reason, score })),
    suggestions: ["Events near me", "Cheap music events", "What should I attend this weekend?"]
  };
}

function detectAssistantIntent(normalized: string) {
  if (/\b(weather|rain|temperature|forecast|hot|cold|sunny|wind)\b/.test(normalized)) return "weather";
  if (/\b(time|date|today|day is it)\b/.test(normalized)) return "time";
  if (/\b(ticket|tickets|qr|booking|booked|refund|wallet)\b/.test(normalized)) return "tickets";
  if (/\b(profile|interests|preference|preferences|why recommended)\b/.test(normalized)) return "profile";
  if (/\b(create|add|host|organizer mode|dashboard|saved|save|bookmark|map|analytics|admin|where do i|how do i|how can i|from where)\b/.test(normalized)) {
    return "app-help";
  }
  return "events";
}

function findEventInMessage(normalized: string) {
  const aliases: Record<string, string[]> = {
    evt_gnr_marvel_2026: ["guns n roses", "guns", "gnr", "g n r"],
    evt_nfl_mcg_2026: ["nfl", "rams", "49ers", "san francisco", "los angeles"],
    evt_mcg_t20_england_2026: ["t20", "australia v england", "australia vs england", "cricket", "england cricket"],
    evt_melbourne_cup_2026: ["melbourne cup", "lexus cup", "flemington"],
    evt_metallica_tribute_melbourne: ["metallica", "tribute night"],
    evt_ai_summit: ["ai builders", "ai summit"],
    evt_harbour_jazz: ["harbour jazz", "jazz"],
    evt_rooftop_food: ["dumpling", "rooftop food", "food market"],
    evt_founder_breakfast: ["founder breakfast"],
    evt_twilight_yoga: ["yoga", "sound bath"],
    evt_stadium_clinic: ["football skills", "skills clinic"],
    evt_mit_impact_t1_2026: ["mit impact", "impact day", "impact t1", "experience the future", "mit student projects"],
    evt_mit_exam_prep_may_2026: ["mit exam", "examination preparation", "exam prep", "mit workshop"],
    evt_mit_chess_2026: ["mit chess", "chess competition"],
    evt_mit_impact_t2_2026: ["impact t2", "september impact", "trimester 2 impact"]
  };

  const direct = events.find((event) => normalized.includes(event.title.toLowerCase()));
  if (direct) return direct;

  const alias = Object.entries(aliases).find(([, values]) => values.some((value) => normalized.includes(value)));
  return alias ? getEvent(alias[0]) : undefined;
}

function answerEventQuestion(event: EventItem, normalized: string, user: UserProfile) {
  const details = event.officialDetails?.length ? `\n\nOfficial details:\n- ${event.officialDetails.slice(0, 4).join("\n- ")}` : "";
  const date = new Intl.DateTimeFormat("en-AU", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Sydney"
  }).format(new Date(event.startsAt));
  const price = event.priceLabel ?? (event.price === 0 ? "Free" : `$${event.price}`);
  const remaining = Math.max(0, event.capacity - event.booked);

  if (/\b(price|cost|how much|ticket)\b/.test(normalized)) {
    return {
      answer: `${event.title} ticket price: ${price}. ${event.sourceUrl ? "The event detail panel has a Source button with the official listing." : "Pricing is from the app's event catalog."}${event.refundPolicy ? ` Refund policy: ${event.refundPolicy}` : ""}`,
      suggestions: [`When is ${event.title}?`, `Where is ${event.title}?`, "Show my tickets"]
    };
  }

  if (/\b(when|date|time|start|starts)\b/.test(normalized)) {
    return {
      answer: `${event.title} starts on ${date}. It is listed at ${event.address}, ${event.city}.`,
      suggestions: [`How much is ${event.title}?`, `Where is ${event.title}?`, "Events near me"]
    };
  }

  if (/\b(where|venue|location|address|map)\b/.test(normalized)) {
    return {
      answer: `${event.title} is at ${event.address}, ${event.city}. From your saved location, it is about ${Math.round(distanceKm(user.location, event))} km away.`,
      suggestions: ["Open Map view", `When is ${event.title}?`, "Nearby events"]
    };
  }

  if (/\b(capacity|spots|available|left|attendance|crowd)\b/.test(normalized)) {
    const prediction = predictCrowd(event);
    return {
      answer: `${event.title} has a listed capacity of ${event.capacity.toLocaleString()}, with ${event.booked.toLocaleString()} currently booked in the app data and about ${remaining.toLocaleString()} spots remaining. AI expected attendance is ${prediction.expectedAttendance.toLocaleString()}, with ${Math.round(prediction.selloutProbability * 100)}% sellout pressure.`,
      suggestions: [`How much is ${event.title}?`, "Predict attendance", "Organizer analytics"]
    };
  }

  return {
    answer: `${event.title}: ${date} at ${event.address}, ${event.city}. Price: ${price}. ${event.description}${details}`,
    events: [{ id: event.id, title: event.title, reason: "Matched your event question", score: rankEvents(user, [event])[0]?.score ?? 80 }],
    suggestions: [`How much is ${event.title}?`, `Where is ${event.title}?`, `When is ${event.title}?`]
  };
}

function answerAppHelp(normalized: string, user: UserProfile) {
  if (/\b(create|add|host|organizer mode)\b/.test(normalized)) {
    return {
      answer:
        "To create an event, switch the top toggle from Customer to Organizer, then use the Create view in the left navigation. The organizer workspace includes event management, capacity, price, visibility, AI title/description/marketing ideas, and analytics forecasts.",
      suggestions: ["How should I price my event?", "Best time to host a tech event", "Generate marketing copy"]
    };
  }

  if (/\b(saved|save|bookmark)\b/.test(normalized)) {
    const saved = user.savedEventIds.flatMap((id) => {
      const event = getEvent(id);
      return event ? [event] : [];
    });
    return {
      answer: saved.length
        ? `You can save events from the heart button on each event card. Your saved events in this demo profile are: ${saved.map((event) => event.title).join(", ")}. A production app would usually add a dedicated Saved tab under Profile or Timeline filters.`
        : "Use the heart button on event cards to save events. A production app would show them in Profile or a Saved timeline filter.",
      suggestions: ["Show recommended events", "Where are my tickets?", "Update my interests"]
    };
  }

  if (/\b(ticket|tickets|qr|wallet)\b/.test(normalized)) {
    return {
      answer:
        "Open the Tickets view from the left navigation to see your digital ticket wallet and QR placeholders. Event cards also let you Join free events or Buy ticket for paid events.",
      suggestions: ["Show my tickets", "How much is Guns N' Roses?", "Refund policy"]
    };
  }

  if (/\b(map|nearby|location)\b/.test(normalized)) {
    return {
      answer:
        "Use the Map view in the left navigation to see nearby events by location. Timeline cards also show the distance from your profile location.",
      suggestions: ["Events near me", "Weather in Melbourne", "Cheap events near me"]
    };
  }

  if (/\b(analytics|dashboard|views|revenue|prediction)\b/.test(normalized)) {
    return {
      answer:
        "Switch to Organizer mode and open Analytics/Dashboard from the left navigation. You will see views, clicks, joins, revenue, conversion, demographics, demand forecast, heatmap, and AI crowd prediction.",
      suggestions: ["Predict attendance", "How should I price my event?", "Create event"]
    };
  }

  if (/\b(admin|spam|fake|moderation)\b/.test(normalized)) {
    return {
      answer:
        "Open Admin from the left navigation to view the trust and safety queue. The prototype shows spam/fake-event risk concepts; production would connect this to moderation workflows and model scores.",
      suggestions: ["Fake event detection", "Organizer verification", "System monitoring"]
    };
  }

  return {
    answer:
      "This app has Customer and Organizer modes. Customer mode covers timeline, search, map, tickets, recommendations, saved events, chatbot, and profile-style analytics. Organizer mode covers creating events, managing listings, revenue analytics, AI crowd prediction, pricing, timing, and marketing suggestions.",
    suggestions: ["How do I create an event?", "Where are saved events?", "How much is Guns N' Roses?"]
  };
}

async function getWeatherForMessage(message: string, user: UserProfile) {
  const location = extractWeatherLocation(message) ?? {
    name: user.location.city,
    latitude: user.location.lat,
    longitude: user.location.lng
  };

  try {
    const params = new URLSearchParams({
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      current: "temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      forecast_days: "3",
      timezone: "auto"
    });
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      next: { revalidate: 900 }
    });
    if (!response.ok) throw new Error("Weather service unavailable");
    const data = (await response.json()) as {
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        precipitation?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
      };
    };
    const current = data.current;
    if (!current) throw new Error("Missing current weather");
    const chance = data.daily?.precipitation_probability_max?.[0] ?? 0;
    return `Weather in ${location.name}: ${describeWeather(current.weather_code)} and ${Math.round(current.temperature_2m ?? 0)}°C, feels like ${Math.round(current.apparent_temperature ?? current.temperature_2m ?? 0)}°C. Wind is ${Math.round(current.wind_speed_10m ?? 0)} km/h, rain chance today is ${chance}%, and current precipitation is ${current.precipitation ?? 0} mm.`;
  } catch {
    return `I could not reach live weather right now, but for ${location.name} I would plan outdoor events with a weather contingency, shaded check-in, and a same-day reminder. Try again when the network is available for live forecast data.`;
  }
}

function extractWeatherLocation(message: string) {
  const normalized = message.toLowerCase();
  if (normalized.includes("melbourne")) return { name: "Melbourne", latitude: -37.8136, longitude: 144.9631 };
  if (normalized.includes("brisbane")) return { name: "Brisbane", latitude: -27.4698, longitude: 153.0251 };
  if (normalized.includes("perth")) return { name: "Perth", latitude: -31.9523, longitude: 115.8613 };
  if (normalized.includes("adelaide")) return { name: "Adelaide", latitude: -34.9285, longitude: 138.6007 };
  if (normalized.includes("canberra")) return { name: "Canberra", latitude: -35.2809, longitude: 149.13 };
  if (normalized.includes("new york")) return { name: "New York", latitude: 40.7128, longitude: -74.006 };
  if (normalized.includes("london")) return { name: "London", latitude: 51.5072, longitude: -0.1276 };
  if (normalized.includes("tokyo")) return { name: "Tokyo", latitude: 35.6762, longitude: 139.6503 };
  if (normalized.includes("sydney")) return { name: "Sydney", latitude: -33.8688, longitude: 151.2093 };
  return null;
}

function describeWeather(code = 0) {
  if (code === 0) return "clear";
  if ([1, 2, 3].includes(code)) return "partly cloudy";
  if ([45, 48].includes(code)) return "foggy";
  if ([51, 53, 55, 56, 57].includes(code)) return "drizzly";
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "rainy";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "snowy";
  if ([95, 96, 99].includes(code)) return "stormy";
  return "mixed conditions";
}

function reasonFor(event: EventItem, user: UserProfile, location: number, category: number, behavior: number, collaborative: number, km: number) {
  if (location >= 0.72 && category > 0.9) return `Near ${user.location.city} and matches your ${event.category.toLowerCase()} interest`;
  if (location >= 0.72) return `Near your ${user.location.city} discovery location`;
  if (collaborative > 0.55) return "Users with similar saved and booked events also engaged with this";
  if (user.bookedEventIds.length && event.tags.some((tag) => ["food", "market", "networking", "ai"].includes(tag))) {
    return "Because of your saved, booked, and recent search activity";
  }
  if (category > 0.9) return `Matches your ${event.category.toLowerCase()} interest profile`;
  if (location > 0.8) return `Popular within ${Math.round(km)} km of you`;
  if (behavior > 0.9) return "Similar to events you searched for recently";
  return "Trending with users who share your interests";
}

function normalize(value: number, min: number, max: number) {
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}
