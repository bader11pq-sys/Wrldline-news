"use strict";
/* Private owner-only reveal.
 *
 * The reveal copy and the list of addressees are data, not code. These tests
 * hold the two properties that make that safe: the database is the only gate,
 * and nothing personal ships in the bundle. They also pin the one behavioural
 * rule the surprise depends on: loading a page must never mark the reveal as
 * seen, because the addressee has to find it still waiting.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");
const migration = read("supabase/migrations/20261223000000_private_reveal.sql");
const client = read("reveal.js");
const home = read("index.html");

test("both reveal tables are protected by row level security", () => {
  assert.match(migration, /create table if not exists public\.reveals/i);
  assert.match(migration, /create table if not exists public\.user_reveals/i);
  assert.match(migration, /alter table public\.reveals enable row level security/i);
  assert.match(migration, /alter table public\.user_reveals enable row level security/i);
});

test("no visitor can create a reveal row for themselves or anyone else", () => {
  assert.doesNotMatch(migration, /for insert to authenticated/i);
  assert.doesNotMatch(migration, /for insert to anon/i);
  assert.doesNotMatch(migration, /grant insert/i);
});

test("anonymous readers get no access to either table", () => {
  assert.match(migration, /revoke all on table public\.reveals from anon/i);
  assert.match(migration, /revoke all on table public\.user_reveals from anon/i);
  assert.doesNotMatch(migration, /grant [^;]* to anon/i);
});

test("a person can read only their own row and may write only seen_at", () => {
  assert.match(migration, /using \(auth\.uid\(\) = user_id\)/i);
  assert.match(migration, /grant update \(seen_at\) on table public\.user_reveals to authenticated/i);
  assert.doesNotMatch(migration, /grant update on table public\.user_reveals/i);
});

test("the copy is readable only by someone already addressed by that key", () => {
  assert.match(migration, /create policy "Reveal copy for its own addressee" on public\.reveals/i);
  assert.match(migration, /ur\.user_id = auth\.uid\(\) and ur\.reveal_key = reveals\.reveal_key/i);
});

test("no personal copy or identifier is bundled in the client", () => {
  assert.doesNotMatch(client, /[\u0600-\u06FF]{20,}/, "reveal.js must not carry a sentence of copy");
  assert.doesNotMatch(client, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i, "no hard-coded user id");
  assert.doesNotMatch(client, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, "no hard-coded address");
});

test("loading the page never acknowledges the reveal", () => {
  const initBody = client.slice(client.indexOf("async function init("), client.indexOf("window.WRLDLINE_REVEAL ="));
  assert.doesNotMatch(initBody, /acknowledge\s*\(/, "init must not acknowledge on load");
  const openBody = client.slice(client.indexOf("function open()"), client.indexOf("seal.addEventListener"));
  assert.match(openBody, /acknowledge\(\)/, "opening the seal is the acknowledgement");
});

test("the reveal reads the addressee's own unrevealed row from the same backend", () => {
  assert.match(client, /user_reveals\?select=reveal_key&seen_at=is\.null&limit=1/);
  assert.match(client, /reveals\?select=copy&reveal_key=eq\./);
  assert.match(client, /if \(!session\) return null;/);
});

test("the homepage includes the reveal script exactly once", () => {
  const hits = home.match(/reveal\.js\?v=[^"]+/g) || [];
  assert.equal(hits.length, 1);
});

test("client grants are explicit: read-only columns plus seen_at, after a full revoke", () => {
  assert.match(migration, /revoke all on table public\.reveals from authenticated/i);
  assert.match(migration, /revoke all on table public\.user_reveals from authenticated/i);
  assert.match(migration, /grant select \(reveal_key, copy, active\) on table public\.reveals to authenticated/i);
  assert.match(migration, /grant select \(user_id, reveal_key, seen_at\) on table public\.user_reveals to authenticated/i);
  assert.doesNotMatch(migration, /grant (all|select, insert|insert|delete|truncate)[^;]*to authenticated/i);
});

test("no second auth client is created on the page", () => {
  assert.doesNotMatch(client, /createClient/, "the page already has one client; a second would share its storage key");
  assert.doesNotMatch(client, /window\.supabase/, "the reveal must not touch the SDK the site loads for itself");
});

test("the provider reads the session the site already persisted", () => {
  assert.match(client, /sb-vmaxbnogmmfyrcucapnq-auth-token/);
  assert.match(client, /localStorage\.getItem\(SESSION_KEY\)/);
  assert.doesNotMatch(client, /localStorage\.setItem/, "the reveal must never write a session");
  assert.doesNotMatch(client, /console\.(log|info|warn|error)\([^)]*token/i, "a token must never be logged");
});

test("an expired or rejected token is retried once, then the reveal stays hidden", () => {
  assert.match(client, /expiresAt \* 1000 <= Date\.now\(\)/);
  assert.match(client, /response\.status === 401/);
  assert.match(client, /await wait\(RETRY_MS\)/);
  const providerBody = client.slice(client.indexOf("async function databaseProvider"), client.indexOf("function node("));
  assert.equal((providerBody.match(/await wait\(RETRY_MS\)/g) || []).length, 2, "one retry for an expired token, one for a 401");
  assert.match(providerBody, /if \(!response\.ok\) return null;/, "any failure leaves nothing rendered");
});

test("acknowledgement is a single conditional write to seen_at", () => {
  assert.match(client, /method: "PATCH"/);
  assert.match(client, /seen_at=is\.null/);
  assert.match(client, /Prefer: "return=minimal"/);
  assert.match(client, /JSON\.stringify\(\{ seen_at: new Date\(\)\.toISOString\(\) \}\)/);
});

test("the token only ever goes to the site's own backend", () => {
  assert.doesNotMatch(client, /https?:\/\/(?!)/, "no absolute URL may be introduced");
  assert.match(client, /SUPABASE_URL \+ "\/rest\/v1\/"/);
});
