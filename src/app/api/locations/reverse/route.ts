import { NextResponse } from "next/server";

type NominatimReverse = {
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state?: string;
    country?: string;
  };
  display_name?: string;
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = searchParams.get("lat");
  const lng = searchParams.get("lng");

  if (!lat || !lng) {
    return NextResponse.json({ error: "Missing coordinates" }, { status: 400 });
  }

  const params = new URLSearchParams({
    format: "jsonv2",
    lat,
    lon: lng,
    zoom: "10",
    addressdetails: "1",
    "accept-language": "en"
  });

  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
    headers: {
      "User-Agent": "EvantorAI/0.1 local development"
    },
    next: { revalidate: 60 * 60 * 24 }
  });

  if (!response.ok) {
    return NextResponse.json({ error: "Reverse geocoding failed" }, { status: 502 });
  }

  const data = (await response.json()) as NominatimReverse;
  const address = data.address ?? {};
  const city = address.city ?? address.town ?? address.village ?? address.municipality ?? address.county ?? "Current location";
  const label = [city, address.state, address.country].filter(Boolean).join(", ");

  return NextResponse.json({
    city,
    label,
    lat: Number(lat),
    lng: Number(lng),
    source: "OpenStreetMap Nominatim"
  });
}
