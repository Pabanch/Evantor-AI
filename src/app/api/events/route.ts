import { NextResponse } from "next/server";
import { events } from "@/lib/data";
import { rankEvents } from "@/lib/ai";

export async function GET() {
  return NextResponse.json({
    events,
    recommendations: rankEvents()
  });
}

export async function POST(request: Request) {
  const payload = await request.json();
  const created = {
    id: `evt_${Date.now()}`,
    organizerId: "org_nova",
    image: "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80",
    booked: 0,
    interested: 0,
    views: 0,
    clicks: 0,
    visibility: "public",
    refundPolicy: "Refunds are available until 7 days before the event.",
    comments: [],
    ...payload
  };

  return NextResponse.json({ event: created, persisted: false }, { status: 201 });
}
