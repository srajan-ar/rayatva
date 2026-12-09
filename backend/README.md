# RAYATVA Backend

TypeScript/Express REST API for RAYATVA.

## Requirements

- Node.js 20.19+, 22.12+, or 24+
- PostgreSQL/Supabase database
- npm

## Setup

1. Copy `.env.example` to `.env`.
2. Set the frontend origin, runtime database URL, and migration database URL.
3. Install dependencies with `npm install`.
4. Generate the Prisma client with `npm run db:generate`.

## Commands

- `npm run dev` — start the development server
- `npm run build` — compile TypeScript
- `npm start` — run the compiled server
- `npm test` — run the test suite
- `npm run lint` — lint TypeScript source
- `npm run format:check` — verify formatting
- `npm run format` — format source and configuration
- `npm run db:validate` — validate the Prisma schema
- `npm run db:migrate` — create and apply a development migration
- `npm run db:migrate:deploy` — apply migrations in deployment

## API

- `GET /api/v1/health` — process liveness
- `GET /api/v1/health/ready` — database readiness
- `POST /api/v1/enquiries` — submit a contact enquiry

See `docs/api.md` for request and response contracts.

## Security

- Never commit `.env` or database credentials.
- Configure CORS using `FRONTEND_URL`.
- Configure proxy trust only for a known reverse-proxy deployment.
- Configure enquiry-specific and general API rate limits.
- Personal form content must not be included in logs.

## Deployment

- Build with `npm run build`.
- Start with `npm start`.
- Use `GET /api/v1/health` for process liveness.
- Use `GET /api/v1/health/ready` for database readiness.
- Configure `PORT`, `FRONTEND_URL`, `DATABASE_URL`, and production proxy/rate-limit values at the hosting platform.
- Run `npm run check` before deployment.
- Apply migrations separately after the migration target is verified.

## Environment variables

Required in production:

- `NODE_ENV=production`
- `PORT` — integer from 1–65535
- `FRONTEND_URL` — comma-separated public HTTPS origins; development hosts are rejected
- `DATABASE_URL` — runtime PostgreSQL connection URL
- `DIRECT_URL` — migration PostgreSQL connection URL
- `TRUST_PROXY` — configured proxy hops or trusted proxy setting

Optional:

- `API_RATE_LIMIT_WINDOW_MS` — default `900000`, range `1000–86400000`
- `API_RATE_LIMIT_MAX` — default `100`, range `1–10000`
- `ENQUIRY_RATE_LIMIT_WINDOW_MS` — default `900000`, range `1000–86400000`
- `ENQUIRY_RATE_LIMIT_MAX` — default `10`, range `1–500`

Development and test environments retain local defaults. Production startup rejects missing database settings, localhost frontend origins, and unconfigured proxy trust.

## Email notifications

The implementation uses a provider-neutral email service with a Resend adapter.

Required when `EMAIL_NOTIFICATIONS_ENABLED=true`:

- `EMAIL_PROVIDER=resend`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `EMAIL_TO` — comma-separated recipient addresses
- `EMAIL_TIMEOUT_MS` — optional, default `10000`, range `1000–60000`

Enquiry persistence and notification enqueue happen in one database transaction. Delivery is handled through the durable `NotificationOutbox` table by running:

```text
npm run notifications:process
```

Run this command through a scheduled worker or external job runner. It is not an in-memory queue. Provider failures are retried by the database outbox; provider acceptance is confirmed only by a successful provider response containing a provider message ID.

Reliable delivery remains blocked until the notification migration is applied and database connectivity is available.
