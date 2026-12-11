# Course & Learning API

Base URL: `/api/v1`. Responses use `{ "success": true, "data": ... }`. Errors use `{ "success": false, "message", "data"?, "requestId" }`. Validation errors return `400` with `data.issues[]` of `{ field, message }`.

Authentication: `Authorization: Bearer <Supabase access token>`. Ids are cuids. Request bodies are strict: unknown fields are rejected.

| Status | Meaning |
| --- | --- |
| `401` | Missing or invalid token |
| `403` | Wrong role, or no active enrolment |
| `404` | Missing or unpublished |
| `409` | State conflict (video not ready, duplicate slug) |
| `502` | Video provider failure |
| `503` | Database, auth or video service unavailable or not configured |

## Public

### `GET /courses`

Published courses only. Cached for 60 s.

```json
[{ "id": "…", "slug": "video-editing", "title": "Video Editing", "shortDescription": null,
   "thumbnailUrl": null, "publishedAt": "…", "price": null, "lessonCount": 0, "totalDurationSeconds": 0 }]
```

`price` is `{ "amount": <minor units>, "currency": "INR" }` or `null` (pricing pending).

### `GET /courses/:slug`

A published course with its modules and **published** lessons (`id`, `title`, `position`, `type`, `durationSeconds`). No video identifiers are returned.

## Student (authenticated)

### `GET /me/courses`

The caller's active, unexpired enrolments in published courses, with `lessonCount` and `completedLessonCount`.

### `GET /me/courses/:courseId`

Course outline with the caller's progress per lesson (`videoReady` and `progress: { positionSeconds, completed, completedAt, lastWatchedAt } | null`). Requires an active enrolment. Admins see draft lessons too.

### `GET /me/lessons/:lessonId/playback`

Returns short-lived signed URLs (`Cache-Control: no-store, private`):

```json
{ "lessonId": "…", "hlsUrl": "…", "dashUrl": "…", "iframeUrl": "…", "thumbnailUrl": "…", "expiresAt": "…" }
```

Returns `403` without an active enrolment and `409` when there is no video or it is still processing.

### `PATCH /me/lessons/:lessonId/progress`

```json
{ "positionSeconds": 123, "completed": false }
```

`positionSeconds` is between 0 and 36000 and is floored to whole seconds. It returns `400` if it is beyond the duration plus 5 s. Video completion needs at least 90% of a known duration. Same access rules as playback.

## Admin (role `ADMIN`)

| Method & path | Body | Notes |
| --- | --- | --- |
| `POST /admin/courses` | `slug`, `title`, `shortDescription?`, `description?`, `thumbnailUrl?` (https), `priceAmount?` + `currency?` | Created as `DRAFT`. Price fields are set together or not at all. |
| `GET /admin/courses/:courseId` | — | Full tree, including drafts and the latest video statuses. |
| `PATCH /admin/courses/:courseId` | Any course field, plus `status` | `publishedAt` is set on first publish. |
| `POST /admin/courses/:courseId/modules` | `title`, `description?`, `position?` | Appended when `position` is omitted. |
| `POST /admin/modules/:moduleId/lessons` | `title`, `description?`, `position?`, `type?` (`VIDEO`/`RESOURCE`) | Created as `DRAFT`. |
| `PATCH /admin/lessons/:lessonId` | `title?`, `description?`, `position?`, `status?` | A `VIDEO` lesson can be published only once its video is `READY` (`409` otherwise). |
| `POST /admin/lessons/:lessonId/video-upload` | `method` (`TUS` default, or `BASIC`), `uploadLengthBytes`, `contentType`, `fileName?` | Returns `{ videoAssetId, method, uploadUrl, expiresAt, maxDurationSeconds }`. See `cloudflare-stream.md`. |
| `GET /admin/videos/:videoId[?refresh=true]` | — | `refresh` syncs the status from Cloudflare. |
| `DELETE /admin/videos/:videoId` | — | Deletes at Cloudflare, then marks the asset `DELETED`. Returns `204`. Safe to retry. |
| `POST /admin/courses/:courseId/enrollments` | `email`, `expiresAt?` | Grants `ACTIVE` access (`ADMIN_GRANT`) to a user who has signed in at least once. |
| `POST /admin/enrollments/:enrollmentId/cancel` | — | Sets `CANCELLED`. |

## Webhooks

`POST /webhooks/cloudflare-stream` is for Cloudflare only and requires a signature. See `cloudflare-stream.md`.
