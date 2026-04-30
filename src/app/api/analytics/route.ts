import { NextResponse } from "next/server";
import { events, organizerTrend } from "@/lib/data";
import { predictCrowd } from "@/lib/ai";

export async function GET() {
  const primaryEvent = events[0];
  const revenue = events.reduce((sum, event) => sum + event.booked * event.price, 0);
  const views = events.reduce((sum, event) => sum + event.views, 0);
  const clicks = events.reduce((sum, event) => sum + event.clicks, 0);
  const joins = events.reduce((sum, event) => sum + event.booked, 0);

  return NextResponse.json({
    totals: {
      views,
      clicks,
      joins,
      revenue,
      conversionRate: Number((joins / clicks).toFixed(3))
    },
    trend: organizerTrend,
    prediction: predictCrowd(primaryEvent),
    demographics: [
      { label: "18-24", value: 19 },
      { label: "25-34", value: 42 },
      { label: "35-44", value: 25 },
      { label: "45+", value: 14 }
    ]
  });
}
