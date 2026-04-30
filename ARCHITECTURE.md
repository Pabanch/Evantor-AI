# Evento Production Architecture

## Runtime Shape

- Frontend: Next.js App Router, responsive React client islands, Tailwind CSS, Recharts, API routes.
- Backend: Next.js route handlers for the local prototype. For production, split high-compute AI into Python FastAPI services.
- Database: PostgreSQL for users, profiles, events, tickets, follows, comments, reactions, search history, and organizer analytics.
- Cache and queues: Redis for feed cache, recommendation cache, rate limiting, ticket hold locks, notification jobs, and chatbot session memory.
- Search: Elasticsearch/OpenSearch for structured + NLP search, backed by vector similarity from FAISS, pgvector, or Pinecone.
- Payments: Stripe Checkout or PaymentIntents, Stripe webhooks for paid ticket confirmation, refunds, and disputes.
- Maps: Google Maps Places + Geocoding APIs, with persisted lat/lng and radius queries.
- Notifications: mobile push through FCM/APNs, email through Resend/SES, in-app notification table.

## Core Tables

- `users`: auth identity, email, login providers, role flags, status.
- `profiles`: interests, location, age/budget preferences, event-type preferences.
- `organizers`: public organizer profile, verification, payout state, follower count.
- `events`: content, location, visibility, capacity, price, refund policy, spam/fake risk.
- `event_media`: banners and generated assets.
- `tickets`: status, Stripe payment intent/session, QR payload, refund state, waitlist position.
- `interactions`: view, click, like, save, interested, share, time-spent, comment.
- `search_history`: query text, parsed intent, clicked event ids.
- `recommendation_impressions`: model version, ranking score, reason, clicked/booked outcome.
- `analytics_rollups`: per-event and per-organizer hourly/daily metrics.
- `ab_experiments`: experiment, variant, user assignment, conversion events.

## AI and ML Phases

1. Cold start: popularity, category, location, recency, capacity scarcity.
2. Collaborative filtering: user-user similarity, item-item similarity, matrix factorization on saves, joins, clicks, and time-spent.
3. Hybrid ranker: content embeddings, collaborative features, query intent, location, price/budget fit, social proof, and behavior history.
4. Advanced models: deep retrieval/ranking, user/event embeddings, event clustering, interest prediction, sellout and no-show models.

## Model Outputs

- Event recommendations: reason strings such as "Because you attended X", "Popular near you", and "You might like this weekend".
- Similar events: embedding nearest neighbors plus category/tag/location boosts.
- Crowd prediction: attendance regression, peak arrival classification, no-show probability, demand forecast, heatmap intensity.
- Organizer AI: title, description, banner prompt, best time, price, marketing text, category/tag suggestions.
- Trust AI: spam detection, fake event detection, abuse scoring, duplicate event detection.

## Security and Reliability

- Re-check authorization in every route handler and server action, not only middleware/proxy.
- Use Stripe webhook signatures, idempotency keys, and short ticket reservation holds.
- Store QR codes as signed payloads and validate server-side at check-in.
- Rate limit chatbot, search, and ticket purchase endpoints.
- Log recommendation impressions for auditability and model evaluation.
- Use feature flags and A/B testing for ranking model rollouts.
