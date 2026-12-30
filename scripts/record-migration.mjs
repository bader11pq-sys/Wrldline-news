#!/usr/bin/env node
// Record a hand-applied migration in supabase_migrations.schema_migrations.
//
// Production schema changes are applied by hand in the SQL dashboard, because the
// staging-migrations workflow is deliberately staging-only. Run this straight after
// applying one, so the register keeps up with the repository:
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/record-migration.mjs 20261230120000 editor_role_helper_regrant \
//       --file supabase/migrations/20261230120000_editor_role_helper_regrant.sql
//
// Without credentials it prints the statement to paste into the SQL editor instead, so
// the write-back still works from a machine with no service key.

import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

const VERSION = /^\d{8,14}$/;
const quote = (value) => "'" + String(value).replace(/'/g, "''") + "'";

function usage(code) {
  console.error("usage: record-migration.mjs <version> <name> [--file <path>] [--note <text>] [--sql]");
  process.exit(code);
}

const argv = process.argv.slice(2);
if (argv.length < 2) usage(2);
const version = argv[0];
const name = argv[1];
if (!VERSION.test(version)) {
  console.error("version must be 8 to 14 digits, got: " + version);
  process.exit(2);
}
if (!name.trim()) {
  console.error("name is required");
  process.exit(2);
}

let file = "";
let note = "";
let printOnly = false;
for (let i = 2; i < argv.length; i += 1) {
  if (argv[i] === "--file") file = argv[++i] || "";
  else if (argv[i] === "--note") note = argv[++i] || "";
  else if (argv[i] === "--sql") printOnly = true;
  else usage(2);
}

let statements = null;
if (file) {
  const full = path.resolve(file);
  if (!existsSync(full)) {
    console.error("no such file: " + file);
    process.exit(2);
  }
  statements = [readFileSync(full, "utf8")];
}

const noteText = note || "recorded by scripts/record-migration.mjs";

function dollarQuote(text) {
  let tag = "$mig$";
  let n = 0;
  while (text.includes(tag)) {
    n += 1;
    tag = "$mig" + n + "$";
  }
  return tag + text + tag;
}

function statementSql() {
  const body = statements ? "array[" + dollarQuote(statements[0]) + "]" : "null";
  return (
    "select public.record_applied_migration(\n" +
    "  " + quote(version) + ",\n" +
    "  " + quote(name) + ",\n" +
    "  " + body + ",\n" +
    "  " + quote(noteText) + "\n" +
    ");"
  );
}

async function record() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (printOnly || !url || !key) {
    console.log(statementSql());
    if (!printOnly) {
      console.error("\nNo SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY set: paste the statement above into the SQL editor.");
    }
    return;
  }
  const response = await fetch(url + "/rest/v1/rpc/record_applied_migration", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: key,
      authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      p_version: version,
      p_name: name,
      p_statements: statements,
      p_note: noteText,
    }),
  });
  if (!response.ok) {
    const text = await response.text();
    console.error("record failed: HTTP " + response.status + " " + text.slice(0, 400));
    process.exit(1);
  }
  console.log("recorded " + version + " " + name);
}

record().catch((error) => {
  console.error("record failed: " + (error && error.message ? error.message : String(error)));
  process.exit(1);
});
