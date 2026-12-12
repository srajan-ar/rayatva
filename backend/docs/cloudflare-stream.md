# Cloudflare Stream Integration

Status: **implemented and unit-tested with mocked Cloudflare responses. Not yet verified against a real Cloudflare account.** API details follow the Cloudflare Stream documentation as read on 2026-12-11.

Code: `src/services/video/`. `cloudflare-stream.provider.ts` is the only file that knows Cloudflare's HTTP API.

## Account setup

1. **Account id.** Copy it from the Cloudflare dashboard into `CLOUDFLARE_ACCOUNT_ID`.
2. **API token.** Create an *Account API token* with **Stream Write** permission on this account only. Set it as `CLOUDFLARE_STREAM_API_TOKEN`. It is used for direct uploads, video details, update, delete, signing keys and the webhook subscription.
3. **Customer code.** Take it from any video URL `https://customer-<CODE>.cloudflarestream.com/...` (or from a video's `customerCode` field). Set `CLOUDFLARE_STREAM_CUSTOMER_CODE=<CODE>`.
4. **Signing key** (for signed playback URLs):

   ```text
   POST https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/stream/keys
   Authorization: Bearer <API_TOKEN>
   ```

   Set `result.id` as `CLOUDFLARE_STREAM_SIGNING_KEY_ID` and `result.pem` (base64, as returned) as `CLOUDFLARE_STREAM_SIGNING_KEY`. Cloudflare shows the key only once, so store it in the secret manager straight away. To revoke a key, call `DELETE .../stream/keys/<KEY_ID>`. This invalidates every token signed with that key.
5. **Webhook.** Only one subscription is allowed per account:

   ```text
   PUT https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/stream/webhook
   Authorization: Bearer <API_TOKEN>
   Content-Type: application/json

   {"notificationUrl": "https://<api-host>/api/v1/webhooks/cloudflare-stream"}
   ```

   Set `result.secret` as `CLOUDFLARE_STREAM_WEBHOOK_SECRET`. The URL must be public HTTPS. Localhost does not work, so use a tunnel for local testing.
6. **Allowed origins.** Set `CLOUDFLARE_STREAM_ALLOWED_ORIGINS` to the site hostnames without a scheme, e.g. `rayatva.com,www.rayatva.com`. `*.example.com` is supported. These are applied to every uploaded video.

## Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `CLOUDFLARE_STREAM_ENABLED` | `false` | Master switch. When `false`, video endpoints return `503`. |
| `CLOUDFLARE_ACCOUNT_ID` | — | Required when enabled in production. |
| `CLOUDFLARE_STREAM_API_TOKEN` | — | Secret. Stream Write. |
| `CLOUDFLARE_STREAM_CUSTOMER_CODE` | — | Alphanumeric code only. |
| `CLOUDFLARE_STREAM_SIGNING_KEY_ID` | — | |
| `CLOUDFLARE_STREAM_SIGNING_KEY` | — | Secret. Base64 PEM (raw PEM also accepted). |
| `CLOUDFLARE_STREAM_WEBHOOK_SECRET` | — | Secret. |
| `CLOUDFLARE_STREAM_ALLOWED_ORIGINS` | empty | Required in production. |
| `CLOUDFLARE_STREAM_MAX_DURATION_SECONDS` | `10800` | Per upload, 1–36000. |
| `CLOUDFLARE_STREAM_UPLOAD_EXPIRY_SECONDS` | `1800` | Upload URL lifetime, 120–21600. |
| `CLOUDFLARE_STREAM_PLAYBACK_TOKEN_TTL_SECONDS` | `7200` | Signed URL lifetime, 60–86400 (Cloudflare's maximum is 24 h). |
| `CLOUDFLARE_STREAM_WEBHOOK_TOLERANCE_SECONDS` | `300` | Maximum webhook timestamp age. |
| `CLOUDFLARE_STREAM_TIMEOUT_MS` | `10000` | Per Cloudflare API request. |

None of these may ever be exposed through `NEXT_PUBLIC_*` variables or logged.

## Direct upload workflow

1. The admin picks a lesson and calls `POST /api/v1/admin/lessons/:lessonId/video-upload` with `{ method, uploadLengthBytes, contentType, fileName? }`.
2. The backend checks the `ADMIN` role, that the lesson exists and has `type = VIDEO`, the size (basic uploads are limited to 200 MB, larger files must use tus, maximum 30 GB) and the content type allow-list.
3. The backend asks Cloudflare for a one-time upload URL with `requireSignedURLs: true`, `allowedOrigins`, `maxDurationSeconds`, `expiry` and `meta.lessonId`:
   - **BASIC**: `POST /stream/direct_upload`. The browser then sends one `multipart/form-data` POST with field `file` to `uploadUrl`.
   - **TUS** (recommended, resumable): `POST /stream?direct_user=true` with `Tus-Resumable: 1.0.0`, `Upload-Length` and `Upload-Metadata` (`maxDurationSeconds`, `expiry`, `requiresignedurls`, `name`). The upload URL comes from the `Location` header and the video uid from `stream-media-id`. The browser resumes it with a tus client (e.g. `tus-js-client` with `uploadUrl` set). Chunks must be at least 5 MiB, at most 200 MiB, and a multiple of 256 KiB; 50 MiB is recommended.
4. The backend stores a `VideoAsset` (`PENDING_UPLOAD`) holding the uid only. If that write fails, the Cloudflare video is deleted.
5. The response returns the upload URL once, with `Cache-Control: no-store`. The URL is never stored.

The content-type check is advisory. Cloudflare rejects non-video files itself (`ERR_NON_VIDEO`).

`allowedorigins` is deliberately not sent in tus metadata, because its wire format is undocumented. Before any video is marked `READY`, the backend checks that it requires signed URLs and carries every configured origin. If not, it applies both through the documented edit API (`POST /stream/<uid>`). If that fails, the video is not marked `READY`.

**Still unverified against a real account:** tus metadata handling, `Upload-Creator` on tus creation, thumbnails with a signed token, and delete behaviour for unknown uids.

## Processing lifecycle

| Stored status | Meaning |
| --- | --- |
| `PENDING_UPLOAD` | Upload URL issued, nothing received yet. |
| `PROCESSING` | Cloudflare states `downloading`, `queued` or `inprogress`, or `ready` without `readyToStream`. |
| `READY` | Cloudflare `ready` and `readyToStream: true`, confirmed through the API. |
| `FAILED` | Cloudflare `error`. `errorCode` holds e.g. `ERR_NON_VIDEO` or `ERR_DURATION_EXCEED_CONSTRAINT`. |
| `DELETED` | Deleted at Cloudflare. Terminal. |

Transitions are idempotent. `READY` is never downgraded by late or repeated events, and `DELETED` never changes.

Admins can force a refresh with `GET /api/v1/admin/videos/:videoId?refresh=true`.

Cloudflare does not document webhook retries. Schedule `npm run videos:sync` (for example every 5 minutes). It re-checks `PENDING_UPLOAD` and `PROCESSING` assets that have not synced for 5 minutes. It applies their provider status and fails uploads that never started within 10 minutes after the upload URL expired (`UPLOAD_EXPIRED`).

## Webhook verification

`POST /api/v1/webhooks/cloudflare-stream` is mounted before the JSON body parser. It reads the raw body (limit 256 KB) and checks it as follows:

1. Parse `Webhook-Signature: time=<unix>,sig1=<hex>`.
2. Reject if `time` is more than `CLOUDFLARE_STREAM_WEBHOOK_TOLERANCE_SECONDS` away from now.
3. Compute `HMAC-SHA256(secret, "<time>.<raw body>")` as hex and compare it with `sig1` in constant time.
4. Validate the payload (`uid` must be 32 hex characters).
5. For `ready`, fetch the video from the API to confirm `readyToStream`. If `requireSignedURLs` is not set, enable it first. If that fails, the video is **not** marked `READY`.
6. Apply the status by uid. Unknown uids and repeats get `200` with no change. Transient provider failures get `503`.

Responses are `{ "success": true }` only. Logs record whether the video matched and its status, never the payload or the secret.

## Signed playback

The backend signs an RS256 JWT locally: header `{alg: RS256, kid}` and claims `{sub: <uid>, kid, nbf: now-30s, exp: now+TTL}`. It returns:

- `hlsUrl`: `https://customer-<CODE>.cloudflarestream.com/<TOKEN>/manifest/video.m3u8`
- `dashUrl`: `.../manifest/video.mpd`
- `iframeUrl`: `.../iframe`
- `thumbnailUrl`: `.../thumbnails/thumbnail.jpg` (assumed to accept the token; not verified)

Tokens are never stored. The frontend fetches a new one if a token expires during playback.

Signed URLs plus allowed origins limit who can start playback. They are **not DRM** and do not prevent screen recording or a student sharing a still-valid URL during its lifetime.

## Error handling

Provider failures map to sanitised codes: `AUTHENTICATION_FAILED`, `BAD_REQUEST`, `NOT_FOUND`, `RATE_LIMITED`, `TIMEOUT`, `NETWORK_ERROR`, `INVALID_RESPONSE`, `PROVIDER_ERROR` and `NOT_CONFIGURED`. Visitors see only:

- `503 Video service is not configured`
- `503 Video service is temporarily unavailable` (rate limit, timeout or network)
- `502 Video service request failed`

Raw provider messages are never returned.

## Real-account integration checklist

None of this has been done yet. Mark Cloudflare as verified only when steps 6–10 pass.

1. Create the API token (Stream Write, this account only), the signing key and the webhook subscription (see Account setup). Store the secrets in the backend environment only.
2. Set `CLOUDFLARE_STREAM_ENABLED=true` and the other variables. Set `CLOUDFLARE_STREAM_ALLOWED_ORIGINS` to include the exact host you will test from (`localhost:3000` locally; a port is required for localhost).
3. Expose the API over public HTTPS for webhooks (for example a tunnel) and subscribe that URL.
4. Apply migrations (needs approval). Sign in once, then set that user's `role` to `ADMIN` in the database.
5. Create a course, a module and a `VIDEO` lesson through the admin API.
6. **Basic upload:** request `method: "BASIC"` for a small MP4 (under 200 MB) and POST it as form field `file` to `uploadUrl`. Expect HTTP 200 from Cloudflare.
7. **tus upload:** request `method: "TUS"` for a file over 200 MB and upload it with `tus-js-client` (`uploadUrl` set, chunk size 50 MiB). Check that the video has `maxDurationSeconds` and `requireSignedURLs` set.
8. **Webhook:** confirm the API log shows "Processed Cloudflare Stream webhook" with `videoStatus: READY`. Then `GET /admin/videos/:id` shows `READY` and the lesson's active video is set. Also send a request with a bad signature and expect `401`.
9. **Protection:** in the Cloudflare dashboard (or `GET /stream/<uid>`), the video shows `requireSignedURLs: true` and the configured `allowedOrigins`. The unsigned URL `https://customer-<CODE>.cloudflarestream.com/<uid>/manifest/video.m3u8` must be refused.
10. **Playback:** publish the lesson, grant an enrolment to a student account, and open `/learn/<courseId>/<lessonId>`. The video plays, seeking works, progress saves, and resume works after a reload. Then confirm the signed URL is refused from a non-allowed origin, a student without enrolment gets `403`, and the URL stops working after `CLOUDFLARE_STREAM_PLAYBACK_TOKEN_TTL_SECONDS`.
11. **Failure path:** upload a non-video file and expect `FAILED` with `ERR_NON_VIDEO`. Delete a video through the admin API and confirm it is gone in Cloudflare.
12. Run `npm run videos:sync` and confirm `errors=0`.
