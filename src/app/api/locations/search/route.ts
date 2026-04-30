import { NextResponse } from "next/server";

type OpenMeteoPlace = {
  id?: number;
  name?: string;
  latitude?: number;
  longitude?: number;
  country?: string;
  admin1?: string;
  timezone?: string;
  population?: number;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();

  if (!q || q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  const params = new URLSearchParams({
    name: q,
    count: "10",
    language: "en",
    format: "json"
  });

  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, {
    next: { revalidate: 60 * 60 * 24 }
  });

  if (!response.ok) {
    return NextResponse.json({ results: [] }, { status: 502 });
  }

  const data = (await response.json()) as { results?: OpenMeteoPlace[] };
  const results = (data.results ?? [])
    .filter((place) => place.name && typeof place.latitude === "number" && typeof place.longitude === "number")
    .map((place) => ({
      id: String(place.id ?? `${place.name}-${place.latitude}-${place.longitude}`),
      city: place.name,
      label: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
      lat: place.latitude,
      lng: place.longitude,
      country: place.country,
      admin1: place.admin1,
      timezone: place.timezone,
      population: place.population
    }));

  return NextResponse.json({ results });
}
