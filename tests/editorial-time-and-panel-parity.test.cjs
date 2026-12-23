"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const admin = read("admin.js");
const trust = read("article-trust.js");
const html = read("admin.html");
const { grade } = require("../verification-grade.js");

test("the publish-time field keeps UTC on the way in and out", () => {
  const src = admin.match(/const utcInputToISO=value=>\{[\s\S]*?\n\};/);
  assert.ok(src, "utc helper exists");
  const utcInputToISO = new Function(src[0] + "; return utcInputToISO;")();
  // A value typed or shown as UTC must round-trip unchanged, whatever the
  // browser's timezone is.
  assert.equal(utcInputToISO("2026-12-20T14:32"), "2026-12-20T14:32:00.000Z");
  assert.equal(utcInputToISO("2026-12-20T14:32:07"), "2026-12-20T14:32:07.000Z");
  assert.equal(utcInputToISO(""), null);
  assert.equal(utcInputToISO("not a date"), null);
  assert.match(admin, /payload\.published_at=utcInputToISO\(\$\("publishedAt"\)\.value\)/, "save uses the UTC helper");
  assert.match(admin, /\$\("publishedAt"\)\.value=a\.published_at\?new Date\(a\.published_at\)\.toISOString\(\)\.slice\(0,16\)/, "load still shows UTC");
  assert.match(html, /<label for="publishedAt">وقت النشر \(UTC\)<\/label>/, "the editor is told the field is UTC");
});

test("the reader credibility panel grades the same facts as the badge", () => {
  // A count never makes a grade (Badr, 2026-12-23): two documented sources with
  // no desk grade read غير مؤكد, exactly like the badge above them.
  assert.equal(grade({ verification: "unconfirmed" }, "ar").state, "unconfirmed");
  const counted = grade({ verification: "unconfirmed", sources: [["A", "https://a.example/x"], ["B", "https://b.example/y"]] }, "ar");
  assert.equal(counted.state, "unconfirmed");
  assert.equal(counted.sourceCount, 2, "the panel still states how many sources were read");
  // The links still matter for the wire check, so the panel must merge in the
  // ones the server already rendered, and hand that record to the one grade
  // function.
  assert.match(trust, /querySelectorAll\("\.pn-source-list a\[href\]"\)/, "panel reads the rendered source links");
  assert.match(trust, /Object\.assign\(\{\}, record, \{ sources: domSources \}\)/, "panel merges them into the record");
  assert.match(trust, /gradeApi\.grade\(gradedRecord, lang\)/, "panel uses the shared grade function");
  assert.doesNotMatch(trust, /gradeApi\.grade\(record, lang\)/, "the raw record is no longer graded on its own");
});
