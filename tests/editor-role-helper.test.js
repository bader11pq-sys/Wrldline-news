"use strict";
// The editor-role helper private.trust_is_editor() is called from row-level-security
// policies. Postgres evaluates a policy expression with the privileges of the calling
// role, so authenticated must be able to EXECUTE the helper or every statement against
// those tables fails with "permission denied for function trust_is_editor" (42501).
// The helper was granted to authenticated on 2026-11-26, then the 2026-12-16 migration
// re-created the function and revoked it again, which took the dated-updates widget and
// the internal-notes queue away from the desk. This test pins the grant and fails if a
// later migration revokes it or adds a policy that calls the helper with no grant.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "supabase", "migrations");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const text = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const GRANT = /grant\s+execute\s+on\s+function\s+private\.trust_is_editor\(\)\s+to\s+([^;]+);/i;
const REVOKE = /revoke\s+[^;]*on\s+function\s+private\.trust_is_editor\(\)[^;]*from[^;]*\bauthenticated\b/i;

test("editor role helper: the newest grant gives EXECUTE to authenticated and service_role", () => {
  const granting = files.filter((f) => {
    const m = text(f).match(GRANT);
    return m && /\bauthenticated\b/.test(m[1]);
  });
  assert.ok(granting.length > 0, "no migration grants EXECUTE on private.trust_is_editor() to authenticated");
  const last = granting[granting.length - 1];
  const grantees = text(last).match(GRANT)[1];
  assert.match(grantees, /\bauthenticated\b/);
  assert.match(grantees, /\bservice_role\b/);
});

test("editor role helper: anon and public never receive EXECUTE on the policy helper", () => {
  for (const f of files) {
    const m = text(f).match(GRANT);
    if (!m) continue;
    assert.doesNotMatch(m[1], /\banon\b/, f + " grants the policy helper to anon");
    assert.doesNotMatch(m[1], /\bpublic\b/, f + " grants the policy helper to public");
  }
});

test("editor role helper: no migration after the newest grant revokes it from authenticated", () => {
  const granting = files.filter((f) => {
    const m = text(f).match(GRANT);
    return m && /\bauthenticated\b/.test(m[1]);
  });
  assert.ok(granting.length > 0, "no migration grants EXECUTE on private.trust_is_editor() to authenticated");
  const lastGrant = granting[granting.length - 1];
  for (const f of files) {
    if (f <= lastGrant) continue;
    assert.doesNotMatch(text(f), REVOKE, f + " revokes the policy helper from authenticated after the grant");
  }
});

test("editor role helper: the tables whose policies call it are named", () => {
  const policyUsers = files.filter((f) => {
    const sql = text(f);
    return /create\s+policy/i.test(sql) && /private\.trust_is_editor\(\)/i.test(sql);
  });
  assert.ok(policyUsers.length > 0, "expected at least one migration with a policy on the editor helper");
  const all = policyUsers.map(text).join("\n");
  assert.match(all, /article_updates/);
  assert.match(all, /article_review_notes/);
});
