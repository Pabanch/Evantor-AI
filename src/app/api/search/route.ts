import { NextResponse } from "next/server";
import { parseSmartSearch, searchEvents } from "@/lib/ai";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  return NextResponse.json({
    query: q,
    intent: parseSmartSearch(q),
    results: searchEvents(q)
  });
}
