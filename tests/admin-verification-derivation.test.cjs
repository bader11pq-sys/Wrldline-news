// The composer's stored grade must come from the documented sources, the same
// rule publish.py enforces at publish and verification-grade.js draws on the
// page. This exercises the derivation in admin.js without a database and
// without writing any story.
// Run: node --test tests/admin-verification-derivation.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { dirname, join } = require("node:path");

const here = dirname(__filename);
const root = join(here, "..");
const adminJs = readFileSync(join(root, "admin.js"), "utf8");

// Pull the shipped function out of admin.js verbatim.
const start = adminJs.indexOf("function documentedGrade(");
assert.ok(start > 0, "admin.js still defines documentedGrade");
const end = adminJs.indexOf("\n}\n", start) + 3;
const documentedGrade = new Function(adminJs.slice(start, end) + "\nreturn documentedGrade;")();

const france = [
  { name: "Ministry of the Interior", url: "https://elections.interieur.gouv.fr/a", official: true },
  { name: "Le Monde", url: "https://www.lemonde.fr/a" },
  { name: "L'Essentiel de l'Eco", url: "https://lessentieldeleco.fr/b" },
  { name: "Boursorama", url: "https://www.boursorama.com/c" },
  { name: "Melenchon 2027 coalition", url: "https://melenchon2027.fr/d" },
  { name: "Melenchon 2027 equality", url: "https://melenchon2027.fr/e" },
  { name: "Melenchon 2027 foreign policy", url: "https://melenchon2027.fr/f" }
];

test("seven documented links on five domains derive multi with the official count", () => {
  const d = documentedGrade(france, "https://www.lemonde.fr/a");
  assert.equal(d.count, 5, "distinct domains, not links");
  assert.equal(d.official, 1);
  assert.equal(d.grade, "multi");
  assert.equal(d.sourceInList, true, "www is normalised away before comparing");
});

test("one documented source derives single, one official source official_confirmed", () => {
  assert.equal(documentedGrade([{ name: "Party", url: "https://party.fr/p" }], "https://party.fr/p").grade, "single");
  assert.equal(documentedGrade([{ name: "Ministry", url: "https://gov.sa/a", official: true }], "https://gov.sa/a").grade, "official_confirmed");
});

test("the original source link must be one of the documented sources", () => {
  assert.equal(documentedGrade(france, "https://example.com/z").sourceInList, false);
  assert.equal(documentedGrade(france, null).sourceInList, true, "no link recorded, nothing to contradict");
});

test("an empty list derives nothing, so the save writes no grade", () => {
  const d = documentedGrade([], "https://apnews.com/x");
  assert.equal(d.count, 0);
});

test("the save path writes the counts and never invents a held grade", () => {
  assert.match(adminJs, /sources:documentedSources,/, "the payload reuses the parsed list");
  assert.match(adminJs, /payload\.verification_source_count=derivedGrade\.count/);
  assert.match(adminJs, /payload\.verification_independent_count=derivedGrade\.count/);
  assert.match(adminJs, /payload\.verification_official_count=derivedGrade\.official/);
  assert.match(adminJs, /const humanHeld=\["confirmed","trusted_source"\]\.includes\(heldVerification\)/);
  assert.match(adminJs, /if\(!humanHeld\)payload\.verification=derivedGrade\.grade/, "a held grade is left alone");
});

test("publishing is blocked only for a contradicting story, never for a draft", () => {
  assert.match(adminJs, /status==="published"&&!derivedGrade\.sourceInList/, "source link outside the list blocks publish");
  assert.match(adminJs, /status==="published"&&!humanHeld&&chosen&&CREDIBILITY_VALUES\.includes\(chosen\)/, "a contradicting status blocks publish");
  assert.doesNotMatch(adminJs, /status==="draft"&&!derivedGrade\.sourceInList/, "drafts are never blocked");
});
