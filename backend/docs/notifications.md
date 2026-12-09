# RAYATVA Enquiry Notifications

## Architecture

Enquiry persistence and notification scheduling are coupled atomically:

1. The enquiry is inserted in PostgreSQL.
2. A `NotificationOutbox` row is inserted in the same transaction.
3. The public API reports enquiry submission, never email delivery.
4. A scheduled external worker processes due outbox rows.
5. Provider success marks the row `SENT` only after the provider returns a message ID.
6. Provider or timeout failure leaves the row retryable or marks it `FAILED` after `maxAttempts`.

This does not use an in-memory queue. An in-memory queue was intentionally excluded because process restarts can lose pending notifications.

## Provider abstraction

Provider code is isolated behind `EmailProvider`:

- `email.types.ts` — provider-neutral interface and result types
- `resend.email.provider.ts` — Resend HTTP implementation
- `email.service.ts` — provider selection
- `notification.service.ts` — durable retry processing
- `scripts/process-notifications.ts` — one-shot worker entry point

## Retry behavior

The worker:

- Requeues stale `SENDING` rows after 15 minutes.
- Claims one pending row with an atomic status update.
- Increments the attempt count before delivery.
- Uses exponential backoff for retries: 1, 2, 4, 8, and 16 minutes, capped at 60 minutes.
- Marks terminal failure after the configured maximum attempts.
- Stores only a sanitized provider error code, not provider response bodies or credentials.

## Resend configuration

Set these environment variables:

- `EMAIL_NOTIFICATIONS_ENABLED=true`
- `EMAIL_PROVIDER=resend`
- `RESEND_API_KEY=<provider-key>`
- `EMAIL_FROM=<verified-sender>`
- `EMAIL_TO=<comma-separated-recipients>`
- `EMAIL_TIMEOUT_MS=10000`

Never commit provider keys or full environment files.

## Processing

Run the worker explicitly through a scheduler:

```text
npm run notifications:process
```

A cron job or external queue worker should invoke this command periodically. It is safe to run more than one worker: outbox rows are claimed through status updates.

## Current database blocker

The notification schema and worker are implemented, but the Enquiry and NotificationOutbox migrations have not been applied because Supabase connectivity remains unresolved. Reliability cannot be considered complete until:

1. Supabase migration connectivity is verified.
2. Both application migrations are applied.
3. The worker is run against a real test database.
4. A provider test or sandbox delivery confirms accepted provider message IDs.

## Worker lifecycle

Local execution:

```text
npm run notifications:process
```

Production should invoke this one-shot processor periodically through a cron, scheduler, or external worker runner. Multiple workers may run concurrently because rows are claimed with an atomic `PENDING` to `SENDING` update.

Monitor overdue `PENDING` rows, stale `SENDING` rows, `FAILED` rows, `lastErrorCode`, attempt counts, and provider latency. Do not log enquiry messages or provider credentials.

## Delivery guarantees

The system provides durable at-least-attempt delivery, not exactly-once delivery. A provider may accept a message and a worker may crash before persisting the provider message ID, allowing stale recovery or a retry to send another copy.

Permanent provider failures move to `FAILED` immediately. Retryable failures use bounded exponential backoff and stop after `maxAttempts`.
