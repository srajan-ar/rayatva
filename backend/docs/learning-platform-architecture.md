# Learning Platform Architecture

## Responsibilities

| Concern | Owner |
| --- | --- |
| Pages and student interface | Next.js (`web/`) |
| Sign-in and identity | Supabase Auth (browser uses the publishable key) |
| Access decisions, course data, enrolments, progress | Express API (`backend/`) |
| Business data | Supabase PostgreSQL via Prisma |
| Video storage, encoding and delivery | Cloudflare Stream |

The browser never receives Cloudflare credentials, signing keys or webhook secrets. Video files never pass through Express: they go from the admin's browser straight to Cloudflare.

## Authentication and roles

- The browser signs in with Supabase Auth and sends the access token as `Authorization: Bearer <token>`.
- `requireAuth` verifies the token against the project JWKS (`<SUPABASE_URL>/auth/v1/.well-known/jwks.json`): signature, issuer, audience and expiry. Only asymmetric keys (ES256, RS256, EdDSA) are accepted. Legacy HS256 shared-secret tokens are rejected, so the Supabase project must use JWT signing keys.
- Anonymous Supabase sessions are rejected.
- A verified identity is mapped to a `User` row (created as `STUDENT` on first sign-in). **Roles come only from the database.** Token claims never grant `ADMIN`.
- To make someone an administrator, an operator updates `User.role` to `ADMIN` in the database. There is no API for this, by design.
- If `AUTH_PROVIDER` is not `supabase`, every protected route returns `503`. Protected routes never become public.

## Data model

```text
User 1─* Enrollment *─1 Course 1─* CourseModule 1─* Lesson 1─* VideoAsset
User 1─* LessonProgress *─1 Lesson
Lesson ─(activeVideoAssetId)→ VideoAsset   (the video students see)
```

| Model | Notes |
| --- | --- |
| `User` | `authUserId` unique (Supabase user id). `role` is `STUDENT` or `ADMIN`. |
| `Course` | `slug` unique. Status: `DRAFT`, `PUBLISHED` or `ARCHIVED`. `priceAmount` (minor units, e.g. paise) and `currency` are nullable: null means pricing is pending. `publishedAt` is set on first publish. |
| `CourseModule` | Ordered by `position`. Deleted with its course (cascade). |
| `Lesson` | `type` is `VIDEO` or `RESOURCE` (for future non-video lessons). It has its own status. `activeVideoAssetId` points to the current video. |
| `VideoAsset` | One row per upload. `(provider, providerVideoId)` is unique. Stores only the Cloudflare video uid, never upload URLs or tokens. `lessonId` uses `onDelete: Restrict`, so a lesson cannot be deleted while it still references provider videos that need clean-up. |
| `Enrollment` | `(userId, courseId)` is unique. Status: `PENDING`, `ACTIVE`, `CANCELLED`, `EXPIRED` or `REFUNDED`. `source` is `PAYMENT` or `ADMIN_GRANT`. `externalReference` is unique (for future payment ids). Course and user deletion are restricted. |
| `LessonProgress` | `(userId, lessonId)` is unique. `positionSeconds`, sticky `completed` and `completedAt`. |

### Video replacement

Uploading a new video for a lesson creates a new `VideoAsset`. The lesson keeps playing its current active video until the new one is `READY`. Then `activeVideoAssetId` switches, unless a newer asset is already active. Old assets stay for history and can be deleted through the admin API, which also deletes them at Cloudflare.

## Access rule

`isEnrollmentActive` is the single entitlement rule: status `ACTIVE`, and `expiresAt` is null or in the future. Students can access a lesson (outline, playback, progress) only when all of these hold:

1. The user is authenticated.
2. The lesson's course, derived on the server from the lesson, is `PUBLISHED`.
3. The lesson is `PUBLISHED`.
4. The user has an active enrolment for that course.

Unpublished content returns `404`, so its existence is not revealed. Missing enrolment returns `403`. Administrators can preview any lesson. Client-supplied user ids, course ids, payment flags and local storage are never used for access.

## Progress

