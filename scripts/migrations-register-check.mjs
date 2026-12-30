#!/usr/bin/env node
// Weekly drift check: does the migration register match the repository?
//
// Reads the register through public.migrations_register() (service_role only) and
// compares it with supabase/migrations/*.sql. Reports three kinds of drift and exits
// non-zero when any of them is new:
//   * a repository file with no register row          - it was never applied, or applied
//                                                       without a write-back
//   * a register row with no repository file          - unless the version is listed in
//                                                       supabase/migrations/accepted-historical.txt
//   * two repository files sharing one version        - only one of them can ever be recorded
//
// Exits 0 when the only mismatches are the accepted-historical versions.

import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.argv[2] || ".");
const MIGRATIONS = path.join(ROOT, "supabase", "migrations");
const ACCEPTED = path.join(MIGRATIONS, "accepted-historical.txt");

function readRepo() {
  const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort();
  const byVersion = new Map();
  for (const f of files) {
    const m = f.match(/^(\d{8,14})_/);
    if (!m) continue;
    if (!byVersion.has(m[1])) byVersion.set(m[1], []);
    byVersion.get(m[1]).push(f);
  }
  return { files, byVersion };
}

function readAccepted() {
  if (!existsSync(ACCEPTED)) return new Set();
  return new Set(
    readFileSync(ACCEPTED, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
  );
}

async function readRegister() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key) return null;
  const response = await fetch(url + "/rest/v1/rpc/migrations_register", {
    method: "POST",
    headers: { "content-type": "application/json", apikey: key, authorization: "Bearer " + key },
    body: "{}",
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error("register read failed: HTTP " + response.status + " " + text.slice(0, 300));
  }
  const rows = await response.json();
  return new Map(rows.map((row) => [row.version, row.name]));
}

function report(title, items) {
  if (!items.length) return 0;
  console.log("\n" + title + " (" + items.length + "):");
  for (const item of items) console.log("  " + item);
  return items.length;
}

async function main() {
  const { byVersion } = readRepo();
  const accepted = readAccepted();
  const register = await readRegister();

  if (!register) {
    console.log("register: no SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY, repository checks only");
    const duplicates = [...byVersion.entries()].filter(([, files]) => files.length > 1);
    const bad = report(
      "duplicate versions in the repository",
      duplicates.map(([version, files]) => version + ": " + files.join(", "))
    );
    process.exit(bad ? 1 : 0);
  }

  const repoVersions = new Set(byVersion.keys());
  const duplicates = [...byVersion.entries()]
    .filter(([, files]) => files.length > 1)
    .map(([version, files]) => version + ": " + files.join(", "));
  const missingRows = [...repoVersions].filter((v) => !register.has(v)).sort();
  const orphanRows = [...register.keys()]
    .filter((v) => !repoVersions.has(v) && !accepted.has(v))
    .sort();

  const problems =
    report("repository files with no register row", missingRows) +
    report("register rows with no repository file", orphanRows) +
    report("duplicate versions in the repository", duplicates);

  const acceptedHits = [...register.keys()].filter((v) => !repoVersions.has(v) && accepted.has(v)).length;
  console.log(
    "\nregister: " + register.size + " rows, repository: " + repoVersions.size + " versions, " +
    acceptedHits + " accepted as historical"
  );

  if (problems) {
    console.log("\nDrift found. Record the missing versions with scripts/record-migration.mjs, or add a");
    console.log("deliberately-retired version to supabase/migrations/accepted-historical.txt with a reason.");
    process.exit(1);
  }
  console.log("register and repository agree");
}

main().catch((error) => {
  console.error(error && error.message ? error.message : String(error));
  process.exit(2);
});
