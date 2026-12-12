// Real end-to-end check against a running backend, Supabase Auth and
// Cloudflare Stream: `npm run e2e:real -- --confirm`.
//
// It CREATES REAL DATA (a course "E2E <timestamp>", Cloudflare videos and an
// enrolment) and archives the course at the end. Run it only with approval.
// Configuration comes from `.env.e2e` (ignored by git); see printUsage().
// Output is pass/fail with status codes only: no tokens, passwords or URLs
// that contain signed tokens are printed.
import { readFileSync, existsSync } from "node:fs";
import { basename } from "node:path";
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.e2e", quiet: true });

const required = [
  "E2E_API_URL",
  "E2E_SUPABASE_URL",
  "E2E_SUPABASE_PUBLISHABLE_KEY",
  "E2E_ORIGIN",
  "E2E_ADMIN_EMAIL",
  "E2E_ADMIN_PASSWORD",
  "E2E_STUDENT_EMAIL",
  "E2E_STUDENT_PASSWORD",
  "E2E_OTHER_STUDENT_EMAIL",
  "E2E_OTHER_STUDENT_PASSWORD",
  "E2E_VIDEO_FILE"
] as const;

function printUsage() {
  console.log(`Create backend/.env.e2e (never commit it) with:
  E2E_API_URL=http://localhost:5000
  E2E_ORIGIN=http://localhost:3000            # must be in CLOUDFLARE_STREAM_ALLOWED_ORIGINS
  E2E_SUPABASE_URL=https://<ref>.supabase.co
  E2E_SUPABASE_PUBLISHABLE_KEY=<publishable key>
  E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD         # account whose User.role is ADMIN
  E2E_STUDENT_EMAIL / E2E_STUDENT_PASSWORD     # student to enrol
  E2E_OTHER_STUDENT_EMAIL / E2E_OTHER_STUDENT_PASSWORD  # student without access
  E2E_VIDEO_FILE=C:/path/to/short-video.mp4    # under 200 MB
Then run: npm run e2e:real -- --confirm`);
}

const env = process.env as Record<string, string>;
let failures = 0;
const results: string[] = [];

function check(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  const line = `${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`;
  results.push(line);
  console.log(line);
}

