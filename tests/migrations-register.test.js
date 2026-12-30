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
