# Evento AI Marketplace

A full-stack Next.js foundation for a two-sided AI-powered event marketplace where the same account can switch between customer and organizer mode.

## What is included

- Customer timeline with recommendations, trending, nearby, filters, save/join actions, smart search, and event details.
- Organizer workspace with event creation/editing surface, revenue analytics, funnel metrics, demographics, AI demand forecast, and operational suggestions.
- AI service layer for cold-start, hybrid ranking, NLP intent parsing, chatbot responses, title/description/marketing suggestions, spam/fake event risk, and attendance prediction.
- Ticketing flow scaffolding with free joins, paid checkout endpoint, QR-ready ticket wallet, waitlist state, refund policy fields, and Stripe integration boundary.
- API routes for events, recommendations, smart search, chatbot, tickets, analytics, and organizer event creation.
- Production architecture notes for PostgreSQL, Redis, Elasticsearch/OpenSearch, FAISS/Pinecone, Stripe, Google Maps, notifications, and ML evaluation.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## External service boundaries

The app runs without credentials using seeded data and deterministic AI helpers. Replace the in-memory repository in `src/lib/data.ts` with PostgreSQL/Redis, wire `src/lib/ai.ts` to Python model endpoints or hosted LLMs, and connect `src/app/api/tickets/route.ts` to Stripe Checkout/PaymentIntents for live payments.
