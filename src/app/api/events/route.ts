import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const city = url.searchParams.get("city") || "Melbourne";
  const params = new URLSearchParams({
    city,
    lat: url.searchParams.get("lat") || "",
    lng: url.searchParams.get("lng") || ""
  });
  const response = await fetch(new URL(`/api/city-events?${params.toString()}`, request.url), {
    next: { revalidate: 120 }
  });
  const data = await response.json();
  return NextResponse.json(data, { status: response.status });
}

export async function POST() {
  return NextResponse.json(
    {
      error: "Manual event creation is disabled. Evantor AI only publishes live public-source events with real URLs and upcoming dates."
    },
    { status: 410 }
  );
}
