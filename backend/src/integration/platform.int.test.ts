// Local integration test: real backend code + real Postgres (PGlite) with the
// real migrations + real ES256 token verification against a local JWKS +
// real Stream URL signing and webhook signatures with throwaway keys.
// No Supabase or Cloudflare account is contacted. Cloudflare API calls
// (upload creation, video lookup, delete) are out of scope here.
import { createHmac, createPublicKey, randomUUID, verify } from "node:crypto";
import { createServer, type Server } from "node:http";
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import pg from "pg";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../app.js";
import { disconnectPrisma } from "../database/prisma.js";
import { confirmAndApplyProviderStatus } from "../services/video/video.service.js";
import { INTEGRATION_DB_URL, JWKS_PORT, SUPABASE_URL, WEBHOOK_SECRET } from "./constants.js";

let jwks: Server;
let signingKey: CryptoKey;
let sql: pg.Client;

const KID = "integration-key";
const users = {
  admin: { sub: randomUUID(), email: "admin@rayatva.test" },
  student: { sub: randomUUID(), email: "Student@Rayatva.test" },
  other: { sub: randomUUID(), email: "other@rayatva.test" }
};
type Who = keyof typeof users;

async function token(who: Who, claims: Record<string, unknown> = {}) {
  return new SignJWT({
    email: users[who].email,
    role: "authenticated",
    is_anonymous: false,
    ...claims
  })
    .setProtectedHeader({ alg: "ES256", kid: KID })
    .setSubject(users[who].sub)
    .setIssuer(`${SUPABASE_URL}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(signingKey);
}

async function as(who: Who) {
  return `Bearer ${await token(who)}`;
}

function webhook(body: object) {
  const raw = JSON.stringify(body);
  const time = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", WEBHOOK_SECRET).update(`${time}.${raw}`).digest("hex");
  return request(app)
    .post("/api/v1/webhooks/cloudflare-stream")
    .set("Content-Type", "application/json")
    .set("Webhook-Signature", `time=${time},sig1=${sig}`)
    .send(raw);
}

const uid = () => randomUUID().replace(/-/g, "");

beforeAll(async () => {
  // Safety: this suite writes data, so it must only ever run against the local PGlite server.
  if (
    process.env["DATABASE_URL"] !== INTEGRATION_DB_URL ||
    !INTEGRATION_DB_URL.includes("@127.0.0.1:")
  ) {
    throw new Error("Integration tests must run against the local integration database only.");
  }
  const keys = await generateKeyPair("ES256");
  signingKey = keys.privateKey;
  const jwk = { ...(await exportJWK(keys.publicKey)), kid: KID, alg: "ES256", use: "sig" };
  jwks = createServer((req, res) => {
    if (req.url === "/auth/v1/.well-known/jwks.json") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ keys: [jwk] }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => jwks.listen(JWKS_PORT, "127.0.0.1", resolve));
  sql = new pg.Client({ connectionString: INTEGRATION_DB_URL });
  await sql.connect();
});

afterAll(async () => {
  await sql?.end();
  await disconnectPrisma();
  await new Promise((resolve) => jwks?.close(resolve));
});

describe("learning platform on real Postgres", () => {
  const state: Record<string, string> = {};

  it("rejects anonymous and forged tokens", async () => {
    expect((await request(app).get("/api/v1/me")).status).toBe(401);
    expect((await request(app).get("/api/v1/me").set("Authorization", "Bearer x.y.z")).status).toBe(
      401
    );
    const anonymous = await token("student", { is_anonymous: true });
    expect(
      (await request(app).get("/api/v1/me").set("Authorization", `Bearer ${anonymous}`)).status
    ).toBe(401);
  });

  it("creates STUDENT users on first sign-in, ignoring role claims", async () => {
    for (const who of ["admin", "student", "other"] as const) {
      const response = await request(app)
        .get("/api/v1/me")
        .set("Authorization", await as(who));
      expect(response.status).toBe(200);
      expect(response.body.data.role).toBe("STUDENT");
    }
    const forged = await token("other", { app_role: "ADMIN", user_role: "ADMIN" });
    const me = await request(app).get("/api/v1/me").set("Authorization", `Bearer ${forged}`);
    expect(me.body.data.role).toBe("STUDENT");
    const { rows } = await sql.query(`select count(*)::int as n from "User"`);
    expect(rows[0].n).toBe(3);
  });

  it("gives admin rights only through the database", async () => {
    expect(
      (
        await request(app)
          .get("/api/v1/admin/courses")
          .set("Authorization", await as("admin"))
      ).status
    ).toBe(403);
    await sql.query(`update "User" set role = 'ADMIN' where "authUserId" = $1`, [users.admin.sub]);
    const me = await request(app)
      .get("/api/v1/me")
      .set("Authorization", await as("admin"));
    expect(me.body.data.role).toBe("ADMIN");
    expect(
      (
        await request(app)
          .get("/api/v1/admin/courses")
          .set("Authorization", await as("student"))
      ).status
    ).toBe(403);
  });

  it("lets an admin build a draft course with real constraints", async () => {
    const admin = await as("admin");
    const course = await request(app)
      .post("/api/v1/admin/courses")
      .set("Authorization", admin)
      .send({ slug: "video-editing-int", title: "Video Editing" });
    expect(course.status).toBe(201);
    expect(course.body.data.status).toBe("DRAFT");
    state.courseId = course.body.data.id;

    const duplicate = await request(app)
      .post("/api/v1/admin/courses")
      .set("Authorization", admin)
      .send({ slug: "video-editing-int", title: "Copy" });
    expect(duplicate.status).toBe(409);

    const mod = await request(app)
      .post(`/api/v1/admin/courses/${state.courseId}/modules`)
      .set("Authorization", admin)
      .send({ title: "CapCut" });
    expect(mod.status).toBe(201);
    state.moduleId = mod.body.data.id;

    const lesson = await request(app)
      .post(`/api/v1/admin/modules/${state.moduleId}/lessons`)
      .set("Authorization", admin)
      .send({ title: "First cut" });
    expect(lesson.status).toBe(201);
    expect(lesson.body.data.position).toBe(0);
    state.lessonId = lesson.body.data.id;

    const blocked = await request(app)
      .patch(`/api/v1/admin/lessons/${state.lessonId}`)
      .set("Authorization", admin)
      .send({ status: "PUBLISHED" });
    expect(blocked.status).toBe(409);
  });

  it("activates a processed video and lets the lesson and course be published", async () => {
    const videoUid = uid();
    state.videoUid = videoUid;
    await sql.query(
      `insert into "VideoAsset"(id, "lessonId", "providerVideoId", "uploadMethod", status, "updatedAt")
       values ($1, $2, $3, 'TUS', 'PROCESSING', now())`,
      ["asset-int-1", state.lessonId, videoUid]
    );
    const outcome = await confirmAndApplyProviderStatus({
      providerVideoId: videoUid,
      state: "ready",
      rawState: "ready",
      readyToStream: true,
      durationSeconds: 300,
      thumbnailUrl: null,
      requireSignedUrls: true,
      allowedOrigins: ["localhost:3000"],
      playbackProtected: true,
      errorCode: null
    });
    expect(outcome).toEqual({ matched: true, status: "READY", changed: true });
    const { rows } = await sql.query(
      `select "activeVideoAssetId", "durationSeconds" from "Lesson" where id = $1`,
      [state.lessonId]
    );
    expect(rows[0]).toEqual({ activeVideoAssetId: "asset-int-1", durationSeconds: 300 });

    const admin = await as("admin");
    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/lessons/${state.lessonId}`)
          .set("Authorization", admin)
          .send({ status: "PUBLISHED" })
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .patch(`/api/v1/admin/courses/${state.courseId}`)
          .set("Authorization", admin)
          .send({ status: "PUBLISHED" })
      ).status
    ).toBe(200);

    const catalogue = await request(app).get("/api/v1/courses");
    expect(catalogue.body.data).toEqual([
      expect.objectContaining({
        slug: "video-editing-int",
        price: null,
        lessonCount: 1,
        totalDurationSeconds: 300
      })
    ]);
    const detail = await request(app).get("/api/v1/courses/video-editing-int");
    expect(JSON.stringify(detail.body)).not.toContain(videoUid);
  });

  it("denies playback until an enrolment is granted, then signs a valid URL", async () => {
    const student = await as("student");
    expect(
      (
        await request(app)
          .get(`/api/v1/me/lessons/${state.lessonId}/playback`)
          .set("Authorization", student)
      ).status
    ).toBe(403);

    const grant = await request(app)
      .post(`/api/v1/admin/courses/${state.courseId}/enrollments`)
      .set("Authorization", await as("admin"))
      .send({ email: "student@rayatva.test" });
    expect(grant.status).toBe(201);
    state.enrollmentId = grant.body.data.id;

    const mine = await request(app).get("/api/v1/me/courses").set("Authorization", student);
    expect(mine.body.data).toEqual([
      expect.objectContaining({ id: state.courseId, lessonCount: 1, completedLessonCount: 0 })
    ]);

    const playback = await request(app)
      .get(`/api/v1/me/lessons/${state.lessonId}/playback`)
      .set("Authorization", student);
    expect(playback.status).toBe(200);
    expect(playback.headers["cache-control"]).toBe("no-store, private");
    const url = new URL(playback.body.data.hlsUrl);
    expect(url.host).toBe("customer-local.cloudflarestream.com");
    const tokenPart = url.pathname.split("/")[1];
    const [header, payload, signature] = tokenPart.split(".");
    expect(JSON.parse(Buffer.from(payload, "base64url").toString()).sub).toBe(state.videoUid);
    expect(
      verify(
        "RSA-SHA256",
        Buffer.from(`${header}.${payload}`),
        createPublicKey(process.env["STREAM_TEST_PUBLIC_KEY"] as string),
        Buffer.from(signature, "base64url")
      )
    ).toBe(true);
  });

  it("records progress for the student only and isolates other students", async () => {
    const student = await as("student");
    const other = await as("other");
    expect(
      (
        await request(app)
          .patch(`/api/v1/me/lessons/${state.lessonId}/progress`)
          .set("Authorization", student)
          .send({ positionSeconds: 120 })
      ).status
    ).toBe(200);
    // Duplicate report is an upsert, not a second row.
    await request(app)
      .patch(`/api/v1/me/lessons/${state.lessonId}/progress`)
      .set("Authorization", student)
      .send({ positionSeconds: 150 });
    const { rows } = await sql.query(
      `select count(*)::int as n, max("positionSeconds") as pos from "LessonProgress"`
    );
    expect(rows[0]).toEqual({ n: 1, pos: 150 });

    expect(
      (
        await request(app)
          .get(`/api/v1/me/lessons/${state.lessonId}/playback`)
          .set("Authorization", other)
      ).status
    ).toBe(403);
    expect(
      (await request(app).get(`/api/v1/me/courses/${state.courseId}`).set("Authorization", other))
        .status
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch(`/api/v1/me/lessons/${state.lessonId}/progress`)
          .set("Authorization", other)
          .send({ positionSeconds: 5 })
      ).status
    ).toBe(403);

    expect(
      (
        await request(app)
          .patch(`/api/v1/me/lessons/${state.lessonId}/progress`)
          .set("Authorization", student)
          .send({ positionSeconds: 400 })
      ).status
    ).toBe(400);
    const complete = await request(app)
      .patch(`/api/v1/me/lessons/${state.lessonId}/progress`)
      .set("Authorization", student)
      .send({ positionSeconds: 290, completed: true });
    expect(complete.body.data.completed).toBe(true);

    const outline = await request(app)
      .get(`/api/v1/me/courses/${state.courseId}`)
      .set("Authorization", student);
    expect(outline.body.data.modules[0].lessons[0].progress).toMatchObject({
      positionSeconds: 290,
      completed: true
    });
    const mine = await request(app).get("/api/v1/me/courses").set("Authorization", student);
    expect(mine.body.data[0].completedLessonCount).toBe(1);
  });

  it("enforces expired and cancelled enrolments and unpublished courses", async () => {
    const student = await as("student");
    const play = () =>
      request(app)
        .get(`/api/v1/me/lessons/${state.lessonId}/playback`)
        .set("Authorization", student);

    await sql.query(
      `update "Enrollment" set "expiresAt" = now() - interval '1 minute' where id = $1`,
      [state.enrollmentId]
    );
    expect((await play()).status).toBe(403);
    expect(
      (await request(app).get("/api/v1/me/courses").set("Authorization", student)).body.data
    ).toEqual([]);
    await sql.query(`update "Enrollment" set "expiresAt" = null where id = $1`, [
      state.enrollmentId
    ]);
    expect((await play()).status).toBe(200);

    const admin = await as("admin");
    await request(app)
      .patch(`/api/v1/admin/courses/${state.courseId}`)
      .set("Authorization", admin)
      .send({ status: "DRAFT" });
    expect((await play()).status).toBe(404);
    await request(app)
      .patch(`/api/v1/admin/courses/${state.courseId}`)
      .set("Authorization", admin)
      .send({ status: "PUBLISHED" });

    expect(
      (
        await request(app)
          .post(`/api/v1/admin/enrollments/${state.enrollmentId}/cancel`)
          .set("Authorization", admin)
      ).status
    ).toBe(200);
    expect((await play()).status).toBe(403);
  });

  it("applies signed failure webhooks idempotently and rejects unsigned ones", async () => {
    const failedUid = uid();
    await sql.query(
      `insert into "VideoAsset"(id, "lessonId", "providerVideoId", "uploadMethod", status, "updatedAt")
       values ('asset-int-2', $1, $2, 'BASIC', 'PENDING_UPLOAD', now())`,
      [state.lessonId, failedUid]
    );
    const body = {
      uid: failedUid,
      readyToStream: false,
      status: { state: "error", errorReasonCode: "ERR_NON_VIDEO" }
    };
    expect((await webhook(body)).status).toBe(200);
    expect((await webhook(body)).status).toBe(200);
    const { rows } = await sql.query(
      `select status, "errorCode" from "VideoAsset" where id = 'asset-int-2'`
    );
    expect(rows[0]).toEqual({ status: "FAILED", errorCode: "ERR_NON_VIDEO" });

    const unsigned = await request(app)
      .post("/api/v1/webhooks/cloudflare-stream")
      .set("Content-Type", "application/json")
      .send(JSON.stringify(body));
    expect(unsigned.status).toBe(401);
    // The active video is untouched by the failed replacement.
    const lesson = await sql.query(`select "activeVideoAssetId" from "Lesson" where id = $1`, [
      state.lessonId
    ]);
    expect(lesson.rows[0].activeVideoAssetId).toBe("asset-int-1");
  });

  it("keeps the enquiry and notification flow working under RLS", async () => {
    const response = await request(app).post("/api/v1/enquiries").send({
      service: "DIGITAL_MARKETING",
      name: "Integration Test",
      email: "enquiry@rayatva.test",
      message: "Checking the enquiry flow on the migrated schema."
    });
    expect(response.status).toBe(201);
    const { rows } = await sql.query(
      `select e.status, o.status as outbox from "Enquiry" e join "NotificationOutbox" o on o."enquiryId" = e.id`
    );
    expect(rows).toEqual([{ status: "NEW", outbox: "PENDING" }]);
  });

  it("denies Supabase API roles on every table while the app role keeps access", async () => {
    const { rows } = await sql.query(`
      select c.relname as table, c.relrowsecurity as rls,
             has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'INSERT') as anon,
             has_table_privilege('authenticated', c.oid, 'SELECT') or has_table_privilege('authenticated', c.oid, 'INSERT') as authenticated,
             has_table_privilege(current_user, c.oid, 'SELECT,INSERT,UPDATE,DELETE') as app
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' order by 1`);
    expect(rows.length).toBe(10);
    for (const row of rows) {
      expect(row, row.table).toMatchObject({
        rls: true,
        anon: false,
        authenticated: false,
        app: true
      });
    }
    await sql.query("set role authenticated");
    await expect(sql.query(`select * from "Enrollment"`)).rejects.toThrow(/permission denied/);
    await expect(
      sql.query(
        `insert into "Enrollment"(id,"userId","courseId",status,source,"updatedAt") values ('x','u','c','ACTIVE','ADMIN_GRANT',now())`
      )
    ).rejects.toThrow(/permission denied/);
    await sql.query("reset role");
  });

  it("does not expose tables or sequences created later by the migration role", async () => {
    // Supabase's default privileges (simulated in global setup) would grant these to the API roles.
    await sql.query(`create table "FutureProbe" (id serial primary key)`);
    try {
      const { rows } = await sql.query(`
        select has_table_privilege('anon', '"FutureProbe"', 'SELECT') as anon_table,
               has_table_privilege('authenticated', '"FutureProbe"', 'INSERT') as auth_table,
               has_sequence_privilege('anon', '"FutureProbe_id_seq"', 'USAGE') as anon_seq,
               has_sequence_privilege('authenticated', '"FutureProbe_id_seq"', 'USAGE') as auth_seq`);
      expect(rows[0]).toEqual({
        anon_table: false,
        auth_table: false,
        anon_seq: false,
        auth_seq: false
      });
    } finally {
      await sql.query(`drop table "FutureProbe"`);
    }
  });
});
