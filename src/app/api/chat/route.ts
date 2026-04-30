import { NextResponse } from "next/server";
import { chatbotReply } from "@/lib/ai";
import { currentUser } from "@/lib/data";
import type { UserProfile } from "@/lib/types";

export async function POST(request: Request) {
  const { message, user } = await request.json();
  return NextResponse.json(await chatbotReply(String(message ?? ""), isUserProfile(user) ? user : currentUser));
}

function isUserProfile(value: unknown): value is UserProfile {
  return Boolean(value && typeof value === "object" && "id" in value && "interests" in value && "location" in value);
}
