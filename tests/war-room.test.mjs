import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../map.html", import.meta.url), "utf8");
const js = readFileSync(new URL("../war-room.js", import.meta.url), "utf8");
const migration = readFileSync(
  new URL("../supabase/migrations/20261217013000_public_war_room_feed.sql", import.meta.url), "utf8");

test("war room page is the live map surface", () => {
  assert.match(html, /غرفة الحرب الحية/);
  assert.match(html, /war-room\.js/);
  assert.match(html, /data-layer="rights"/);
  assert.match(html, /data-window="hour"/);
  assert.match(html, /id="wrDay"/);
  assert.match(html, /news-map\.html/);
});

test("war room feed is editorial-only with real coordinates", () => {
  assert.match(migration, /public_war_room_feed/);
  assert.match(migration, /غرفة تحرير وردلاين نيوز/);
  assert.match(migration, /ai_latitude is not null/);
  assert.match(js, /public_war_room_feed/);
  assert.match(js, /setInterval\(load, 60000\)/);
});

test("war room opens on the Arab region, world on demand, no Antarctica", () => {
  assert.match(html, /id="wrWorld"/);
  assert.match(html, /id="wrRegion"/);
  assert.match(js, /REGION_BOUNDS/);
  assert.match(js, /fitBounds\(REGION_BOUNDS/);
  assert.match(js, /maxBounds/);
  // clustering only for near-identical coordinates, no screen-grid cells
  assert.match(js, /const near =/);
  assert.doesNotMatch(js, /latLngToContainerPoint/);
});

test("war room counters show … before the first feed, never a false 0", () => {
  assert.doesNotMatch(html, /data-count="[a-z]+">0</);
  assert.match(html, /data-count="politics">…</);
  assert.match(js, /!state\.loaded \? "…"/);
  assert.match(js, /state\.loaded = true/);
});
