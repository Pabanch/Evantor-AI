import { NextResponse } from "next/server";
import { rankEvents } from "@/lib/ai";

export async function GET() {
  return NextResponse.json({
    strategy: ["cold-start", "collaborative filtering", "content-based", "hybrid ranking", "embedding similarity"],
    recommendations: rankEvents()
  });
}
