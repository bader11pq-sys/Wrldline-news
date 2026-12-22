// A breaking label lasts 15 minutes, then the story reads as an ordinary
// story (Badr, 2026-12-22). The homepage already drops older alerts; this
// pins the same window on the badge a reader sees on a story page or card.
// Run: node --test tests/breaking-label-window.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { dirname, join } = require("node:path");

const here = dirname(__filename);
const root = join(here, "..");
const scriptJs = readFileSync(join(root, "script.js"), "utf8");

// Pull the shipped helper out of script.js verbatim, with the constant it uses.
const constMatch = scriptJs.match(/const BREAKING_LABEL_MS = ([^;]+);/);
assert.ok(constMatch, "script.js defines BREAKING_LABEL_MS");
const constStart = scriptJs.indexOf("const BREAKING_LABEL_MS");
const constEnd = scriptJs.indexOf("\n", constStart) + 1;
const fnStart = scriptJs.indexOf("function breakingLabelLive(");
assert.ok(fnStart > 0, "script.js defines breakingLabelLive");
const fnEnd = scriptJs.indexOf("\n}\n", fnStart) + 3;
const breakingLabelLive = new Function(
  scriptJs.slice(constStart, constEnd) + scriptJs.slice(fnStart, fnEnd) + "\nreturn breakingLabelLive;"
)();

const now = Date.parse("2026-12-22T20:00:00Z");
const at = (minutes) => new Date(now - minutes * 60 * 1000).toISOString();

test("the window is fifteen minutes", () => {
  assert.equal(constMatch[1].trim(), "15*60*1000");
});

test("a story inside the fifteen minutes keeps its breaking label", () => {
  assert.equal(breakingLabelLive({ published_at: at(0) }, now), true);
  assert.equal(breakingLabelLive({ published_at: at(1) }, now), true);
  assert.equal(breakingLabelLive({ published_at: at(14) }, now), true);
  assert.equal(breakingLabelLive({ published_at: at(14.9) }, now), true);
});

test("a story past fifteen minutes reads as an ordinary story", () => {
  assert.equal(breakingLabelLive({ published_at: at(15) }, now), false);
  assert.equal(breakingLabelLive({ published_at: at(16) }, now), false);
  assert.equal(breakingLabelLive({ published_at: at(60 * 24) }, now), false);
});

test("a future-dated story never shows the label before its time", () => {
  assert.equal(breakingLabelLive({ published_at: at(-1) }, now), false);
  assert.equal(breakingLabelLive({ published_at: at(-30) }, now), false);
});

test("a missing or unreadable date never shows the label", () => {
  assert.equal(breakingLabelLive({}, now), false);
  assert.equal(breakingLabelLive({ published_at: "" }, now), false);
  assert.equal(breakingLabelLive({ published_at: "not-a-date" }, now), false);
  assert.equal(breakingLabelLive(null, now), false);
});

test("the badge is gated by that window and the homepage rule is untouched", () => {
  assert.match(scriptJs, /if\(a\.isBreaking&&breakingLabelLive\(a\)\)/, "the badge checks the window");
  // The homepage surfaces keep their own existing rule, unchanged by this patch.
  assert.match(scriptJs, /age>=0&&age<BREAKING_SECTION_MS/, "the homepage breaking section still uses its own 15-minute window");
  assert.match(scriptJs, /const BREAKING_TICKER_MS = 5\*60\*1000;/, "the ticker window is unchanged");
  assert.doesNotMatch(scriptJs, /setInterval\([^)]*is_breaking/, "no recurring client mutation of the flag");
});

test("an open story knows how long is left, and drops the label without a reload", () => {
  const remStart = scriptJs.indexOf("function breakingLabelRemainingMs(");
  assert.ok(remStart > 0, "script.js defines breakingLabelRemainingMs");
  const remEnd = scriptJs.indexOf("\n}\n", remStart) + 3;
  const breakingLabelRemainingMs = new Function(
    scriptJs.slice(constStart, constEnd) + scriptJs.slice(remStart, remEnd) + "\nreturn breakingLabelRemainingMs;"
  )();
  assert.equal(breakingLabelRemainingMs({ published_at: at(14) }, now), 60 * 1000);
  assert.equal(breakingLabelRemainingMs({ published_at: at(14.5) }, now), 30 * 1000);
  assert.equal(breakingLabelRemainingMs({ published_at: at(15) }, now), 0);
  assert.equal(breakingLabelRemainingMs({ published_at: at(16) }, now), 0);
  assert.equal(breakingLabelRemainingMs({ published_at: at(-2) }, now), 17 * 60 * 1000);
  assert.equal(breakingLabelRemainingMs({}, now), null);
  assert.equal(breakingLabelRemainingMs({ published_at: "not-a-date" }, now), null);

  assert.match(scriptJs, /function scheduleBreakingBadgeExpiry\(host,a\)\{/, "the expiry scheduler exists");
  assert.match(scriptJs, /breakingBadgeTimer=setTimeout\(/, "it sets a timer");
  assert.match(scriptJs, /badge&&!breakingLabelLive\(a\)\)badge\.remove\(\)/, "the timer removes the badge");
  const openStart = scriptJs.indexOf("function openArticle(");
  const openEnd = scriptJs.indexOf("\n}\n", openStart) + 3;
  const openBody = scriptJs.slice(openStart, openEnd);
  assert.ok(openBody.indexOf("scheduleBreakingBadgeExpiry(host,a);") > 0, "opening a story schedules it");
  assert.ok(!/setInterval/.test(openBody), "no interval, one timer per open story");
});
