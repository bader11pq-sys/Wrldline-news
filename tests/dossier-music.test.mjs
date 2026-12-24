import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const pages = readdirSync(new URL("../rights-detainees/", import.meta.url)).filter((name) => name.endsWith(".html"));
const script = read("rights-detainees/dossier-music.js");

test("every detainee file carries the soundtrack control", () => {
  assert.ok(pages.length >= 15, `expected the whole dossier, found ${pages.length} pages`);
  for (const page of pages) {
    assert.match(read("rights-detainees/" + page), /dossier-music\.js\?v=/, `${page} is missing the control`);
  }
});

test("the control starts silent and never autoplays", () => {
  assert.doesNotMatch(script, /autoplay/i);
  assert.doesNotMatch(script, /\bplay\(\)[\s\S]{0,40}?DOMContentLoaded/, "no playback on load");
  // One paint("off") at the end of the module is what a reader sees first.
  assert.match(script, /paint\("off"\);\s*\}\)\(\);\s*$/);
  assert.match(script, /aria-pressed/);
  assert.doesNotMatch(script, /localStorage|sessionStorage/, "the choice is not remembered between pages");
});

test("one track, and it is the score rendered for this dossier", () => {
  const sources = script.match(/new URL\("([^"]+\.mp3[^"]*)"/g) || [];
  assert.equal(sources.length, 1, "the dossier plays exactly one file");
  assert.match(sources[0], /\.\.\/assets\/shorts-news-dossier-memorial\.mp3\?v=/);
  const asset = statSync(new URL("../assets/shorts-news-dossier-memorial.mp3", import.meta.url));
  assert.ok(asset.size > 200_000, "the rendered score should be present, not a placeholder");
  const composer = read("scripts/compose-shorts-music.py");
  assert.match(composer, /"slug": "dossier-memorial"/);
  assert.match(composer, /"drums": 0\b/, "the dossier score carries no percussion");
  assert.match(composer, /if wanted and score\["slug"\] not in wanted/, "the composer can render one score on its own");
});

test("the service worker leaves the audio to the network stack", () => {
  assert.match(read("sw.js"), /url\.pathname\.startsWith\("\/assets\/dossier-"\)/);
});
