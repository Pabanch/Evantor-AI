import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { currentUser, getEvent, tickets } from "@/lib/data";

export async function GET() {
  const wallet = await Promise.all(
    tickets.map(async (ticket) => ({
      ...ticket,
      event: getEvent(ticket.eventId),
      qrDataUrl: await QRCode.toDataURL(ticket.qrPayload)
    }))
  );
  return NextResponse.json({ wallet });
}

export async function POST(request: Request) {
  const { eventId } = await request.json();
  const event = getEvent(String(eventId));
  if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });

  const waitlisted = event.booked >= event.capacity;
  const ticket = {
    id: `tkt_${Date.now()}`,
    eventId: event.id,
    userId: currentUser.id,
    status: waitlisted ? "waitlisted" : event.price > 0 ? "paid" : "joined",
    qrPayload: `evento:${currentUser.id}:${event.id}:${Date.now()}`,
    createdAt: new Date().toISOString(),
    checkout:
      event.price > 0
        ? {
            provider: "stripe",
            mode: "payment",
            amount: event.price * 100,
            currency: "aud",
            integration: "Replace this stub with Stripe Checkout Session or PaymentIntent creation."
          }
        : null
  };

  return NextResponse.json({ ticket, waitlisted }, { status: 201 });
}
