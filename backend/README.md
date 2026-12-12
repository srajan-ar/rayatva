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
- `GET /api/v1/courses`, `GET /api/v1/courses/:slug` — public course catalogue
- `/api/v1/me/*` — student courses, signed playback and progress (authenticated)
- `/api/v1/admin/*` — course, enrolment and video management (`ADMIN` role)
- `POST /api/v1/webhooks/cloudflare-stream` — signed Cloudflare Stream webhook

See `docs/api.md` (enquiries and health) and `docs/course-api.md` (learning platform) for contracts.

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
- `AUTHENTICATED_RATE_LIMIT_MAX` — per IP per 15 min on `/me` and `/admin`, default `1000`
- `PLAYBACK_RATE_LIMIT_MAX` — per user per 15 min, default `60`
- `PROGRESS_RATE_LIMIT_MAX` — per user per 15 min, default `200`
- `UPLOAD_RATE_LIMIT_MAX` — per admin per hour, default `30`
- `WEBHOOK_RATE_LIMIT_MAX` — per IP per minute, default `600`

The general limit applies only to public routes. Authenticated route groups use the limits above, and the per-user limits are keyed by the verified user, so students behind a shared IP do not block each other. Login and sign-up go straight to Supabase Auth: configure its rate limits (and CAPTCHA, if needed) in the Supabase dashboard under Authentication → Rate Limits.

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

## Learning platform

- Architecture, data model, access rules and the payment plan: `docs/learning-platform-architecture.md`
- Cloudflare Stream setup, uploads, webhooks and signed playback: `docs/cloudflare-stream.md`
- API reference: `docs/course-api.md`

Authentication (`AUTH_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_JWT_AUDIENCE`) verifies Supabase access tokens through the project JWKS. Roles are stored in the database. Protected routes return `503` until authentication is configured.

Video (`CLOUDFLARE_STREAM_*`) is disabled by default. When `CLOUDFLARE_STREAM_ENABLED=true` in production, the account id, API token, customer code, signing key id and key, webhook secret and allowed origins are required.

The learning tables have **no migration yet**. They need working database connectivity and explicit approval before one is created and applied.

## Testing on Windows

Run the tests from a path with an uppercase drive letter (e.g. `C:\...`). If the working directory is reported as `c:\...`, Vitest can load two copies of itself and every suite fails with `Cannot read properties of undefined (reading 'config')`.
