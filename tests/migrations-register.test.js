"use strict";
// Migration filenames are the register key: the CLI takes the leading digits as the
// version it records in supabase_migrations.schema_migrations. Two files sharing one
// version means only one of them is ever recorded, and a replay silently skips the
// other - which is how the Nov 26 editor-role grant came to be applied, then skipped,
// then overwritten by the Dec 16 revoke. This test keeps every migration addressable.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "supabase", "migrations");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const prefix = (f) => (f.match(/^(\d+)_/) || [])[1] || "";

test("migrations: every file starts with a numeric version and a name", () => {
  for (const f of files) {
    assert.match(f, /^\d{8,14}_[a-z0-9_]+\.sql$/, f + " is not named <version>_<name>.sql");
  }
});

test("migrations: no two files share one version", () => {
  const seen = new Map();
  for (const f of files) {
    const p = prefix(f);
    if (seen.has(p)) {
      assert.fail("version " + p + " is used by both " + seen.get(p) + " and " + f);
    }
    seen.set(p, f);
  }
});

test("migrations: the files that share the 2026-11-14 ingestion window are distinct", () => {
  const day = files.filter((f) => f.startsWith("20261114"));
  assert.ok(day.length >= 3, "expected the 2026-11-14 migration batch");
  const versions = day.map(prefix);
  assert.equal(new Set(versions).size, versions.length, "2026-11-14 migrations collide on a version");
});


test("migrations: the accepted-historical list is well formed", () => {
  const file = path.join(dir, "accepted-historical.txt");
  assert.ok(fs.existsSync(file), "supabase/migrations/accepted-historical.txt is missing");
  const entries = fs
    .readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
  assert.ok(entries.length > 0, "the accepted-historical list should name the pre-repository versions");
  for (const entry of entries) {
    assert.match(entry, /^\d{8,14}$/, entry + " is not a version");
  }
  assert.equal(new Set(entries).size, entries.length, "the accepted-historical list repeats a version");
  assert.deepEqual(entries, [...entries].sort(), "the accepted-historical list is not sorted");
  const inRepo = new Set(files.map(prefix));
  for (const entry of entries) {
    assert.ok(!inRepo.has(entry), entry + " is accepted as historical but exists in the repository");
  }
});
"use strict";
// Migration filenames are the register key: the CLI takes the leading digits as the
// version it records in supabase_migrations.schema_migrations. Two files sharing one
// version means only one of them is ever recorded, and a replay silently skips the
// other - which is how the Nov 26 editor-role grant came to be applied, then skipped,
// then overwritten by the Dec 16 revoke. This test keeps every migration addressable.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "supabase", "migrations");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const prefix = (f) => (f.match(/^(\d+)_/) || [])[1] || "";

test("migrations: every file starts with a numeric version and a name", () => {
  for (const f of files) {
    assert.match(f, /^\d{8,14}_[a-z0-9_]+\.sql$/, f + " is not named <version>_<name>.sql");
  }
});

test("migrations: no two files share one version", () => {
  const seen = new Map();
  for (const f of files) {
    const p = prefix(f);
    if (seen.has(p)) {
      assert.fail("version " + p + " is used by both " + seen.get(p) + " and " + f);
    }
    seen.set(p, f);
  }
});

test("migrations: the files that share the 2026-11-14 ingestion window are distinct", () => {
  const day = files.filter((f) => f.startsWith("20261114"));
  assert.ok(day.length >= 3, "expected the 2026-11-14 migration batch");
  const versions = day.map(prefix);
  assert.equal(new Set(versions).size, versions.length, "2026-11-14 migrations collide on a version");
});