- Reports are validated against the lesson duration (5 s tolerance, then clamped).
- A video lesson can be marked complete only at 90% or more of a known duration. Completion is sticky.
- One row per user and lesson (upsert), so duplicate reports are safe.
- The frontend reports at most every 30 s, on pause, on page exit and on completion.
- Progress is learning data only. It never grants access. Certificates are not generated: completion rules for certificates are not yet defined.

## Payments (not implemented)

No payment provider has been selected. Today the only way to create an active enrolment is the admin grant (`POST /api/v1/admin/courses/:courseId/enrollments`, `source = ADMIN_GRANT`), for example after an offline payment.

When a provider is chosen:

1. Create a checkout or order on the server, bound to the authenticated user and course. Create a `PENDING` enrolment.
2. Add a provider webhook route (raw body, signature verified, like the Stream webhook).
3. On a verified "paid" event, set the enrolment to `ACTIVE` with `source = PAYMENT` and `externalReference = <provider payment id>`. The unique reference makes replays harmless.
4. Handle refunds and chargebacks by setting the status to `REFUNDED` or `CANCELLED`.
5. Never activate an enrolment from a frontend "payment succeeded" callback.

## Database connection

Diagnosed on 2026-12-12:

- **Session pooler** (`aws-*.pooler.supabase.com:5432`): the server certificate chains to the private *Supabase Root 2021 CA*, which is not in the system trust store. That caused `SELF_SIGNED_CERT_IN_CHAIN`. The fix is to trust that CA explicitly. It is committed at `certs/supabase-prod-ca-2021.crt`, SHA-256 `80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`, which matches the root the server presents. Set `DATABASE_SSL_CA_FILE` (or `DATABASE_SSL_CA` with the PEM inline).
- **Direct host** (`db.<ref>.supabase.co`) is IPv6-only unless the IPv4 add-on is enabled. On IPv4-only networks it fails with `ENOTFOUND`. Use the session pooler URL for `DIRECT_URL` (Supabase's recommendation for persistent servers).
- The app always uses TLS for remote databases, with full certificate and hostname verification. It removes URL SSL parameters that would override the CA. `prisma.config.ts` passes the CA to the Prisma schema engine (`sslmode=require&sslcert=<path>&sslaccept=strict`; the path must use forward slashes on Windows).
- Verified against the real database with the CA: runtime `SELECT 1` works, and `prisma migrate diff --from-config-datasource` works. The `public` schema had no tables.

## Migrations (not applied)

- `20261212000000_enquiry_notifications`: enquiry and notification outbox.
- `20261212000100_learning_platform`: the learning domain.
- Migration 1 first removes Supabase's default grants of future tables and sequences in `public` to `anon`/`authenticated` (for the role that runs migrations). Each migration then enables RLS on its tables (no policies) and explicitly revokes `anon`/`authenticated` privileges. Functions are executable by `PUBLIC` through a global Postgres default, so any future function in `public` must revoke EXECUTE explicitly (enforced by `src/migrations.test.ts`). Supabase's Data API would otherwise let anyone holding the publishable key read tables or insert enrolments. Every new table needs the same treatment; `src/migrations.test.ts` enforces it.
- Verified locally: both apply cleanly on Postgres (PGlite), produce exactly the Prisma schema, and block the API roles. They have not been applied to Supabase.
- To apply after approval, with `DIRECT_URL` set to the session pooler and `DATABASE_SSL_CA_FILE` set: `npm run db:migrate:deploy`, then `npx prisma migrate status`.
- Also recommended: in Supabase → Settings → API, remove `public` from the exposed schemas, because the app does not use the Data API.

## Known limitations

- No admin UI yet. Course management uses the admin API.
- No frontend test infrastructure exists. The frontend is verified by type-check, lint and production build only.
- The general API rate limit (default 100 requests per 15 minutes per IP) is shared by playback and progress calls. Raise `API_RATE_LIMIT_MAX` for production learning traffic.
- Deleting a lesson's active video leaves the lesson without a video. Older `READY` assets are not re-activated automatically.
- Signed URLs restrict who can start playback and from which origins. They are not DRM and cannot prevent screen recording.
