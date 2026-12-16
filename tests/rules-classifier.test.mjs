import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyByRules,
  extractiveSummary,
  isFreshForLabel,
  hasExplicitExclusiveWording,
} from "../supabase/functions/_shared/rules-classifier.mjs";

test("arabic economy story classifies as economy", () => {
  const r = classifyByRules({
    title: "أسعار النفط ترتفع مع تراجع المخزونات",
    summary: "صعدت أسعار النفط في الأسواق العالمية وسط مخاوف الإمدادات وتوقعات البنك المركزي.",
    sourceCategory: "world",
  });
  assert.equal(r.category, "economy");
  assert.ok(r.confidence > 0.5);
});

test("english security story classifies as security", () => {
  const r = classifyByRules({
    title: "Missile attack kills three soldiers near the front line",
    summary: "The military said troops responded after the explosion.",
  });
  assert.equal(r.category, "security");
});

test("source section breaks a keyword tie and is the fallback", () => {
  const tied = classifyByRules({ title: "تطورات جديدة اليوم", summary: "", sourceCategory: "sports" });
  assert.equal(tied.category, "sports");
  assert.equal(tied.reason, "source_section_only");
  const none = classifyByRules({ title: "تطورات جديدة اليوم", summary: "" });
  assert.equal(none.category, "world");
  assert.notEqual(none.category, "uncategorized");
});

test("title keywords outweigh summary keywords", () => {
  const r = classifyByRules({
    title: "المنتخب يفوز في مباراة ودية بهدف قاتل",
    summary: "حضر وزير الرياضة اللقاء وتحدث عن الحكومة والدعم.",
    sourceCategory: "politics",
  });
  assert.equal(r.category, "sports");
});

test("extractive summary rejects headline-only text", () => {
  assert.equal(extractiveSummary("خبر عاجل من الرياض", "خبر عاجل من الرياض"), "");
  assert.equal(extractiveSummary("خبر عاجل من الرياض", ""), "");
  assert.equal(extractiveSummary("خبر عاجل من الرياض", "قصير"), "");
});

test("extractive summary takes first real sentences, capped", () => {
  const out = extractiveSummary(
    "أسعار النفط ترتفع",
    "أسعار النفط ترتفع. صعدت أسعار النفط اليوم في التعاملات المبكرة مدعومة بتراجع المخزونات الأمريكية. وقال محللون إن السوق يترقب اجتماع أوبك المقبل بحذر شديد.",
  );
  assert.ok(out.startsWith("صعدت أسعار النفط"));
  assert.ok(out.length <= 500);
});

test("breaking/exclusive freshness gate is 24 hours", () => {
  const now = Date.parse("2026-12-16T22:00:00Z");
  assert.equal(isFreshForLabel("2026-12-16T21:00:00Z", now), true);
  assert.equal(isFreshForLabel("2026-11-26T21:00:00Z", now), false);
  assert.equal(isFreshForLabel("", now), false);
  assert.equal(isFreshForLabel("not-a-date", now), false);
});

test("exclusive only from explicit wording", () => {
  assert.equal(hasExplicitExclusiveWording("Exclusive: minister resigns"), true);
  assert.equal(hasExplicitExclusiveWording("حصري: استقالة الوزير"), true);
  assert.equal(hasExplicitExclusiveWording("Reuters reports minister resigns"), false);
});
