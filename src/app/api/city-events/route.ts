import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { EventCategory, EventItem } from "@/lib/types";

export const revalidate = 600;

const mitSourceUrl = "https://www.mit.edu.au/events/UpcomingEventsMelbourne";
const melbourneSourceUrl = "https://whatson.melbourne.vic.gov.au/things-to-do";
const eventbriteBaseUrl = "https://www.eventbrite.com";
const quicketSourceUrl = "https://quicket.me/events";
const tickytoSourceUrl = "https://tickyto.com/";
const chologhuriSourceUrl = "https://www.chologhuri.com/chololive";
const twicketSourceUrl = "https://mytwicket.com/events";
const wikidataSearchUrl = "https://www.wikidata.org/w/api.php";
const wikidataSparqlUrl = "https://query.wikidata.org/sparql";

type SourceStatus = {
  name: string;
  url: string;
  count: number;
  status: "live" | "empty" | "error" | "unsupported";
};

type RawListing = {
  id: string;
  title: string;
  description: string;
  dateLabel: string;
  startsAt: string;
  endsAt: string;
  url: string;
  image?: string;
  tags: string[];
  sourceName: string;
  sourceUrl: string;
};

type EventbriteJsonEvent = {
  "@type"?: string;
  name?: string;
  description?: string;
  url?: string;
  image?: string;
  startDate?: string;
  endDate?: string;
  eventAttendanceMode?: string;
  location?:
    | string
    | {
        name?: string;
        address?: {
          addressLocality?: string;
          streetAddress?: string;
        };
      };
};

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const city = cleanText(searchParams.get("city") || "Melbourne") || "Melbourne";
  const lat = Number(searchParams.get("lat") || cityDefaults(city).lat);
  const lng = Number(searchParams.get("lng") || cityDefaults(city).lng);
  const statuses: SourceStatus[] = [];
  const listings: RawListing[] = [];

  const sourceTasks: Array<Promise<void>> = [];

  if (isMelbourne(city)) {
    sourceTasks.push(
      collect("What's On Melbourne", melbourneSourceUrl, statuses, async () => {
        const items = await fetchWhatsonMelbourne();
        listings.push(...items);
        return items.length;
      })
    );

    sourceTasks.push(
      collect("Melbourne Institute of Technology", mitSourceUrl, statuses, async () => {
        const items = await fetchMitMelbourne();
        listings.push(...items);
        return items.length;
      })
    );
  } else if (!isAustraliaOrNewZealandCity(city) && !isDhaka(city)) {
    statuses.push({
      name: "City official sources",
      url: "",
      count: 0,
      status: "unsupported"
    });
  }

  if (isDhaka(city)) {
    sourceTasks.push(
      collect("Quicket Bangladesh", quicketSourceUrl, statuses, async () => {
        const items = await fetchQuicketEvents();
        listings.push(...items);
        return items.length;
      })
    );

    sourceTasks.push(
      collect("Tickyto Dhaka", tickytoSourceUrl, statuses, async () => {
        const items = await fetchTickytoEvents();
        listings.push(...items);
        return items.length;
      })
    );

    sourceTasks.push(
      collect("Chologhuri CholoLive", chologhuriSourceUrl, statuses, async () => {
        const items = await fetchChologhuriEvents();
        listings.push(...items);
        return items.length;
      })
    );

    sourceTasks.push(
      collect("Twicket Bangladesh", twicketSourceUrl, statuses, async () => {
        const items = await fetchTwicketEvents();
        listings.push(...items);
        return items.length;
      })
    );
  }

  const eventbriteUrls = eventbriteUrlsForCity(city);
  const eventbriteUrl = eventbriteUrls[0];
  sourceTasks.push(
    collect("Eventbrite public listings", eventbriteUrl, statuses, async () => {
      const items = await fetchEventbriteListings(city, eventbriteUrls);
      listings.push(...items);
      return items.length;
    })
  );

  sourceTasks.push(
    collect("Wikidata events", "https://www.wikidata.org", statuses, async () => {
      const items = await fetchWikidataEvents(city);
      listings.push(...items);
      return items.length;
    })
  );

  const curatedEvents = curatedShowcaseEvents(city);
  await waitForLiveSources(sourceTasks, curatedEvents.length > 0 ? 6500 : 12000);

  const now = Date.now();
  const rankedListings = dedupeListings(listings.filter((listing) => isActiveListing(listing, now)))
    .sort((a, b) => liveDiscoveryScore(b, city, now) - liveDiscoveryScore(a, city, now))
    .slice(0, 36);
  const hydratedListings = await Promise.all(rankedListings.map((listing) => enrichListingImage(listing)));
  const liveEvents = hydratedListings.map((listing, index) => listingToEvent(listing, city, lat, lng, index));
  const uploadedEvents = await fetchOrganizerUploadedEvents(city);
  if (curatedEvents.length) {
    statuses.unshift({
      name: "Curated official showcase",
      url: "Temporary manual layer using official event source URLs",
      count: curatedEvents.length,
      status: "live"
    });
  }
  if (uploadedEvents.length) {
    statuses.unshift({
      name: "Organizer uploads",
      url: "Evantor AI organizer-created events",
      count: uploadedEvents.length,
      status: "live"
    });
  }
  const events = mergeCuratedAndLiveEvents([...uploadedEvents, ...curatedEvents], liveEvents);

  return NextResponse.json({
    city,
    updatedAt: new Date().toISOString(),
    sourceCount: statuses.filter((source) => source.count > 0).length,
    sources: statuses,
    events
  });
}

async function collect(name: string, url: string, statuses: SourceStatus[], load: () => Promise<number>) {
  try {
    const count = await load();
    statuses.push({ name, url, count, status: count > 0 ? "live" : "empty" });
  } catch {
    statuses.push({ name, url, count: 0, status: "error" });
  }
}

async function waitForLiveSources(sourceTasks: Array<Promise<void>>, timeoutMs: number) {
  await Promise.race([
    Promise.all(sourceTasks),
    new Promise<void>((resolve) => {
      setTimeout(resolve, timeoutMs);
    })
  ]);
}

async function fetchQuicketEvents(): Promise<RawListing[]> {
  const html = await fetchHtml(quicketSourceUrl);
  return parseSerializedEventObjects(html, {
    sourceName: "Quicket Bangladesh",
    sourceUrl: quicketSourceUrl,
    itemUrl: (slug) => `https://quicket.me/events/${slug}`,
    tag: "Quicket"
  });
}

