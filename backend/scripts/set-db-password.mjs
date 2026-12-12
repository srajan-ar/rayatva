#!/usr/bin/env node
// Updates the local .env after a Supabase database password reset.
// Run it yourself in a terminal: `npm run db:set-password`.
// - Asks for the new password with hidden input (never echoed or logged).
// - Writes it, URL-encoded, into DATABASE_URL (Supabase session pooler).
// - Clears DIRECT_URL so Prisma CLI uses the same pooler URL (the direct host is IPv6-only).
// - Sets DATABASE_SSL_CA_FILE to the verified Supabase root CA.
// Prints only non-secret facts (host, port, project ref).
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { stdin, stdout } from "node:process";

const ENV_PATH = ".env";
const CA_FILE = "certs/supabase-prod-ca-2021.crt";

function promptHidden(question) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY) return reject(new Error("Run this in an interactive terminal."));
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (char) => {
      if (char === "\u0003") { stdin.setRawMode(false); stdout.write("\n"); process.exit(130); }
      if (char === "\r" || char === "\n") {
        stdin.setRawMode(false); stdin.pause(); stdin.off("data", onData); stdout.write("\n");
        return resolve(value);
      }
      if (char === "\u007f" || char === "\b") { value = value.slice(0, -1); return; }
      value += char;
    };
    stdin.on("data", onData);
  });
}

function unquote(value) {
  const trimmed = value.trim();
  return /^(["']).*\1$/.test(trimmed) ? trimmed.slice(1, -1) : trimmed;
}

/** Pure transform of .env content; exported for testing. Throws on unexpected input. */
export function updateEnvContent(content, password) {
  const lines = content.split(/\r?\n/);
  const index = lines.findIndex((line) => /^DATABASE_URL\s*=/.test(line));
  if (index < 0) throw new Error("DATABASE_URL not found in .env");
  const url = new URL(unquote(lines[index].replace(/^DATABASE_URL\s*=/, "")));
  if (!url.hostname.endsWith(".pooler.supabase.com") || url.port !== "5432") {
    throw new Error(
      "DATABASE_URL must be the Supabase session pooler (host *.pooler.supabase.com, port 5432). " +
        "Copy the 'Session pooler' string from Supabase > Connect into .env, then run this again."
    );
  }
  url.password = encodeURIComponent(password);
  for (const param of ["sslmode", "sslrootcert", "sslcert", "sslaccept"]) url.searchParams.delete(param);
  lines[index] = `DATABASE_URL="${url.toString()}"`;

  const setLine = (key, value) => {
    const at = lines.findIndex((line) => new RegExp(`^${key}\\s*=`).test(line));
    if (at >= 0) lines[at] = `${key}=${value}`;
    else lines.splice(index + 1, 0, `${key}=${value}`);
  };
  setLine("DIRECT_URL", "");
  setLine("DATABASE_SSL_CA_FILE", CA_FILE);
  return { content: lines.join("\n"), host: url.hostname, port: url.port, ref: url.username.split(".")[1] ?? "(unknown)" };
}

async function main() {
  const content = readFileSync(ENV_PATH, "utf8");
  const ref = new URL(unquote((content.match(/^DATABASE_URL\s*=(.*)$/m) ?? ["", ""])[1])).username.split(".")[1];
  const password = await promptHidden(`New database password for project ${ref ?? "(unknown)"}: `);
  const confirm = await promptHidden("Repeat the password: ");
  if (!password || password !== confirm) {
    console.error("Passwords were empty or did not match. .env was not changed.");
    process.exit(1);
  }
  const result = updateEnvContent(content, password);
  writeFileSync(`${ENV_PATH}.tmp`, result.content, { mode: 0o600 });
  renameSync(`${ENV_PATH}.tmp`, ENV_PATH);
  console.log(
    `Updated .env: DATABASE_URL -> ${result.host}:${result.port} (project ${result.ref}), DIRECT_URL cleared, DATABASE_SSL_CA_FILE=${CA_FILE}.`
  );
  console.log("Next: npm run db:check");
}

// Run only when executed directly, not when imported by tests.
if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/set-db-password.mjs")) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
