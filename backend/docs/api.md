# RAYATVA API

Base URL: `/api/v1`

Every response includes `requestId` where applicable. Clients may send `X-Request-ID`; otherwise the server generates one.

## Health

### `GET /api/v1/health`

Process liveness check. It does not depend on PostgreSQL.

```json
{
  "success": true,
  "message": "RAYATVA API is running",
  "data": {
    "service": "rayatva-backend",
    "status": "healthy",
    "timestamp": "2026-12-06T00:00:00.000Z",
    "uptimeSeconds": 10,
    "environment": "production"
  }
}
```

### `GET /api/v1/health/ready`

Database readiness check. It performs a real database query.

Success: HTTP `200`.

Not configured or unavailable: HTTP `503`.

## Enquiries

### `POST /api/v1/enquiries`

Submit a contact enquiry.

Request:

```json
{
  "service": "DIGITAL_MARKETING",
  "name": "Alex Morgan",
  "email": "alex@example.com",
  "phone": "",
  "message": "I would like to discuss a project.",
  "website": ""
}
```

`website` is an invisible honeypot field and must remain empty.

Supported services:

- `DIGITAL_MARKETING`
- `WEB_DEVELOPMENT`
- `SOCIAL_MEDIA`
- `INFLUENCER_MARKETING`
- `BRAND_MARKETING`
- `BUSINESS_WEBSITE`

Field limits:

- `name`: 1–100 characters
- `email`: valid email, maximum 254 characters
- `phone`: optional, maximum 32 characters
- `message`: 1–5000 characters
- `website`: optional empty string only

Success: HTTP `201` means the enquiry and notification outbox row were persisted atomically. It does not confirm email delivery.

```json
{
  "success": true,
  "message": "Enquiry submitted successfully",
  "data": {
    "id": "generated-id",
    "service": "DIGITAL_MARKETING",
    "status": "NEW",
    "createdAt": "2026-12-06T00:00:00.000Z"
  }
}
```

Validation failure: HTTP `400` with field issues.

Rate limited: HTTP `429`.

Database unavailable: HTTP `503`.

Duplicate constraint: HTTP `409` when a future idempotency constraint is configured.

## Errors

Error responses use:

```json
{
  "success": false,
  "message": "Safe public message",
  "requestId": "request-id"
}
```

Internal database details are not returned to clients.
