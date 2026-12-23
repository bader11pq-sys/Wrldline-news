"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("war room map uses restricted public RPCs and local boundary data without direct article access", () => {
  const html = read("map.html");
  const room = read("war-room.js");
  assert.match(room, /\/rest\/v1\/rpc\/public_war_room_feed/);
  assert.match(room, /\/rest\/v1\/rpc\/public_breaking_candidates/);
  assert.match(room, /p_limit: 300/);
  assert.doesNotMatch(html + room, /\/rest\/v1\/articles\?|WRLDLINE_AUTH|getAccessToken/);
  assert.match(room, /vendor\/natural-earth-countries/);
  assert.match(html, /verification-grade\.js\?v=[\w-]+[^>]*>[\s\S]*war-room\.js\?v=[\w-]+/);
  assert.match(html, /wl-modern\.js\?v=[\w-]+/);
  assert.doesNotMatch(html, /map-model\.js|src="map\.js/);
  assert.match(room, /setInterval\(load, 60000\)/);
});

test("war room public RPC requests use only the publishable key and never caller credentials", () => {
  const room = read("war-room.js");
  assert.match(room, /headers: \{ apikey: ANON, "Content-Type": "application\/json" \}/);
  assert.doesNotMatch(room, /Authorization|Bearer|access_token|service_role|sb_secret_/);
  assert.match(room, /fetch\(SUPABASE_URL \+ "\/rest\/v1\/rpc\/public_war_room_feed"/);
  assert.match(room, /fetch\(SUPABASE_URL \+ "\/rest\/v1\/rpc\/public_breaking_candidates"/);
});

test("source directory uses database-side aggregation and safe external links", () => {
  const script = read("intelligence-sources.js");
  const html = read("sources.html");
  assert.match(script, /const CITATIONS_RPC = "\/rest\/v1\/rpc\/public_source_citations"/);
  assert.match(script, /for \(const path of \[CITATIONS_RPC, LEGACY_RPC\]\)/);
  assert.match(script, /p_hours: 72, p_limit: 300/);
  assert.doesNotMatch(script, /\/rest\/v1\/articles\?/);
  assert.match(script, /credentials: "omit"/);
  assert.match(script, /safeUrl/);
  const versionedSource = "/"+html.match(/src="(intelligence-sources\.js\?v=[\w-]+)"/)?.[1];
  assert.equal(versionedSource, "/intelligence-sources.js?v=20261222-citations1");
  assert.match(script, /public_source_citations/);
  assert.match(html, /id="sourceRetry" hidden/);
});

test("public monitor RPC migrations expose only narrow projections and never grant article table SELECT", () => {
  const migration = read("supabase/migrations/20261121130000_public_world_monitor_and_source_directory.sql");
  const mapFn = migration.slice(migration.indexOf("CREATE OR REPLACE FUNCTION public.public_world_monitor_feed"), migration.indexOf("REVOKE ALL ON FUNCTION public.public_world_monitor_feed"));
  const sourceFn = migration.slice(migration.indexOf("CREATE OR REPLACE FUNCTION public.public_source_directory"), migration.indexOf("REVOKE ALL ON FUNCTION public.public_source_directory"));
  assert.match(mapFn, /SECURITY DEFINER\s+SET search_path TO 'pg_catalog'/i);
  assert.match(mapFn, /a\.editorial_status = 'published'/);
  assert.match(mapFn, /a\.ai_classification_status = 'classified'/);
  assert.match(mapFn, /a\.ai_confidence >= 0\.68/);
  assert.match(mapFn, /a\.published_at >= now\(\)/);
  assert.match(mapFn, /telegram/);
  assert.doesNotMatch(mapFn, /ai_confidence numeric|ai_classification_status text|received_at|trust_review_note|human_translation_note/);
  assert.match(sourceFn, /GROUP BY s\.source_name/);
  assert.match(sourceFn, /count\(\*\)/);
  assert.match(sourceFn, /max\(s\.published_at\)/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.public_world_monitor_feed\(integer, integer\)[\s\S]*?FROM PUBLIC, anon, authenticated/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.public_world_monitor_feed\(integer, integer\)[\s\S]*?TO anon, authenticated/i);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.public_source_directory\(integer, integer\)[\s\S]*?FROM PUBLIC, anon, authenticated/i);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.public_source_directory\(integer, integer\)[\s\S]*?TO anon, authenticated/i);
  assert.doesNotMatch(migration, /GRANT\s+SELECT\s+ON\s+(?:public\.)?articles\s+TO\s+anon/i);
});