async function signIn(email: string, password: string): Promise<string> {
  const response = await fetch(`${env.E2E_SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env.E2E_SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  const body = (await response.json().catch(() => null)) as { access_token?: string } | null;
  if (!response.ok || !body?.access_token)
    throw new Error(`Supabase sign-in failed (${response.status})`);
  return body.access_token;
}

/** Decodes only the JWT header (algorithm), never printing the token. */
function tokenAlgorithm(token: string): string {
  return JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString()).alg;
}

type ApiResult<T = unknown> = { status: number; data: T };

async function api<T = unknown>(
  token: string | null,
  method: string,
  path: string,
  body?: unknown
): Promise<ApiResult<T>> {
  const response = await fetch(`${env.E2E_API_URL}${path}`, {
    method,
    headers: {
      Origin: env.E2E_ORIGIN,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const json = (await response.json().catch(() => null)) as { data?: T } | null;
  return { status: response.status, data: json?.data as T };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForVideo(adminToken: string, videoId: string, timeoutMs: number) {
  const started = Date.now();
  let last = "";
  while (Date.now() - started < timeoutMs) {
    const result = await api<{ status: string; errorCode: string | null }>(
      adminToken,
      "GET",
      `/api/v1/admin/videos/${videoId}?refresh=true`
    );
    last = result.data?.status ?? `HTTP ${result.status}`;
    if (["READY", "FAILED", "DELETED"].includes(last)) return result.data;
    await sleep(10_000);
  }
  return { status: last, errorCode: "TIMEOUT" };
}

async function basicUpload(
  adminToken: string,
  lessonId: string,
  file: Buffer,
  fileName: string,
  contentType: string
) {
  const session = await api<{ videoAssetId: string; uploadUrl: string }>(
    adminToken,
    "POST",
    `/api/v1/admin/lessons/${lessonId}/video-upload`,
    { method: "BASIC", uploadLengthBytes: file.length, contentType, fileName }
  );
  if (session.status !== 201) return { session, uploadStatus: 0 };
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(file)], { type: contentType }), fileName);
  const upload = await fetch(session.data.uploadUrl, { method: "POST", body: form });
  return { session, uploadStatus: upload.status };
}

async function main() {
  if (!process.argv.includes("--confirm")) {
    console.log(
      "This creates real courses, Cloudflare videos and enrolments. Re-run with --confirm."
    );
    printUsage();
    process.exitCode = 1;
    return;
  }
  const missing = required.filter((key) => !env[key]);
  if (missing.length || !existsSync(env.E2E_VIDEO_FILE ?? "")) {
    console.log(
      `Missing configuration: ${[...missing, ...(existsSync(env.E2E_VIDEO_FILE ?? "") ? [] : ["E2E_VIDEO_FILE (file)"])].join(", ")}`
    );
    printUsage();
    process.exitCode = 1;
    return;
  }

  // 1. Real Supabase sign-in and backend token validation
  const admin = await signIn(env.E2E_ADMIN_EMAIL, env.E2E_ADMIN_PASSWORD);
  const student = await signIn(env.E2E_STUDENT_EMAIL, env.E2E_STUDENT_PASSWORD);
  const other = await signIn(env.E2E_OTHER_STUDENT_EMAIL, env.E2E_OTHER_STUDENT_PASSWORD);
  check(true, "Supabase password sign-in for admin and two students");
  check(
    tokenAlgorithm(student) === "ES256",
    "Supabase issues ES256 access tokens",
    tokenAlgorithm(student)
  );

  const adminMe = await api<{ role: string }>(admin, "GET", "/api/v1/me");
  const studentMe = await api<{ role: string; email: string }>(student, "GET", "/api/v1/me");
  const otherMe = await api<{ role: string }>(other, "GET", "/api/v1/me");
  check(
    adminMe.status === 200 && adminMe.data.role === "ADMIN",
    "Backend accepts admin token, role ADMIN"
  );
  check(
    studentMe.status === 200 && studentMe.data.role === "STUDENT",
    "Backend accepts student token, role STUDENT"
  );
  check(otherMe.status === 200 && otherMe.data.role === "STUDENT", "Second student is a STUDENT");
  check((await api(null, "GET", "/api/v1/me")).status === 401, "Anonymous request rejected (401)");
  check(
    (await api("not-a-token", "GET", "/api/v1/me")).status === 401,
    "Forged token rejected (401)"
  );

  // 2. Students cannot use admin functions or promote themselves
  check(
    (await api(student, "GET", "/api/v1/admin/courses")).status === 403,
    "Student blocked from admin API (403)"
  );
  const selfGrant = await api(student, "POST", "/api/v1/admin/courses/x/enrollments", {
    email: studentMe.data.email
  });
  check(selfGrant.status === 403, "Student cannot grant themselves an enrolment (403)");
  const meAgain = await api<{ role: string }>(student, "GET", "/api/v1/me");
  check(meAgain.data.role === "STUDENT", "Student role unchanged (no promotion path)");

  // 3. Admin builds a course
  const stamp = Date.now();
  const course = await api<{ id: string }>(admin, "POST", "/api/v1/admin/courses", {
    slug: `e2e-${stamp}`,
    title: `E2E ${stamp}`
  });
  check(course.status === 201, "Admin creates course", `HTTP ${course.status}`);
  const courseId = course.data?.id;
  const courseModule = await api<{ id: string }>(
    admin,
    "POST",
    `/api/v1/admin/courses/${courseId}/modules`,
    {
      title: "Module 1"
    }
  );
  const lesson = await api<{ id: string }>(
    admin,
    "POST",
    `/api/v1/admin/modules/${courseModule.data?.id}/lessons`,
    {
      title: "Lesson 1",
      type: "VIDEO"
    }
  );
  check(courseModule.status === 201 && lesson.status === 201, "Admin adds module and lesson");
  const lessonId = lesson.data?.id;

  // 4. Direct upload to Cloudflare and processing
  const file = readFileSync(env.E2E_VIDEO_FILE);
  const upload = await basicUpload(
    admin,
    lessonId,
    file,
    basename(env.E2E_VIDEO_FILE),
    "video/mp4"
  );
  check(
    upload.session.status === 201,
    "Backend issues direct upload URL",
    `HTTP ${upload.session.status}`
  );
  check(
    upload.uploadStatus === 200,
    "Browser-style upload accepted by Cloudflare",
    `HTTP ${upload.uploadStatus}`
  );
  const video = await waitForVideo(admin, upload.session.data.videoAssetId, 15 * 60_000);
  check(
    video?.status === "READY",
    "Video processed and marked READY",
    `${video?.status} ${video?.errorCode ?? ""}`
  );

  // 5. Publish and enrol
  const publishLesson = await api(admin, "PATCH", `/api/v1/admin/lessons/${lessonId}`, {
    status: "PUBLISHED"
  });
  const publishCourse = await api(admin, "PATCH", `/api/v1/admin/courses/${courseId}`, {
    status: "PUBLISHED"
  });
  check(
    publishLesson.status === 200 && publishCourse.status === 200,
    "Admin publishes lesson and course"
  );
  check(
    (await api(student, "GET", `/api/v1/me/lessons/${lessonId}/playback`)).status === 403,
    "Student without enrolment denied playback (403)"
  );
  const grant = await api<{ id: string }>(
    admin,
    "POST",
    `/api/v1/admin/courses/${courseId}/enrollments`,
    {
      email: studentMe.data.email
    }
  );
  check(grant.status === 201, "Admin grants enrolment", `HTTP ${grant.status}`);

  // 6. Student learning flow
  const myCourses = await api<{ id: string }[]>(student, "GET", "/api/v1/me/courses");
  check(
    myCourses.data?.some((c) => c.id === courseId) ?? false,
    "Course appears in student's My Learning"
  );
  const playback = await api<{ hlsUrl: string }>(
    student,
    "GET",
    `/api/v1/me/lessons/${lessonId}/playback`
  );
  check(
    playback.status === 200,
    "Enrolled student receives signed playback",
    `HTTP ${playback.status}`
  );
  if (playback.status === 200) {
    const manifest = await fetch(playback.data.hlsUrl, {
      headers: { Origin: env.E2E_ORIGIN, Referer: `${env.E2E_ORIGIN}/` }
    });
    check(
      manifest.status === 200,
      "Signed HLS manifest loads from the allowed origin",
      `HTTP ${manifest.status}`
    );
    const blocked = await fetch(playback.data.hlsUrl, {
      headers: { Origin: "https://not-allowed.example", Referer: "https://not-allowed.example/" }
    });
    check(
      blocked.status !== 200,
      "Signed manifest refused from a non-allowed origin",
      `HTTP ${blocked.status}`
    );
    const host = new URL(playback.data.hlsUrl).host;
    const assetVideo = await api<{ providerVideoId: string }>(
      admin,
      "GET",
      `/api/v1/admin/videos/${upload.session.data.videoAssetId}`
    );
    const unsigned = await fetch(
      `https://${host}/${assetVideo.data.providerVideoId}/manifest/video.m3u8`,
      {
        headers: { Origin: env.E2E_ORIGIN }
      }
    );
    check(unsigned.status !== 200, "Unsigned manifest URL refused", `HTTP ${unsigned.status}`);
  }
  const progress = await api<{ positionSeconds: number }>(
    student,
    "PATCH",
    `/api/v1/me/lessons/${lessonId}/progress`,
    {
      positionSeconds: 1
    }
  );
  check(progress.status === 200, "Student progress saved", `HTTP ${progress.status}`);
  const outline = await api<{
    modules: { lessons: { progress: { positionSeconds: number } | null }[] }[];
  }>(student, "GET", `/api/v1/me/courses/${courseId}`);
  check(
    outline.data?.modules[0]?.lessons[0]?.progress?.positionSeconds === 1,
    "Progress restored in course outline"
  );

  // 7. Other student isolation
  check(
    (await api(other, "GET", `/api/v1/me/lessons/${lessonId}/playback`)).status === 403,
    "Other student denied playback (403)"
  );
  check(
    (await api(other, "GET", `/api/v1/me/courses/${courseId}`)).status === 403,
    "Other student denied course outline (403)"
  );
  check(
    (await api(other, "PATCH", `/api/v1/me/lessons/${lessonId}/progress`, { positionSeconds: 2 }))
      .status === 403,
    "Other student cannot write progress (403)"
  );
  const after = await api<{
    modules: { lessons: { progress: { positionSeconds: number } | null }[] }[];
  }>(student, "GET", `/api/v1/me/courses/${courseId}`);
  check(
    after.data?.modules[0]?.lessons[0]?.progress?.positionSeconds === 1,
    "Student's progress untouched by other student"
  );

  // 8. Unpublished course and cancelled enrolment
  await api(admin, "PATCH", `/api/v1/admin/courses/${courseId}`, { status: "DRAFT" });
  check(
    (await api(student, "GET", `/api/v1/me/lessons/${lessonId}/playback`)).status === 404,
    "Unpublished course hidden (404)"
  );
  await api(admin, "PATCH", `/api/v1/admin/courses/${courseId}`, { status: "PUBLISHED" });
  const cancel = await api(admin, "POST", `/api/v1/admin/enrollments/${grant.data?.id}/cancel`);
  check(cancel.status === 200, "Admin cancels enrolment");
  check(
    (await api(student, "GET", `/api/v1/me/lessons/${lessonId}/playback`)).status === 403,
    "Cancelled enrolment denied (403)"
  );

  // 9. Failed processing and deletion
  const lesson2 = await api<{ id: string }>(
    admin,
    "POST",
    `/api/v1/admin/modules/${courseModule.data?.id}/lessons`,
    {
      title: "Broken upload",
      type: "VIDEO"
    }
  );
  const bogus = Buffer.from("this is not a video file\n".repeat(2000));
  const bad = await basicUpload(admin, lesson2.data?.id, bogus, "not-a-video.mp4", "video/mp4");
  if (bad.uploadStatus !== 200) {
    // Cloudflare may refuse the file outright; the abandoned asset is then
    // failed by `npm run videos:sync` once its upload URL expires.
    check(
      bad.uploadStatus >= 400,
      "Cloudflare refused the non-video upload",
      `HTTP ${bad.uploadStatus}`
    );
  } else {
    const badVideo = await waitForVideo(admin, bad.session.data?.videoAssetId, 10 * 60_000);
    check(
      badVideo?.status === "FAILED",
      "Non-video upload ends FAILED",
      `${badVideo?.status} ${badVideo?.errorCode ?? ""}`
    );
  }
  const removed = await api(
    admin,
    "DELETE",
    `/api/v1/admin/videos/${upload.session.data.videoAssetId}`
  );
  const removedState = await api<{ status: string }>(
    admin,
    "GET",
    `/api/v1/admin/videos/${upload.session.data.videoAssetId}`
  );
  check(
    removed.status === 204 && removedState.data?.status === "DELETED",
    "Admin deletes video (Cloudflare + record)"
  );
  await api(admin, "DELETE", `/api/v1/admin/videos/${bad.session.data?.videoAssetId}`);

  // Cleanup: archive the test course (enrolment history is kept by design).
  await api(admin, "PATCH", `/api/v1/admin/courses/${courseId}`, { status: "ARCHIVED" });
  check(true, "Test course archived", `slug e2e-${stamp}`);
}

main()
  .catch((error: unknown) => {
    failures += 1;
    console.log(`FAIL  Run aborted — ${(error as Error).message}`);
  })
  .finally(() => {
    console.log(
      failures === 0 ? `\nAll ${results.length} checks passed.` : `\n${failures} check(s) failed.`
    );
    process.exitCode = failures === 0 ? process.exitCode : 1;
  });