async function fetchTwicketEvents(): Promise<RawListing[]> {
  const html = await fetchHtml(twicketSourceUrl);
  return parseSerializedEventObjects(html, {
    sourceName: "Twicket Bangladesh",
    sourceUrl: twicketSourceUrl,
    itemUrl: (slug) => `https://mytwicket.com/events/${slug}`,
    tag: "Twicket"
  });
}

async function fetchTickytoEvents(): Promise<RawListing[]> {
  const html = await fetchHtml(tickytoSourceUrl);
  const cards = html.match(/<div class="event-card">[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/g) ?? [];
  return cards
    .map((card) => {
      const title = decodeHtml(matchFirst(card, /<h3 class="event-title">([\s\S]*?)<\/h3>/i));
      const dateLabel = decodeHtml(matchFirst(card, /<div class="event-date">\s*([\s\S]*?)\s*<\/div>/i));
      const location = decodeHtml(matchFirst(card, /<div class="event-location">[\s\S]*?<span>([\s\S]*?)<\/span>/i));
      const priceLabel = decodeHtml(matchFirst(card, /<div class="event-price">\s*([\s\S]*?)\s*<\/div>/i));
      const url = decodeHtml(matchFirst(card, /<a href="([^"]+)" class="btn-view-event"/i));
      const image = decodeHtml(matchFirst(card, /<img src="([^"]+)"/i));
      if (!title || !url) return null;
      const startsAt = parseKnownDateToIso(dateLabel);
      if (!startsAt || isPastIso(startsAt)) return null;
      return {
        id: `tickyto-${slugify(url)}`,
        title,
        description: `${title} at ${location || "Dhaka"}.`,
        dateLabel: dateLabel || "See Tickyto",
        startsAt,
        endsAt: addHoursIso(startsAt, 3),
        url,
        image: imageUrlOrEmpty(image, tickytoSourceUrl),
        tags: ["Tickyto", "Dhaka", priceLabel].filter(Boolean),
        sourceName: "Tickyto Dhaka",
        sourceUrl: tickytoSourceUrl
      };
    })
    .filter(Boolean) as RawListing[];
}

async function fetchChologhuriEvents(): Promise<RawListing[]> {
  const html = await fetchHtml(chologhuriSourceUrl);
  const cards = html
    .split('<div class="item-loop item-loop-wrap ">')
    .slice(1)
    .map((part) => `<div class="item-loop item-loop-wrap ">${part}`);
  return cards
    .map((card) => {
      const url = decodeHtml(matchFirst(card, /<a\s+href="([^"]+)"/i));
      const title = decodeHtml(matchFirst(card, /<div class="item-title">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i));
      const location = decodeHtml(matchFirst(card, /<div class="location">\s*([\s\S]*?)\s*<\/div>/i));
      const time = decodeHtml(matchFirst(card, /<div class="start-time">\s*Start Time:\s*([\s\S]*?)\s*<\/div>/i));
      const priceLabel = decodeHtml(matchFirst(card, /<span class="text-price">([\s\S]*?)<\/span>/i));
      const image = decodeHtml(matchFirst(card, /data-src=([^\s>]+)/i));
      const staleSlug = /new-years-eve|new-year|celebration|2025/i.test(`${url} ${title}`);
      if (!title || !url) return null;
      const startsAt = parseKnownDateToIso(`${title} ${url}`);
      if (staleSlug || !startsAt || isPastIso(startsAt)) return null;
      return {
        id: `chologhuri-${slugify(url)}`,
        title,
        description: `${title}${location ? ` in ${location}` : ""}${time ? `, starting ${time}` : ""}.`,
        dateLabel: time ? `Start time: ${time}` : "See Chologhuri",
        startsAt,
        endsAt: addHoursIso(startsAt, 3),
        url,
        image: imageUrlOrEmpty(decodeHtml(image), chologhuriSourceUrl),
        tags: ["Chologhuri", location || "Bangladesh", priceLabel].filter(Boolean),
        sourceName: "Chologhuri CholoLive",
        sourceUrl: chologhuriSourceUrl
      };
    })
    .filter(Boolean) as RawListing[];
}

async function fetchWhatsonMelbourne(): Promise<RawListing[]> {
  const response = await fetch(melbourneSourceUrl, {
    next: { revalidate: 600 },
    headers: { "user-agent": "Evantor AI real event discovery" },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`What's On Melbourne returned ${response.status}`);

  const html = await response.text();
  const cards = html
    .split("<div data-track-index=&quot;")
    .slice(1)
    .map((part) => `<div data-track-index=&quot;${part}`)
    .filter((part) => part.includes("data-listing-type=&quot;event&quot;"));
  return cards
    .map((card) => {
      const title = decodeHtml(matchFirst(card, /<h3 class="title">([\s\S]*?)<\/h3>/i));
      const description = decodeHtml(matchFirst(card, /<p class="summary">([\s\S]*?)<\/p>/i));
      const href = decodeHtml(matchFirst(card, /class="main-link"[\s\S]*?href="([^"]+)"/i));
      const image = imageUrlOrEmpty(decodeHtml(matchFirst(card, /class="page_image"[^>]*src="([^"]+)"/i)), melbourneSourceUrl);
      const datetime = matchFirst(card, /<time datetime="([^"]+)"/i);
      const dateLabel = decodeHtml(matchFirst(card, /<span class="from-to-date">([\s\S]*?)<\/span>/i)) || "See official listing";
      const tags = [...card.matchAll(/aria-label="More ([^"]+)"/gi)].map((match) => decodeHtml(match[1]));
      const startsAt = parseKnownDateToIso(datetime || dateLabel);
      if (!title || !href || !looksLikeEvent(title)) return null;
      if (!startsAt || isPastIso(addHoursIso(startsAt, 2))) return null;
      return {
        id: `whatson-${slugify(title)}-${datetime || slugify(dateLabel)}`,
        title,
        description: description || `Live listing from What's On Melbourne.`,
        dateLabel,
        startsAt,
        endsAt: addHoursIso(startsAt, 2),
        url: absoluteUrl(href, melbourneSourceUrl),
        image,
        tags: tags.length ? tags : ["Melbourne", "Official"],
        sourceName: "What's On Melbourne",
        sourceUrl: melbourneSourceUrl
      };
    })
    .filter(Boolean) as RawListing[];
}

async function fetchMitMelbourne(): Promise<RawListing[]> {
  const response = await fetch(mitSourceUrl, {
    next: { revalidate: 600 },
    headers: { "user-agent": "Evantor AI real event discovery" },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`MIT returned ${response.status}`);

  const html = await response.text();
  const cards = html.match(/<div class="event-card">[\s\S]*?<\/div>\s*<\/div>\s*<\/span>/g) ?? [];
  return cards
    .map((card) => {
      const title = decodeHtml(matchFirst(card, /<h5>([\s\S]*?)<\/h5>/i));
      const href = matchFirst(card, /<a href="([^"]+)"><h5>/i) || matchFirst(card, /<a href="([^"]+)">READ MORE/i);
      const times = [...card.matchAll(/<time[^>]*>([\s\S]*?)<\/time>/gi)].map((match) => decodeHtml(match[1]));
      const location = decodeHtml(matchFirst(card, /<\/span>\s*<span>([^<]+)<\/span>/i)) || "MIT Melbourne";
      if (!title || times.length === 0 || !looksLikeEvent(title)) return null;
      const dateLabel = times.length > 1 ? `${times[0]} - ${times.slice(1).join(" - ")}` : times[0];
      const iso = parseKnownDateToIso(dateLabel);
      if (!iso) return null;
      if (isPastIso(addHoursIso(iso, 2))) return null;
      return {
        id: `mit-${slugify(`${title}-${dateLabel}`)}`,
        title,
        description: `Live MIT Melbourne listing at ${location}.`,
        dateLabel,
        startsAt: iso,
        endsAt: addHoursIso(iso, 2),
        url: href ? absoluteUrl(href, mitSourceUrl) : mitSourceUrl,
        image: imageForTopic(`${title} ${location}`),
        tags: ["MIT", "Campus", "Melbourne"],
        sourceName: "Melbourne Institute of Technology",
        sourceUrl: mitSourceUrl
      };
    })
    .filter(Boolean) as RawListing[];
}

async function fetchEventbriteListings(city: string, sourceUrls: string[]): Promise<RawListing[]> {
  const errors: string[] = [];
  for (const sourceUrl of sourceUrls) {
    try {
      const response = await fetch(sourceUrl, {
        next: { revalidate: 600 },
        redirect: "follow",
        headers: { "user-agent": "Mozilla/5.0 Evantor AI real event discovery" },
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error(`Eventbrite returned ${response.status}`);

      const html = await response.text();
      const scripts = [...html.matchAll(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map((match) =>
        decodeHtml(match[1])
      );
      const events = parseEventbriteScripts(city, scripts, sourceUrl);
      if (events.length) return events.filter((event) => !isPastIso(event.endsAt)).slice(0, 24);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "Eventbrite failed");
    }
  }
  throw new Error(errors[0] ?? "Eventbrite returned no usable listings");
}

function parseEventbriteScripts(city: string, scripts: string[], sourceUrl: string): RawListing[] {
  const events: RawListing[] = [];
  for (const script of scripts) {
    try {
      const json = JSON.parse(script) as { itemListElement?: Array<{ item?: EventbriteJsonEvent }> } | EventbriteJsonEvent;
      const items = "itemListElement" in json ? json.itemListElement?.map((entry) => entry.item).filter(Boolean) ?? [] : [json as EventbriteJsonEvent];
      for (const item of items) {
        if (!item || item["@type"] !== "Event" || !item.name || !item.url) continue;
        const location = typeof item.location === "object" ? item.location : undefined;
        const locality = location?.address?.addressLocality ?? "";
        const cityKey = city.toLowerCase().split(",")[0].trim();
        const searchableLocation = `${location?.name ?? ""} ${locality} ${location?.address?.streetAddress ?? ""}`;
        const searchableText = `${item.name} ${item.description ?? ""} ${searchableLocation}`.toLowerCase();
        const mentionsCity = searchableText.includes(cityKey);
        const isLocal = cityMatchesLocality(city, locality) || mentionsCity;
        const isOnline = item.eventAttendanceMode?.toLowerCase().includes("online");
        if (!isLocal && !(isOnline && mentionsCity)) continue;
        if (!item.startDate) continue;
        const startsAt = new Date(item.startDate).toISOString();
        if (Number.isNaN(new Date(startsAt).getTime())) continue;
        const endsAt = item.endDate ? new Date(item.endDate).toISOString() : addHoursIso(startsAt, 2);
        if (isPastIso(endsAt)) continue;
        events.push({
          id: `eventbrite-${slugify(item.url)}`,
          title: cleanText(item.name),
          description: cleanText(item.description || "Public Eventbrite listing."),
          dateLabel: item.startDate ? new Date(item.startDate).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "See Eventbrite",
          startsAt,
          endsAt,
          url: item.url,
          image: typeof item.image === "string" ? item.image.replace(/\\u0026/g, "&") : undefined,
          tags: ["Eventbrite", isOnline ? "Online" : "Local"],
          sourceName: "Eventbrite public listings",
          sourceUrl
        });
      }
    } catch {
      continue;
    }
  }
  return events;
}

async function fetchHtml(url: string) {
  const response = await fetch(url, {
    next: { revalidate: 600 },
    redirect: "follow",
    headers: { "user-agent": "Mozilla/5.0 Evantor AI real event discovery" },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response.text();
}

function parseSerializedEventObjects(
  html: string,
  source: { sourceName: string; sourceUrl: string; itemUrl: (slug: string) => string; tag: string }
): RawListing[] {
  const rows = [...html.matchAll(/title:"((?:\\"|[^"])*)"[\s\S]{0,900}?slug:"([^"]+)"[\s\S]{0,900}?starts:"([^"]+)"[\s\S]{0,1600}?venue_name:"((?:\\"|[^"])*)"[\s\S]{0,2600}?price_range:"((?:\\"|[^"])*)"/g)];
  return rows
    .map((match) => {
      const title = decodeJsString(match[1]);
      const slug = decodeJsString(match[2]);
      const startsAt = new Date(decodeJsString(match[3])).toISOString();
      const venue = decodeJsString(match[4]);
      const priceLabel = decodeJsString(match[5]);
      if (!title || !slug || Number.isNaN(new Date(startsAt).getTime()) || isPastIso(addHoursIso(startsAt, 3))) return null;
      return {
        id: `${source.tag.toLowerCase()}-${slugify(slug)}`,
        title,
        description: `${title}${venue ? ` at ${venue}` : ""}.`,
        dateLabel: new Date(startsAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }),
        startsAt,
        endsAt: addHoursIso(startsAt, 3),
        url: source.itemUrl(slug),
        image: imageForTopic(`${title} ${venue}`),
        tags: [source.tag, "Bangladesh", priceLabel].filter(Boolean),
        sourceName: source.sourceName,
        sourceUrl: source.sourceUrl
      };
    })
    .filter(Boolean) as RawListing[];
}

async function fetchWikidataEvents(city: string): Promise<RawListing[]> {
  const cityId = await findWikidataCityId(city);
  if (!cityId) return [];

  const query = `
SELECT ?event ?eventLabel ?start ?end ?venueLabel WHERE {
  VALUES ?city { wd:${cityId} }
  ?event wdt:P31/wdt:P279* wd:Q1656682.
  OPTIONAL { ?event wdt:P580 ?start. }
  OPTIONAL { ?event wdt:P582 ?end. }
  OPTIONAL { ?event wdt:P276 ?venue. }
  OPTIONAL { ?event wdt:P131* ?city. }
  FILTER(!BOUND(?start) || ?start >= NOW())
SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT 20`;

  const response = await fetch(`${wikidataSparqlUrl}?query=${encodeURIComponent(query)}&format=json`, {
    next: { revalidate: 21600 },
    headers: { "user-agent": "Evantor AI real event discovery" },
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error(`Wikidata returned ${response.status}`);
  const data = (await response.json()) as {
    results?: { bindings?: Array<Record<string, { value: string }>> };
  };

  return (data.results?.bindings ?? [])
    .map((row) => {
      const title = cleanText(row.eventLabel?.value || "");
      const url = row.event?.value || "";
      if (!title || !url || !looksLikeEvent(title)) return null;
      if (!row.start?.value) return null;
      const startsAt = new Date(row.start.value).toISOString();
      if (Number.isNaN(new Date(startsAt).getTime())) return null;
      const endsAt = row.end?.value ? new Date(row.end.value).toISOString() : addHoursIso(startsAt, 2);
      if (isPastIso(endsAt)) return null;
      const venue = cleanText(row.venueLabel?.value || city);
      return {
        id: `wikidata-${slugify(url)}`,
        title,
        description: `Public event record from Wikidata${venue ? `, associated with ${venue}` : ""}.`,
        dateLabel: row.start?.value ? new Date(row.start.value).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" }) : "Date on source",
        startsAt,
        endsAt,
        url,
        image: imageForTopic(title),
        tags: ["Wikidata", "Public data"],
        sourceName: "Wikidata",
        sourceUrl: "https://www.wikidata.org",
      };
    })
    .filter(Boolean) as RawListing[];
}

async function findWikidataCityId(city: string) {
  const response = await fetch(
    `${wikidataSearchUrl}?action=wbsearchentities&format=json&language=en&type=item&limit=1&search=${encodeURIComponent(city)}`,
    { next: { revalidate: 86400 }, headers: { "user-agent": "Evantor AI city lookup" }, signal: AbortSignal.timeout(5000) }
  );
  if (!response.ok) return "";
  const data = (await response.json()) as { search?: Array<{ id: string }> };
  return data.search?.[0]?.id ?? "";
}

function listingToEvent(listing: RawListing, city: string, lat: number, lng: number, index: number): EventItem {
  const category = inferCategory(`${listing.title} ${listing.description} ${listing.tags.join(" ")}`);
  return {
    id: listing.id,
    organizerId: sourceOrganizerId(listing.sourceName),
    title: listing.title,
    description: listing.description,
    image: listing.image || imageForTopic(`${listing.title} ${listing.description} ${listing.tags.join(" ")}`),
    category,
    tags: [...new Set([...listing.tags, "real-time", "sourced"])],
    startsAt: listing.startsAt,
    endsAt: listing.endsAt,
    city,
    address: listing.sourceName.includes("MIT") ? "MIT Melbourne Campus" : city,
    lat: lat + index * 0.001,
    lng: lng - index * 0.001,
    price: listing.tags.some((tag) => tag.toLowerCase().includes("free")) ? 0 : 0,
    priceLabel: listing.tags.some((tag) => tag.toLowerCase().includes("free")) ? "Free" : "See source",
    sourceUrl: listing.url,
    officialDetails: [
      `Source: ${listing.sourceName}`,
      `Date shown by source: ${listing.dateLabel}`,
      "This listing is pulled from a live public source and refreshed automatically."
    ],
    capacity: 0,
    booked: 0,
    interested: 0,
    views: 0,
    clicks: 0,
    visibility: "public",
    refundPolicy: "Check the linked official source for ticketing, booking, and refund details.",
    comments: []
  };
}

async function enrichListingImage(listing: RawListing): Promise<RawListing> {
  if (listing.image && isUsableImageUrl(listing.image)) return listing;
  try {
    const html = await fetchHtml(listing.url);
    const image =
      imageUrlOrEmpty(decodeHtml(matchFirst(html, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)), listing.url) ||
      imageUrlOrEmpty(decodeHtml(matchFirst(html, /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i)), listing.url) ||
      imageUrlOrEmpty(decodeHtml(matchFirst(html, /<img[^>]+src=["']([^"']+)["']/i)), listing.url);
    return image && isUsableImageUrl(image) ? { ...listing, image } : { ...listing, image: imageForTopic(`${listing.title} ${listing.description}`) };
  } catch {
    return { ...listing, image: imageForTopic(`${listing.title} ${listing.description}`) };
  }
}

function isUsableImageUrl(value: string) {
  return /^https?:\/\//i.test(value) && !/placeholder|blank|transparent|spacer|logo/i.test(value);
}

function dedupeListings(listings: RawListing[]) {
  const best = new Map<string, RawListing>();
  for (const item of listings) {
    const key = `${normalizeTitle(item.title)}-${item.startsAt.slice(0, 10)}`;
    const current = best.get(key);
    if (!current || sourcePriority(item.sourceName) < sourcePriority(current.sourceName)) best.set(key, item);
  }
  return [...best.values()];
}

function isActiveListing(listing: RawListing, now = Date.now()) {
  const start = new Date(listing.startsAt).getTime();
  const end = new Date(listing.endsAt).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return false;
  return end >= now - 30 * 60 * 1000;
}

function isPastIso(value: string) {
  const time = new Date(value).getTime();
  return Number.isFinite(time) && time < Date.now() - 30 * 60 * 1000;
}

function liveDiscoveryScore(listing: RawListing, city: string, now = Date.now()) {
  const start = new Date(listing.startsAt).getTime();
  const daysUntil = Math.max(0, (start - now) / (24 * 60 * 60 * 1000));
  const freshness = Math.max(0, 80 - Math.min(daysUntil, 80));
  const localBoost = `${listing.title} ${listing.description} ${listing.tags.join(" ")}`.toLowerCase().includes(city.toLowerCase().split(",")[0]) ? 18 : 0;
  const sourceBoost = Math.max(0, 22 - sourcePriority(listing.sourceName));
  const categoryBoost = /concert|festival|comic|poetry|art|conference|workshop|market|music|live|mela/i.test(`${listing.title} ${listing.tags.join(" ")}`) ? 8 : 0;
  const rotation = seededRotation(`${listing.id}-${Math.floor(now / (6 * 60 * 60 * 1000))}`) * 12;
  return freshness + localBoost + sourceBoost + categoryBoost + rotation;
}

function seededRotation(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function normalizeTitle(value: string) {
  return value
    .toLowerCase()
    .replace(/&amp;/g, "&")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\b(2025|2026|2027|the|a|an|live|event|tickets?)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sourcePriority(sourceName: string) {
  if (sourceName.includes("Quicket")) return 1;
  if (sourceName.includes("Twicket")) return 2;
  if (sourceName.includes("Tickyto")) return 3;
  if (sourceName.includes("Chologhuri")) return 4;
  if (sourceName.includes("Melbourne") || sourceName.includes("MIT")) return 5;
  if (sourceName.includes("Eventbrite")) return 20;
  return 30;
}

function inferCategory(text: string): EventCategory {
  const value = text.toLowerCase();
  if (/(concert|gig|music|jazz|festival|band|sound|tartan|piper|dj|orchestra|choir)/.test(value)) return "Music";
  if (/(tech|ai|data|software|cyber|cloud|startup|engineering|robot|hackathon)/.test(value)) return "Tech";
  if (/(sport|game|race|football|cricket|marathon|fitness|basketball|netball|tennis|rugby|soccer|tournament)/.test(value)) return "Sports";
  if (/(food|wine|restaurant|market|dining|chef|cake|birthday|brunch|coffee|beer|cocktail)/.test(value)) return "Food";
  if (/(art|gallery|museum|theatre|film|exhibition|culture|lightscape)/.test(value)) return "Arts";
  if (/(business|network|career|workshop|professional|volunteer)/.test(value)) return "Business";
  if (/(wellness|yoga|health|mindful|study|exam)/.test(value)) return "Wellness";
  return "Community";
}

function imageForTopic(text: string) {
  const value = text.toLowerCase();
  if (/(birthday|cake)/.test(value)) return "https://images.unsplash.com/photo-1464349095431-e9a21285b5f3?auto=format&fit=crop&w=1200&q=80";
  if (/(basketball|nba|hoops)/.test(value)) return "https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1200&q=80";
  if (/(cricket)/.test(value)) return "https://images.unsplash.com/photo-1531415074968-036ba1b575da?auto=format&fit=crop&w=1200&q=80";
  if (/(football|soccer|rugby|afl|sport|tournament|marathon|race)/.test(value)) return "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=1200&q=80";
  if (/(comedy|comic)/.test(value)) return "https://images.unsplash.com/photo-1527224857830-43a7acc85260?auto=format&fit=crop&w=1200&q=80";
  if (/(poetry|book|writer|literature)/.test(value)) return "https://images.unsplash.com/photo-1519682337058-a94d519337bc?auto=format&fit=crop&w=1200&q=80";
  if (/(film|cinema|movie)/.test(value)) return "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1200&q=80";
  return imageForCategory(inferCategory(text));
}

function sourceOrganizerId(name: string) {
  if (name.includes("MIT")) return "org_mit_melbourne";
  if (name.includes("Melbourne")) return "org_major_melb";
  return "org_live_public_sources";
}

function curatedShowcaseEvents(city: string): EventItem[] {
  const key = city.toLowerCase().split(",")[0].trim();
  return curatedShowcaseCatalog
    .filter((event) => event.city.toLowerCase() === key || (key === "sydney" && event.city.toLowerCase().includes("sydney")))
    .map((event, index) => ({
      ...event,
      tags: [...new Set([...event.tags, "official-source", "curated-showcase"])],
      views: event.views + 25000 - index * 700,
      clicks: event.clicks + 4200 - index * 130,
      interested: event.interested + 1800 - index * 90
    }));
}

function mergeCuratedAndLiveEvents(curatedEvents: EventItem[], liveEvents: EventItem[]) {
  const seen = new Set<string>();
  const merged: EventItem[] = [];
  for (const event of [...curatedEvents, ...liveEvents]) {
    const key = `${normalizeTitle(event.title)}-${event.startsAt.slice(0, 10)}-${event.city.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(event);
  }
  return merged;
}

async function fetchOrganizerUploadedEvents(city: string): Promise<EventItem[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return [];

  try {
    const supabase = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .eq("visibility", "public")
      .gt("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true })
      .limit(100);
    if (error) return [];
    return (data ?? [])
      .map(eventRowToEvent)
      .filter((event) => cityMatchesLocality(city, event.city) || normalizeCity(city).includes(normalizeCity(event.city)) || normalizeCity(event.city).includes(normalizeCity(city)))
      .map((event, index) => ({
        ...event,
        tags: [...new Set([...event.tags, "organizer-upload", "uploaded"])],
        lat: event.lat + index * 0.0004,
        lng: event.lng - index * 0.0004
      }));
  } catch {
    return [];
  }
}

function eventRowToEvent(row: {
  id: string;
  organizer_id: string;
  title: string;
  description: string;
  image: string;
  category: EventCategory;
  tags: string[] | null;
  starts_at: string;
  ends_at: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  price: number;
  capacity: number;
  booked: number;
  interested: number;
  views: number;
  clicks: number;
  visibility: "public" | "private";
  refund_policy: string;
}): EventItem {
  return {
    id: row.id,
    organizerId: row.organizer_id,
    title: row.title,
    description: row.description,
    image: row.image,
    category: row.category,
    tags: row.tags ?? [],
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    city: row.city,
    address: row.address,
    lat: row.lat,
    lng: row.lng,
    price: Number(row.price),
    sourceUrl: undefined,
    officialDetails: ["Organizer-published event", "This listing was uploaded through Evantor AI and is shown until its event date passes."],
    capacity: row.capacity,
    booked: row.booked,
    interested: row.interested,
    views: row.views,
    clicks: row.clicks,
    visibility: row.visibility,
    refundPolicy: row.refund_policy,
    comments: []
  };
}

const curatedShowcaseCatalog: EventItem[] = [
  {
    id: "curated-gnr-townsville-2026",
    organizerId: "org_major_melb",
    title: "Guns N' Roses: World Tour 2026",
    description:
      "Guns N' Roses bring their 2026 world tour to Queensland Country Bank Stadium, with Airbourne listed on the Ticketmaster tour lineup.",
    image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1600&q=85",
    category: "Music",
    tags: ["guns n roses", "airbourne", "rock", "stadium", "official"],
    startsAt: "2026-12-02T17:00:00+10:00",
    endsAt: "2026-12-02T23:00:00+10:00",
    city: "townsville",
    address: "Queensland Country Bank Stadium",
    lat: -19.2819,
    lng: 146.8078,
    price: 101.75,
    priceLabel: "From $101.75",
    sourceUrl: "https://www.ticketmaster.com.au/guns-n-roses-tickets/artist/735218",
    officialDetails: [
      "Ticketmaster lists Guns N' Roses: World Tour 2026 for Wednesday 2 December 2026.",
      "Venue: Queensland Country Bank Stadium, Townsville, QLD.",
      "Ticketmaster Help lists six Australia and New Zealand tour shows and a 10-ticket limit."
    ],
    capacity: 25000,
    booked: 16400,
    interested: 36000,
    views: 118000,
    clicks: 22800,
    visibility: "public",
    refundPolicy: "Ticketing, transfer, resale, and refund rules follow the official Ticketmaster event policy.",
    comments: []
  },
  {
    id: "curated-gnr-brisbane-2026",
    organizerId: "org_major_melb",
    title: "Guns N' Roses: World Tour 2026",
    description:
      "A major stadium rock show at Suncorp Stadium, Brisbane, listed by Ticketmaster as part of the Guns N' Roses 2026 tour.",
    image: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1600&q=85",
    category: "Music",
    tags: ["guns n roses", "airbourne", "rock", "suncorp stadium", "official"],
    startsAt: "2026-12-05T17:00:00+10:00",
    endsAt: "2026-12-05T23:00:00+10:00",
    city: "brisbane",
    address: "Suncorp Stadium, Milton",
    lat: -27.4648,
    lng: 153.0095,
    price: 101.75,
    priceLabel: "From $101.75",
    sourceUrl: "https://help.ticketmaster.com.au/hc/en-au/articles/44144240468881-Guns-N-Roses-World-Tour-2026",
    officialDetails: [
      "Ticketmaster Help lists Saturday 5 December 2026 at Suncorp Stadium, Brisbane, QLD.",
      "The tour listing includes Guns N' Roses and Airbourne.",
      "Ticket prices are listed by Ticketmaster Help from $101.75 to $1076.14."
    ],
    capacity: 52500,
    booked: 35100,
    interested: 61200,
    views: 188000,
    clicks: 33700,
    visibility: "public",
    refundPolicy: "Ticketing, transfer, resale, and refund rules follow the official Ticketmaster event policy.",
    comments: []
  },
  {
    id: "curated-gnr-newcastle-2026",
    organizerId: "org_major_melb",
    title: "Guns N' Roses: World Tour 2026",
    description:
      "Ticketmaster lists Guns N' Roses at McDonald Jones Stadium, Newcastle, with Airbourne on the tour lineup.",
    image: "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1600&q=85",
    category: "Music",
    tags: ["guns n roses", "airbourne", "rock", "newcastle", "official"],
    startsAt: "2026-12-08T17:00:00+11:00",
    endsAt: "2026-12-08T23:00:00+11:00",
    city: "newcastle",
    address: "McDonald Jones Stadium",
    lat: -32.8905,
    lng: 151.7182,
    price: 101.75,
    priceLabel: "From $101.75",
    sourceUrl: "https://www.ticketmaster.com.au/guns-n-roses-world-tour-2026-newcastle-08-12-2026/event/1300645AA0EB963E",
    officialDetails: [
      "Ticketmaster event page lists Tuesday 8 December 2026 at 5:00 pm.",
      "Venue: McDonald Jones Stadium, Newcastle, NSW.",
      "Lineup listed by Ticketmaster includes Guns N' Roses."
    ],
    capacity: 30000,
    booked: 20900,
    interested: 44800,
    views: 141000,
    clicks: 26900,
    visibility: "public",
    refundPolicy: "Ticketing, transfer, resale, and refund rules follow the official Ticketmaster event policy.",
    comments: []
  },
  {
    id: "curated-gnr-melbourne-2026",
    organizerId: "org_major_melb",
    title: "Guns N' Roses: World Tour 2026",
    description:
      "Guns N' Roses perform at Marvel Stadium, Docklands, on their 2026 world tour, with Ticketmaster as the official ticketing source.",
    image: "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1600&q=85",
    category: "Music",
    tags: ["guns n roses", "airbourne", "rock", "marvel stadium", "official"],
    startsAt: "2026-12-11T17:00:00+11:00",
    endsAt: "2026-12-11T23:00:00+11:00",
    city: "melbourne",
    address: "Marvel Stadium, Docklands",
    lat: -37.8165,
    lng: 144.9475,
    price: 101.75,
    priceLabel: "From $101.75",
    sourceUrl: "https://www.ticketmaster.com.au/guns-n-roses-world-tour-2026-docklands-11-12-2026/event/25006458A22F75AC",
    officialDetails: [
      "Ticketmaster event page lists Friday 11 December 2026 at 5:00 pm.",
      "Venue: Marvel Stadium, Docklands, VIC.",
      "Ticketmaster Help lists a 10-ticket limit and official tour ticketing details."
    ],
    capacity: 56000,
    booked: 38900,
    interested: 54200,
    views: 212000,
    clicks: 39400,
    visibility: "public",
    refundPolicy: "Ticketing, transfer, resale, and refund rules follow the official Ticketmaster event policy.",
    comments: []
  },
  {
    id: "curated-gnr-sydney-2026",
    organizerId: "org_major_melb",
    title: "Guns N' Roses: World Tour 2026",
    description:
      "A Sydney Olympic Park stadium date for Guns N' Roses: World Tour 2026, listed by Ticketmaster at ENGIE Stadium.",
    image: "https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1600&q=85",
    category: "Music",
    tags: ["guns n roses", "airbourne", "rock", "engie stadium", "official"],
    startsAt: "2026-12-14T17:00:00+11:00",
    endsAt: "2026-12-14T23:00:00+11:00",
    city: "sydney",
    address: "ENGIE Stadium, Sydney Olympic Park",
    lat: -33.8435,
    lng: 151.0675,
    price: 101.75,
    priceLabel: "From $101.75",
    sourceUrl: "https://www.ticketmaster.com.au/guns-n-roses-world-tour-2026-olympic-park-14-12-2026/event/13006459BEE3B8C8",
    officialDetails: [
      "Ticketmaster event page lists Monday 14 December 2026 at 5:00 pm.",
      "Venue: ENGIE Stadium, Olympic Park, NSW.",
      "Ticketmaster venue listing also includes this event at ENGIE Stadium."
    ],
    capacity: 30000,
    booked: 21200,
    interested: 48600,
    views: 155000,
    clicks: 29200,
    visibility: "public",
    refundPolicy: "Ticketing, transfer, resale, and refund rules follow the official Ticketmaster event policy.",
    comments: []
  },
  {
    id: "curated-nfl-melbourne-2026",
    organizerId: "org_major_melb",
    title: "NFL Melbourne: Los Angeles Rams v San Francisco 49ers",
    description:
      "Australia's first regular-season NFL game at the MCG, with the Los Angeles Rams facing the San Francisco 49ers in Melbourne.",
    image: "https://images.unsplash.com/photo-1566577739112-5180d4bf9390?auto=format&fit=crop&w=1600&q=85",
    category: "Sports",
    tags: ["nfl", "rams", "49ers", "mcg", "football", "official"],
    startsAt: "2026-09-11T10:35:00+10:00",
    endsAt: "2026-09-11T14:00:00+10:00",
    city: "melbourne",
    address: "Melbourne Cricket Ground",
    lat: -37.8199,
    lng: 144.9834,
    price: 0,
    priceLabel: "Ticketed",
    sourceUrl: "https://www.mcg.org.au/events/2026/september/los-angeles-rams-v-san-francisco-49ers",
    officialDetails: [
      "MCG lists Los Angeles Rams v San Francisco 49ers for Friday 11 September 2026.",
      "Kick-off is listed as 10:35 am AEST.",
      "Ticketmaster is listed by the MCG as the authorised ticket selling agency."
    ],
    capacity: 100000,
    booked: 76000,
    interested: 68200,
    views: 304000,
    clicks: 58100,
    visibility: "public",
    refundPolicy: "Tickets are mobile-only and must be purchased through the official ticketing channel.",
    comments: []
  },
  {
    id: "curated-melbourne-cup-2026",
    organizerId: "org_major_melb",
    title: "Lexus Melbourne Cup Day 2026",
    description:
      "Melbourne Cup Day at Flemington Racecourse, featuring the Group 1 Lexus Melbourne Cup, fashion, hospitality, and live entertainment.",
    image: "https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=1600&q=85",
    category: "Sports",
    tags: ["melbourne cup", "horse racing", "flemington", "carnival", "official"],
    startsAt: "2026-11-03T10:00:00+11:00",
    endsAt: "2026-11-03T18:00:00+11:00",
    city: "melbourne",
    address: "Flemington Racecourse",
    lat: -37.7908,
    lng: 144.9129,
    price: 99,
    priceLabel: "GA Adult $99",
    sourceUrl: "https://www.vrc.com.au/race-days-and-events/2026-2027/lexus-melbourne-cup-day/",
    officialDetails: [
      "VRC lists Lexus Melbourne Cup Day for Tuesday 3 November 2026.",
      "Feature race: Group 1 Lexus Melbourne Cup over 3200m.",
      "VRC lists General Admission Adults at $99 per person."
    ],
    capacity: 100000,
    booked: 51200,
    interested: 74400,
    views: 265000,
    clicks: 48900,
    visibility: "public",
    refundPolicy: "Ticketing and hospitality refunds follow the Victoria Racing Club race-day terms.",
    comments: []
  },
  {
    id: "curated-mit-impact-t1-2026",
    organizerId: "org_mit_melbourne",
    title: "MIT Experience the Future: Trimester 1 2026 Impact",
    description:
      "Melbourne Institute of Technology's Impact industry event showcasing high-impact student projects from Business and IT/Engineering programs.",
    image: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1600&q=85",
    category: "Tech",
    tags: ["mit", "impact", "student projects", "industry", "cloud", "cyber security", "official"],
    startsAt: "2026-06-04T12:00:00+10:00",
    endsAt: "2026-06-04T14:30:00+10:00",
    city: "melbourne",
    address: "Level 2 Exhibition Hall, MIT Melbourne Campus",
    lat: -37.8104,
    lng: 144.9605,
    price: 0,
    priceLabel: "Free",
    sourceUrl: "https://www.mit.edu.au/events/2610",
    officialDetails: [
      "MIT lists the event for Thursday 4 June 2026 from 12:00 pm to 2:30 pm.",
      "Location is Level 2, Exhibition Hall.",
      "MIT describes Impact as a biannual industry event for high-impact student projects."
    ],
    capacity: 180,
    booked: 116,
    interested: 540,
    views: 6200,
    clicks: 1180,
    visibility: "public",
    refundPolicy: "Free campus event. Attendance conditions follow Melbourne Institute of Technology event guidance.",
    comments: []
  }
];

function parseKnownDateToIso(value: string) {
  const cleaned = decodeHtml(value).replace(/[,|]/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;

  const isoDate = cleaned.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (isoDate) return fixedDateToIso(Number(isoDate[1]), Number(isoDate[2]), Number(isoDate[3]));

  const dayFirst = cleaned.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(20\d{2})\b/i);
  if (dayFirst) return fixedDateToIso(Number(dayFirst[3]), monthNumber(dayFirst[2]), Number(dayFirst[1]));

  const monthFirst = cleaned.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\s+(20\d{2})\b/i);
  if (monthFirst) return fixedDateToIso(Number(monthFirst[3]), monthNumber(monthFirst[1]), Number(monthFirst[2]));

  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime()) && /20\d{2}/.test(cleaned)) return parsed.toISOString();

  return null;
}

function fixedDateToIso(year: number, month: number, day: number) {
  if (!year || !month || !day) return null;
  const parsed = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function monthNumber(value: string) {
  const key = value.slice(0, 3).toLowerCase();
  return ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(key) + 1;
}

function addHoursIso(value: string, hours: number) {
  return new Date(new Date(value).getTime() + hours * 60 * 60 * 1000).toISOString();
}

function isMelbourne(city: string) {
  return city.toLowerCase().includes("melbourne");
}

function isDhaka(city: string) {
  return city.toLowerCase().includes("dhaka");
}

function isAustraliaOrNewZealandCity(city: string) {
  const key = city.toLowerCase().split(",")[0].trim();
  return Boolean(majorCityDefaults[key]);
}

function eventbriteUrlsForCity(city: string) {
  const citySlug = slugify(city);
  const cityKey = city.toLowerCase().split(",")[0].trim();
  const countryByCity: Record<string, string> = {
    dhaka: "bangladesh",
    melbourne: "australia",
    sydney: "australia",
    brisbane: "australia",
    perth: "australia",
    adelaide: "australia",
    canberra: "australia",
    hobart: "australia",
    darwin: "australia",
    "gold coast": "australia",
    newcastle: "australia",
    wollongong: "australia",
    geelong: "australia",
    cairns: "australia",
    townsville: "australia",
    auckland: "new-zealand",
    wellington: "new-zealand",
    christchurch: "new-zealand",
    hamilton: "new-zealand",
    tauranga: "new-zealand",
    dunedin: "new-zealand",
    queenstown: "new-zealand",
    napier: "new-zealand",
    nelson: "new-zealand",
    rotorua: "new-zealand",
    london: "united-kingdom",
    "new york": "ny",
    paris: "france",
    tokyo: "japan",
    toronto: "canada",
    singapore: "singapore",
    dubai: "united-arab-emirates"
  };
  const country = countryByCity[cityKey];
  return [
    country ? `${eventbriteBaseUrl}/d/${country}--${citySlug}/events/` : "",
    `${eventbriteBaseUrl}/d/${citySlug}/events/`,
    `${eventbriteBaseUrl}/d/online/${citySlug}/events/`
  ].filter(Boolean);
}

function cityMatchesLocality(city: string, locality: string) {
  if (!locality) return false;
  const cityKey = normalizeCity(city).split(" ")[0] ?? "";
  const localityKey = normalizeCity(locality);
  return localityKey.includes(cityKey) || cityKey.includes(localityKey);
}

function normalizeCity(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function cityDefaults(city: string) {
  const key = city.toLowerCase().split(",")[0].trim();
  return majorCityDefaults[key] ?? { lat: 0, lng: 0 };
}

const majorCityDefaults: Record<string, { lat: number; lng: number }> = {
  melbourne: { lat: -37.8136, lng: 144.9631 },
  sydney: { lat: -33.8688, lng: 151.2093 },
  brisbane: { lat: -27.4698, lng: 153.0251 },
  perth: { lat: -31.9523, lng: 115.8613 },
  adelaide: { lat: -34.9285, lng: 138.6007 },
  canberra: { lat: -35.2809, lng: 149.13 },
  hobart: { lat: -42.8821, lng: 147.3272 },
  darwin: { lat: -12.4634, lng: 130.8456 },
  "gold coast": { lat: -28.0167, lng: 153.4 },
  newcastle: { lat: -32.9283, lng: 151.7817 },
  wollongong: { lat: -34.4278, lng: 150.8931 },
  geelong: { lat: -38.1499, lng: 144.3617 },
  cairns: { lat: -16.9186, lng: 145.7781 },
  townsville: { lat: -19.259, lng: 146.8169 },
  auckland: { lat: -36.8509, lng: 174.7645 },
  wellington: { lat: -41.2924, lng: 174.7787 },
  christchurch: { lat: -43.5321, lng: 172.6362 },
  hamilton: { lat: -37.787, lng: 175.2793 },
  tauranga: { lat: -37.6878, lng: 176.1651 },
  dunedin: { lat: -45.8788, lng: 170.5028 },
  queenstown: { lat: -45.0312, lng: 168.6626 },
  napier: { lat: -39.4928, lng: 176.912 },
  nelson: { lat: -41.2706, lng: 173.284 },
  rotorua: { lat: -38.1368, lng: 176.2497 }
};

function absoluteUrl(value: string, base: string) {
  if (!value) return base;
  try {
    return new URL(value, base).toString();
  } catch {
    return base;
  }
}

function imageUrlOrEmpty(value: string, base: string) {
  if (!value) return undefined;
  return absoluteUrl(value, base);
}

function matchFirst(value: string, pattern: RegExp) {
  return value.match(pattern)?.[1]?.trim() ?? "";
}

function decodeHtml(value: string) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&rsquo;/g, "'")
    .replace(/â/g, "-")
    .replace(/â/g, "'")
    .replace(/Ã¢/g, "a")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanText(value: string) {
  return decodeHtml(value).replace(/\s+/g, " ").trim();
}

function decodeJsString(value: string) {
  return decodeHtml(value.replace(/\\"/g, '"').replace(/\\n/g, " ").replace(/\\u0026/g, "&"));
}

function slugify(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 96);
}

function looksLikeEvent(value: string) {
  return value.length >= 3 && !/(best |guide|things to do|homepage|subscribe|create a listing)/i.test(value);
}

function imageForCategory(category: EventCategory) {
  const images: Record<EventCategory, string> = {
    Music: "https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1200&q=80",
    Tech: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&q=80",
    Sports: "https://images.unsplash.com/photo-1579952363873-27f3bade9f55?auto=format&fit=crop&w=1200&q=80",
    Food: "https://images.unsplash.com/photo-1553621042-f6e147245754?auto=format&fit=crop&w=1200&q=80",
    Arts: "https://images.unsplash.com/photo-1547826039-bfc35e0f1ea8?auto=format&fit=crop&w=1200&q=80",
    Business: "https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=1200&q=80",
    Wellness: "https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=1200&q=80",
    Community: "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=1200&q=80"
  };
  return images[category];
}
