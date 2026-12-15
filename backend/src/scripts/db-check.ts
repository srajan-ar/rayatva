// Read-only database check: `npm run db:check`.
// Confirms the target project, verified TLS and table permissions without
// printing credentials. It never writes to the database.
import { X509Certificate } from "node:crypto";
import { env } from "../config/env.js";
import { disconnectPrisma, getPrismaClient } from "../database/prisma.js";
import { loadDatabaseCa } from "../database/ssl.js";

const LEARNING_TABLES = [
  "User",
  "Course",
  "CourseModule",
  "Lesson",
  "VideoAsset",
  "Enrollment",
  "LessonProgress"
];
const ENQUIRY_TABLES = ["Enquiry", "NotificationOutbox"];

let failures = 0;
function check(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
}
function warn(label: string, detail = "") {
  console.log(`WARN  ${label}${detail ? ` — ${detail}` : ""}`);
}
function info(label: string, value: string) {
  console.log(`INFO  ${label}: ${value}`);
}

async function main() {
  if (!env.DATABASE_URL) {
    check(false, "DATABASE_URL is set");
    return;
  }
  const url = new URL(env.DATABASE_URL);
  info("Host", `${url.hostname}:${url.port || "5432"}`);
  info("Project ref", url.username.split(".")[1] ?? "(not in username)");
  check(
    url.hostname.endsWith(".pooler.supabase.com") && (url.port || "5432") === "5432",
    "Runtime URL is the Supabase session pooler"
  );
  check(
    !env.DIRECT_URL ||
      env.DIRECT_URL === env.DATABASE_URL ||
      new URL(env.DIRECT_URL).hostname === url.hostname,
    "Migration URL uses the pooler",
    env.DIRECT_URL ? "DIRECT_URL set" : "DIRECT_URL empty: falls back to DATABASE_URL"
  );

  const ca = loadDatabaseCa({ caPem: env.DATABASE_SSL_CA, caFile: env.DATABASE_SSL_CA_FILE });
  check(ca !== null, "Database CA configured");
  if (ca) info("CA SHA-256", new X509Certificate(ca).fingerprint256);

  const prisma = getPrismaClient();
  if (!prisma) return;

  type Row = Record<string, string | boolean | null>;
  const query = (sql: string) => prisma.$queryRawUnsafe<Row[]>(sql);

  const [who] = await query(
    `select current_user::text as role, current_database()::text as db, split_part(version(), ' ', 2) as version`
  );
  check(
    true,
    "Connected with verified TLS",
    `role=${who.role} db=${who.db} postgres=${who.version}`
  );

  const [attrs] = await query(
    `select rolsuper as super, rolbypassrls as bypassrls from pg_roles where rolname = current_user`
  );
  info("App role attributes", `superuser=${attrs?.super} bypassrls=${attrs?.bypassrls}`);

  const [schemaPriv] = await query(
    `select has_schema_privilege(current_user, 'public', 'CREATE') as can_create,
            has_schema_privilege(current_user, 'public', 'USAGE') as can_use`
  );
  check(
    schemaPriv?.can_create === true && schemaPriv?.can_use === true,
    "App role can create and use tables in schema public"
  );

  const roles = await query(
    `select rolname::text as name from pg_roles where rolname in ('anon','authenticated')`
  );
  info("Supabase API roles present", roles.map((r) => r.name).join(", ") || "none");

  const tables = (
    await query(
      `select tablename::text as name from pg_tables where schemaname = 'public' order by 1`
    )
  ).map((r) => String(r.name));
  info("Public tables", tables.join(", ") || "(none)");

  if (tables.includes("_prisma_migrations")) {
    const applied = await query(
      `select migration_name::text as name, (finished_at is not null) as done from "_prisma_migrations" order by started_at`
    );
    info(
      "Applied migrations",
      applied.map((m) => `${m.name}${m.done ? "" : " (INCOMPLETE)"}`).join(", ") || "(none)"
    );
  }

  const defaults = await query(
    `select coalesce(string_agg(distinct a.grantee::regrole::text, ', '), '') as grantees
       from pg_default_acl d, aclexplode(d.defaclacl) a
      where d.defaclnamespace = 'public'::regnamespace and d.defaclobjtype = 'r' and a.grantee <> 0`
  );
  info("Default grants on new public tables", String(defaults[0]?.grantees || "(none)"));

  if (roles.length > 0) {
    // Would a table created later by this role be granted to the Data API roles automatically?
    const [future] = await query(`
      select exists (
        select 1 from pg_default_acl d, aclexplode(d.defaclacl) a
         where d.defaclrole = (select oid from pg_roles where rolname = current_user)
           and d.defaclnamespace in (0, 'public'::regnamespace)
           and d.defaclobjtype = 'r'
           and a.grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated'))
      ) as exposed`);
    const label = `Future tables created by ${who.role} are not auto-granted to anon/authenticated`;
    if (future?.exposed && !tables.includes("Enquiry")) {
      warn(label, "currently they are; migration 1 removes these default grants");
    } else {
      check(future?.exposed === false, label);
    }
  }

  for (const table of [...ENQUIRY_TABLES, ...LEARNING_TABLES, "_prisma_migrations"].filter((t) =>
    tables.includes(t)
  )) {
    const [row] = await query(`
      select c.relrowsecurity as rls,
             has_table_privilege(current_user, c.oid, 'SELECT,INSERT,UPDATE,DELETE') as app_rw,
             ${roles.some((r) => r.name === "anon") ? `(has_table_privilege('anon', c.oid, 'SELECT') or has_table_privilege('anon', c.oid, 'INSERT'))` : "false"} as anon_access,
             ${roles.some((r) => r.name === "authenticated") ? `(has_table_privilege('authenticated', c.oid, 'SELECT') or has_table_privilege('authenticated', c.oid, 'INSERT') or has_table_privilege('authenticated', c.oid, 'UPDATE'))` : "false"} as auth_access,
             (select count(*)::int from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)::text as policies
        from pg_class c where c.oid = '"public"."${table}"'::regclass`);
    check(
      row.rls === true &&
        row.app_rw === true &&
        row.anon_access === false &&
        row.auth_access === false,
      `Table ${table}`,
      `rls=${row.rls} app_rw=${row.app_rw} anon=${row.anon_access} authenticated=${row.auth_access} policies=${row.policies}`
    );
  }
}

main()
  .catch((error: unknown) => {
    failures += 1;
    const code = (error as { code?: string }).code;
    console.log(`FAIL  Database check — ${code ?? (error as Error).name}`);
  })
  .finally(async () => {
    await disconnectPrisma();
    console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
  });
