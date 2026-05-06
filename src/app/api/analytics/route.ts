import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    totals: {
      views: 0,
      clicks: 0,
      joins: 0,
      revenue: 0,
      conversionRate: 0
    },
    trend: [],
    prediction: null,
    demographics: [],
    note: "No verified source analytics are connected. Evantor AI returns zero instead of estimated or dummy analytics."
  });
}
