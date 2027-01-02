"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { grade, TRUSTED_WIRES } = require("../verification-grade.js");

const reuters = [["Reuters", "https://www.reuters.com/world/middle-east/story"]];

test("trusted_source names the wire in the Arabic label", () => {
  const g = grade({ verification: "trusted_source", sources: reuters }, "ar");
  assert.equal(g.state, "trusted_source");
  assert.equal(g.label, "مؤكد من مصدر موثوق · رويترز");
  assert.equal(g.baseLabel, "مؤكد من مصدر موثوق");
  assert.equal(g.source, "رويترز");
  assert.equal(g.sourceDomain, "reuters.com");
});

test("trusted_source names the wire in the English label", () => {
  const g = grade({ verification: "trusted_source", source_url: "https://apnews.com/article/x" }, "en");
  assert.equal(g.state, "trusted_source");
  assert.equal(g.label, "Confirmed from a trusted source · Associated Press");
});

test("a subdomain of a listed wire still counts", () => {
  const g = grade({ verification: "trusted_source", sources: [{ name: "BBC", url: "https://news.bbc.co.uk/x" }] }, "ar");
  assert.equal(g.state, "trusted_source");
  assert.equal(g.source, "بي بي سي");
});

test("trusted_source without a listed wire link never claims a trusted source", () => {
  const g = grade({ verification: "trusted_source", sources: [["Sudan Tribune", "https://sudantribune.com/article/1"]] }, "ar");
  assert.notEqual(g.state, "trusted_source");
  // One recorded link is a count, not a grade (Badr, 2026-12-23).
  assert.equal(g.state, "unconfirmed");
  assert.equal(g.source, "");
});

test("trusted_source with no recorded links falls back to unconfirmed", () => {
  const g = grade({ verification: "trusted_source" }, "ar");
  assert.equal(g.state, "unconfirmed");
});

test("a recorded human confirmation outranks the trusted-source degree", () => {
  const g = grade({
    verification: "trusted_source",
    sources: reuters,
    editorial_trust_status: "confirmed",
    trust_needs_review: false
  }, "ar");
  assert.equal(g.state, "confirmed");
  assert.equal(g.label, "مؤكد");
});

test("retraction and correction keep their own labels", () => {
  assert.equal(grade({ verification: "retracted", sources: reuters }, "ar").label, "مسحوب");
  assert.equal(grade({ verification: "corrected", sources: reuters }, "ar").label, "مصحّح");
});

test("counts never grade a story; only the desk does", () => {
  const twoDomains = [["A", "https://a.example/x"], ["B", "https://b.example/y"]];
  // Badr, 2026-12-23: public documented sources alone do not raise the badge,
  // and a corroborating link is not a separate source.
  assert.equal(grade({ verification: "unconfirmed", sources: twoDomains }, "ar").state, "unconfirmed");
  assert.equal(grade({ verification: "unconfirmed", sources: [["A", "https://a.example/x"]] }, "ar").state, "unconfirmed");
  assert.equal(grade({ verification: "single", sources: twoDomains }, "ar").state, "single");
  assert.equal(grade({ verification: "multi", sources: twoDomains }, "ar").state, "multi");
  assert.equal(grade({}, "ar").state, "unconfirmed");
});

test("the trusted list is the four independent wires and nothing else", () => {
  assert.deepEqual(Object.keys(TRUSTED_WIRES).sort(), ["afp.com", "apnews.com", "bbc.co.uk", "bbc.com", "reuters.com"]);
});
