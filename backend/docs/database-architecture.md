# RAYATVA Database Architecture Assessment

## Toolchain

- Runtime: Node.js v25.6.1
- TypeScript: 5.9.x locally via npx, but project package currently resolves TypeScript 7.0.2
- Existing backend: Express 5, Zod 4, Vitest 4, and NodeNext module resolution
- Baseline: `npm run build` passes and `npm test` passes 10 tests

## Prisma compatibility decision

Use **Prisma 7.10.1** for both `prisma` and `@prisma/client`. This is the current stable `@prisma/client` release and avoids the current 8.0.0 release-candidate CLI tag. Prisma 7.10.1 supports Node.js 20.19+, 22.12+, or 24+, so the current Node.js 25 runtime is supported.

Prisma 7 requires a Prisma configuration file and uses a JavaScript database adapter rather than relying on the legacy generated-engine setup. The implementation will use `@prisma/adapter-pg` with `pg`.

## Supabase connection decision

The backend is currently designed as a persistent Node.js/Express process. The recommended runtime connection is:

- **Direct connection** for deployments with IPv6 or Supabase's IPv4 add-on: port `5432`, host `db.<project-ref>.supabase.co`.
- **Session pooler** for persistent IPv4-only deployments: port `5432`, host and username from the Supabase dashboard.
- **Transaction pooler** only if the backend is deployed to serverless or highly dynamic short-lived instances: port `6543`, append `pgbouncer=true`, and use a separate direct/session URL for migrations.

Direct connection is preferred when available because it provides normal PostgreSQL behavior and supports Prisma migrations. The session pooler is the safe IPv4 fallback for a persistent backend. The shared transaction pooler should not be the primary runtime URL for the proposed persistent server because it does not support some PostgreSQL session features and requires Prisma prepared statements to be disabled.

For migrations, use the direct or session-mode URL rather than the shared transaction-pooler URL.

## Environment variables

The application will distinguish runtime and migration/database configuration:

- `DATABASE_URL`: runtime application connection.
- `DIRECT_URL`: direct/session migration connection, when the runtime uses transaction mode.

Placeholders only will be committed to `.env.example`. Real credentials remain in `.env`, which is ignored by Git.

## Frontend findings

The contact page is a mailto-based workflow. It collects:

- Selected service (one of six fixed values)
- Name (required)
- Email (required)
- Phone/WhatsApp (optional)
- Message (required)

Submission currently opens the user's email application addressed to `rayatva.co@gmail.com`; there is no backend submission or persisted enquiry.

The Courses section is a mixed frontend gallery: one "Video Editing" course is available and has a static "ENROLMENT IS OPEN" label, while Digital Marketing, Entrepreneurship, and Manifestation are coming soon. There is no course detail route, enrollment request, registration form, or backend API in the inspected frontend.

The Testimonials section contains clearly marked placeholders and explicitly asks for approved, genuine testimonials. It is not yet grounded in real data and should not produce speculative testimonial tables.

## Scope boundary

Phase 02 establishes Prisma and database lifecycle infrastructure only. No application data tables or contact/course/testimonial schema will be added until the first real workflow is confirmed. The first grounded workflow is the Contact/Enquiry form, subject to implementing an API instead of the current mailto-only behavior.
