import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261217094500_canonical_story_surfaces.sql");

test("grade gate: preliminary/single stay out, crossed-or-above enters", () => {
  assert.match(sql, /story_surface_gate/);
  assert.match(sql, /in \('multi','confirmed','official_confirmed'\)/);
  assert.match(sql, /public_war_room_feed[\s\S]*story_surface_gate\(a\.verification\)/);
  assert.match(sql, /public_live_event_updates[\s\S]*story_surface_gate\(a\.verification\)/);
});
test("event file reads the canonical article, not a stored copy", () => {
  assert.match(sql, /join public\.articles a on a\.id = u\.article_id/);
  assert.match(sql, /a\.title, t\.title/);
  assert.match(sql, /a\.correction_note/);
  assert.match(sql, /sync_article_live_event_link/);
  assert.match(sql, /headline_ar = null/);
  const live = read("live-event.js");
  assert.match(live, /rpc\/public_live_event_updates/);
  assert.doesNotMatch(live, /\/ten_live_event_updates/);
  assert.match(live, /correction_note/);
});
test("correction written once surfaces everywhere", () => {
  assert.match(read("editorial-desk/edit.py"), /fields\["correction_note"\] = a\.correction/);
  for (const f of ["war-room.js","shorts.js","ten-country-map.js","live-event.js"]) {
    assert.match(read(f), /correction_note/, f);
  }
  assert.match(sql, /ten_editorial_feed[\s\S]*correction_note/);
});
test("publish carries canonical link fields", () => {
  const pub = read("editorial-desk/publish.py");
  for (const f of ["live_event_slug","dossier_slug","live_event_what_changed_ar"]) assert.match(pub, new RegExp(f));
  assert.match(read("editorial-desk/EDITORIAL_DESK.md"), /مصدر واحد للحقيقة/);
});
