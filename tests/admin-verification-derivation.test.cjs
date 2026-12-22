// The composer's stored verification counts must come from the documented
// sources list, so they stop drifting away from the sources they describe.
// Counts only: this path never rewrites a grade, never touches a
// confirmation and blocks nothing. Exercised without a database and without
// writing any story.
// Run: node --test tests/admin-verification-derivation.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { dirname, join } = require("node:path");

const here = dirname(__filename);
const root = join(here, "..");
const adminJs = readFileSync(join(root, "admin.js"), "utf8");

// Pull the shipped function out of admin.js verbatim.
const start = adminJs.indexOf("function documentedSourceCounts(");
assert.ok(start > 0, "admin.js defines documentedSourceCounts");
const end = adminJs.indexOf("\n}\n", start) + 3;
const documentedSourceCounts = new Function(adminJs.slice(start, end) + "\nreturn documentedSourceCounts;")();

const france = [
  { name: "Ministry of the Interior", url: "https://elections.interieur.gouv.fr/a", official: true },
  { name: "Le Monde", url: "https://www.lemonde.fr/a" },
  { name: "L'Essentiel de l'Eco", url: "https://lessentieldeleco.fr/b" },
  { name: "Boursorama", url: "https://www.boursorama.com/c" },
  { name: "Melenchon 2027 coalition", url: "https://melenchon2027.fr/d" },
  { name: "Melenchon 2027 equality", url: "https://melenchon2027.fr/e" },
  { name: "Melenchon 2027 foreign policy", url: "https://melenchon2027.fr/f" }
];

test("seven documented links on five domains count five, with the official count", () => {
  const c = documentedSourceCounts(france);
  assert.equal(c.count, 5, "distinct domains, not links");
  assert.equal(c.official, 1);
});

test("one documented source counts one, an empty list counts nothing", () => {
  assert.deepEqual(documentedSourceCounts([{ name: "Party", url: "https://party.fr/p" }]), { count: 1, official: 0 });
  assert.deepEqual(documentedSourceCounts([{ name: "Ministry", url: "https://gov.sa/a", official: true }]), { count: 1, official: 1 });
  assert.deepEqual(documentedSourceCounts([]), { count: 0, official: 0 });
});

test("a source without a name or a real URL is not counted", () => {
  assert.equal(documentedSourceCounts([{ name: "", url: "https://a.com/x" }, { name: "B", url: "not a url" }]).count, 0);
});

test("the save writes the three counts and the timestamp, and nothing else", () => {
  assert.match(adminJs, /sources:documentedSources,/, "the payload reuses the parsed list");
  assert.match(adminJs, /payload\.verification_source_count=documentedCounts\.count/);
  assert.match(adminJs, /payload\.verification_independent_count=documentedCounts\.count/);
  assert.match(adminJs, /payload\.verification_official_count=documentedCounts\.official/);
  assert.match(adminJs, /payload\.verification_updated_at=new Date\(\)\.toISOString\(\)/);
  assert.doesNotMatch(adminJs, /payload\.verification=/, "no grade is written by this path");
});

test("no new publish block was introduced", () => {
  assert.doesNotMatch(adminJs, /status==="published"&&!derivedGrade/);
  assert.doesNotMatch(adminJs, /status==="published"&&!humanHeld/);
  assert.doesNotMatch(adminJs, /derivedGrade/, "the grade-deriving helper is gone");
});
