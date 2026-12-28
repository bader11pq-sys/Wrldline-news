const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

// English edition must never show the Arabic verification-note text.
const worker = read("cloudflare/workers/wrldline-public/worker.js");
assert.match(worker, /"verification_note_en"/, "worker fetches the English note");
assert.match(worker, /bilingual\(verificationNote, verificationNoteEn\)/, "worker renders the note as a bilingual pair");
assert.doesNotMatch(worker, /escapeHTML\(verificationNote\)/, "worker never renders the Arabic note unconditionally");

const publicNews = read("public-news.js");
assert.match(publicNews, /pn-verification-note/, "edition toggle covers the note block");
assert.match(publicNews, /box\.hidden = !preferred/, "note block hides when the edition has no note");

const trust = read("article-trust.js");
assert.match(trust, /lang === "en" \? record\.verification_note_en : record\.verification_note/,
  "trust panel picks the note by edition");

const script = read("script.js");
assert.match(script, /state\.lang==="en"\?\(a\.verification_note_en/,
  "story dialog picks the note by edition");

const migration = read("supabase/migrations/20261219200000_verification_note_en.sql");
assert.match(migration, /add column if not exists verification_note_en/);
assert.match(migration, /'verification_note_en',left\(a\.verification_note_en,4000\)/);
assert.match(migration, /verification_note_en text, ten_why_it_matters_ar/);

const admin = read("admin.html") + read("admin.js");
assert.match(admin, /verificationNoteEn/, "editor panel can fill the English note");

console.log("verification-note-en: ok");

// Panel wiring: load, save payload, and a cache-busting script tag so a
// stale cached admin.js can never leave the field unwired again.
const adminJs = read("admin.js");
assert.match(adminJs, /\$\("verificationNoteEn"\)\.value=a\.verification_note_en\|\|""/, "panel loads the English note");
assert.match(adminJs, /verification_note_en:\$\("verificationNoteEn"\)\.value\.trim\(\)\|\|null/, "panel saves the English note");
assert.match(adminJs, /verification_note,verification_note_en/, "panel selects the English note column");
assert.match(read("admin.html"), /admin\.js\?v=20261229-publishconfirm/, "admin.js cache-busted past the unwired build, the composer round-trip fixes and the publish-confirmation guard");
console.log("verification-note-en wiring: ok");

// Composer round-trip: a re-save must never write null into a NOT NULL column,
// never wipe fields it could not load, and never hide why a save failed.
const adminHtml = read("admin.html");
assert.match(adminHtml, /<option value="international">/, "geographic scope offers the stored value the database allows");
assert.match(adminHtml, /<option value="cross-border">/, "geographic scope offers the cross-border value");
assert.match(adminHtml, /<option value="unknown">/, "geographic scope offers the column default");
assert.doesNotMatch(adminHtml, /<option value="global">/, "geographic scope drops the value the check constraint rejects");
assert.match(adminJs, /geographic_scope:\$\("geoScope"\)\.value\|\|previous\?\.geographic_scope\|\|"unknown"/, "save never writes null into geographic_scope");
assert.match(adminJs, /geoSelect\.add\(new Option\(geoValue,geoValue\)\)/, "loader keeps a stored scope the menu lacks");
assert.match(adminJs, /if\(previous&&!activeExtrasLoaded\)/, "a save cannot silently drop fields the editor could not load");
assert.match(adminJs, /select\(listCore\+",summary,"\+editorExtra\)/, "opening a story loads its own extended columns instead of trusting the list probe");
assert.match(adminJs, /const saveReason=/, "save failures name the reason instead of [object Object]");
assert.match(adminJs, /utcInputToISO\(\$\("publishedAt"\)\.value\)/, "publish time is written back as UTC");
console.log("composer round-trip: ok");
