import { NextResponse } from "next/server";

export const revalidate = 86400;

const sourceUrl = "https://www.mit.edu.au/events/UpcomingEventsMelbourne";

type MitEventResponse = {
  id: string;
  title: string;
  date: string;
  location: string;
  url: string;
  source: "live";
};

export async function GET() {
  try {
    const response = await fetch(sourceUrl, {
      next: { revalidate: 86400 },
      headers: {
        "user-agent": "Evantor AI event discovery bot"
      }
    });
    if (!response.ok) throw new Error(`MIT returned ${response.status}`);

    const html = await response.text();
    const events = parseMitEvents(html).slice(0, 24);

    return NextResponse.json({
      sourceUrl,
      updatedAt: new Date().toISOString(),
      events
    });
  } catch (error) {
    return NextResponse.json(
      {
        sourceUrl,
        updatedAt: new Date().toISOString(),
        events: [],
        error: error instanceof Error ? error.message : "Could not load MIT events"
      },
      { status: 502 }
    );
  }
}

function parseMitEvents(html: string): MitEventResponse[] {
  const events: MitEventResponse[] = [];
  const cards = html.match(/<div class="event-card">[\s\S]*?<\/div>\s*<\/div>\s*<\/span>/g) ?? [];

  for (const card of cards) {
    const title = decodeHtml(matchFirst(card, /<h5>([\s\S]*?)<\/h5>/i));
    const href = matchFirst(card, /<a href="([^"]+)"><h5>/i) || matchFirst(card, /<a href="([^"]+)">READ MORE/i);
    const times = [...card.matchAll(/<time[^>]*>([\s\S]*?)<\/time>/gi)].map((match) => decodeHtml(match[1]));
    const location = decodeHtml(matchFirst(card, /<\/span>\s*<span>([^<]+)<\/span>/i)) || "Melbourne";
    if (!title || !looksLikeEventTitle(title) || times.length === 0) continue;
    const date = times.length > 1 ? `${times[0]} - ${times.slice(1).join(" - ")}` : times[0];

    events.push({
      id: slugify(`${title}-${date}`),
      title,
      date,
      location,
      url: href ? new URL(href, sourceUrl).toString() : sourceUrl,
      source: "live"
    });
  }

  return dedupeEvents(events);
}

function looksLikeEventTitle(value: string) {
  if (value.length < 3 || value.length > 120) return false;
  return !["READ MORE", "Back to Events", "Scroll Up", "Apply Now", "Ask MIT"].some((item) => value.toLowerCase().includes(item.toLowerCase()));
}

function looksLikeEventDate(value: string) {
  return /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/i.test(value) && /\b20\d{2}\b/.test(value);
}

function matchFirst(value: string, pattern: RegExp) {
  return value.match(pattern)?.[1]?.trim() ?? "";
}

function decodeHtml(value: string) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function dedupeEvents(events: MitEventResponse[]) {
  const seen = new Set<string>();
  return events.filter((event) => {
    if (seen.has(event.id)) return false;
    seen.add(event.id);
    return true;
  });
}
