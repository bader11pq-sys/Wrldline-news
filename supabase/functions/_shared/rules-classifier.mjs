// Deterministic, provider-free classification and extractive summaries.
//
// WRLDLINE no longer calls any AI provider in the news pipeline (AI providers were removed on 2026-12-16 because
// exhausted free quotas silently stopped the pipeline). Everything here is
// plain rules over the source text itself, so it cannot run out of quota.
//
// Used by: wrldline-news-ingest (RSS rows) and classify-news (backlog rows).
// Plain .mjs so Node tests can import it without a TypeScript loader.

export const RULES_VERSION = "rules-1";

export const CATEGORIES = [
  "politics", "economy", "security", "tech", "sports", "culture",
  "health", "science", "environment", "society", "world",
];

// Keyword stems, Arabic and English. Matching is substring-based on
// normalised text; title hits weigh 3x summary hits.
const KEYWORDS = {
  politics: [
    "انتخابات", "حكومة", "وزير", "رئيس الوزراء", "برلمان", "مجلس الشورى", "قمة",
    "اتفاق", "مفاوضات", "دبلوماسي", "سفير", "حزب", "تصويت", "استفتاء", "دستور",
    "election", "government", "minister", "parliament", "summit", "treaty",
    "diplomat", "ambassador", "coalition", "referendum", "constitution", "senate",
    "congress", "prime minister", "president",
  ],
  economy: [
    "اقتصاد", "سوق الأسهم", "البورصة", "نفط", "أسعار النفط", "تضخم", "بنك مركزي",
    "استثمار", "ميزانية", "عجز", "ناتج محلي", "عملة", "ريال", "دولار", "تجارة",
    "صادرات", "واردات", "بطالة", "فائدة", "أسهم", "أرباح", "شركة",
    "economy", "stock market", "oil prices", "inflation", "central bank",
    "investment", "budget", "deficit", "gdp", "currency", "trade", "exports",
    "imports", "unemployment", "interest rate", "shares", "earnings", "tariff",
  ],
  security: [
    "جيش", "عسكري", "قصف", "غارة", "صاروخ", "مسيرة", "هجوم", "انفجار", "قتلى",
    "إصابات", "حرب", "وقف إطلاق النار", "دفاع جوي", "أمن", "شرطة", "اعتقال",
    "إرهاب", "ميليشيا", "جبهة",
    "military", "airstrike", "missile", "drone", "attack", "explosion", "killed",
    "wounded", "war", "ceasefire", "air defence", "air defense", "police",
    "arrested", "terror", "militia", "front line", "troops", "soldiers",
  ],
  tech: [
    "تقنية", "ذكاء اصطناعي", "هاتف", "تطبيق", "برمجيات", "إنترنت", "اختراق",
    "بيانات", "روبوت", "شريحة", "حاسوب", "منصة", "سيبراني",
    "technology", "artificial intelligence", "smartphone", "app ", "software",
    "internet", "hacked", "data breach", "robot", "semiconductor", "chip",
    "computer", "platform", "cyber", "startup",
  ],
  sports: [
    "مباراة", "هدف", "فريق", "لاعب", "مدرب", "دوري", "كأس العالم", "بطولة",
    "فوز", "هزيمة", "تعادل", "ملعب", "أولمبياد", "نادي",
    "match", "goal", "team", "player", "coach", "league", "world cup",
    "championship", "win", "defeat", "draw", "stadium", "olympics", "club",
    "football", "soccer", "tennis", "race",
  ],
  culture: [
    "ثقافة", "فيلم", "سينما", "مسرح", "كتاب", "رواية", "معرض", "متحف", "موسيقى",
    "أغنية", "فنان", "مهرجان", "تراث", "أدب", "شعر",
    "culture", "film", "cinema", "theatre", "theater", "book", "novel",
    "exhibition", "museum", "music", "song", "artist", "festival", "heritage",
    "literature", "poetry",
  ],
  health: [
    "صحة", "مستشفى", "مرض", "فيروس", "لقاح", "دواء", "طبيب", "وباء", "عدوى",
    "سرطان", "علاج", "جراحة",
    "health", "hospital", "disease", "virus", "vaccine", "drug", "doctor",
    "outbreak", "infection", "cancer", "treatment", "surgery", "patients",
  ],
  science: [
    "علماء", "دراسة", "بحث", "فضاء", "ناسا", "قمر صناعي", "كوكب", "اكتشاف",
    "تجربة", "جامعة", "أبحاث",
    "scientists", "study", "research", "space", "nasa", "satellite", "planet",
    "discovery", "experiment", "university", "telescope", "fossil",
  ],
  environment: [
    "مناخ", "بيئة", "تلوث", "انبعاثات", "احترار", "فيضان", "زلزال", "جفاف",
    "حرائق الغابات", "طاقة متجددة", "شمسية", "رياح",
    "climate", "environment", "pollution", "emissions", "warming", "flood",
    "earthquake", "drought", "wildfire", "renewable", "solar", "storm",
    "hurricane", "rainfall",
  ],
  society: [
    "مجتمع", "تعليم", "مدرسة", "طلاب", "أسرة", "مرأة", "شباب", "سكن", "مرور",
    "حوادث", "محكمة", "قضاء", "حكم", "سجن",
    "society", "education", "school", "students", "family", "women", "youth",
    "housing", "traffic", "court", "judge", "sentenced", "prison", "protest",
  ],
};

export function normalizeText(value) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[ً-ٰٟ]/g, "") // Arabic diacritics
    .replace(/[إأآا]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const NORMALIZED_KEYWORDS = Object.fromEntries(
  Object.entries(KEYWORDS).map(([cat, words]) => [cat, words.map(normalizeText)]),
);

function scoreText(text, weight, scores, hits) {
  if (!text) return;
  for (const [cat, words] of Object.entries(NORMALIZED_KEYWORDS)) {
    for (const word of words) {
      if (word && text.includes(word)) {
        scores[cat] += weight;
        hits[cat].push(word);
      }
    }
  }
}

/**
 * Classify one story by keyword rules plus the source feed's own section.
 * Returns { category, secondary, confidence, reason, scores }.
 * Never returns "uncategorized": with no evidence it falls back to the
 * source section, then to "world", at low confidence.
 */
export function classifyByRules({ title = "", summary = "", sourceCategory = "" } = {}) {
  const scores = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  const hits = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  scoreText(normalizeText(title), 3, scores, hits);
  scoreText(normalizeText(summary), 1, scores, hits);

  const source = CATEGORIES.includes(String(sourceCategory).toLowerCase())
    ? String(sourceCategory).toLowerCase()
    : "";
  const keywordTotal = Object.values(scores).reduce((a, b) => a + b, 0);
  if (source && source !== "world") scores[source] += 2;

  const ranked = CATEGORIES
    .map((cat) => [cat, scores[cat]])
    .sort((a, b) => b[1] - a[1]);
  const [topCat, topScore] = ranked[0];
  const secondScore = ranked[1][1];

  if (keywordTotal === 0) {
    return {
      category: source || "world",
      secondary: [],
      confidence: 0.25,
      reason: source ? "source_section_only" : "no_keyword_evidence",
      scores,
    };
  }
  const confidence = Math.min(
    0.95,
    0.45 + 0.08 * topScore + 0.05 * (topScore - secondScore),
  );
  return {
    category: topCat,
    secondary: ranked.slice(1).filter(([, s]) => s >= 3).map(([c]) => c).slice(0, 3),
    confidence: Number(confidence.toFixed(2)),
    reason: "keywords:" + [...new Set(hits[topCat])].slice(0, 5).join(","),
    scores,
  };
}

function cleanSentence(value) {
  return String(value ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extractive summary: the first real sentences of the source text.
 * Returns "" when the only available text is the headline itself or is too
 * short to be a summary — callers must treat "" as "no summary", never
 * publish the headline again as its own summary.
 */
export function extractiveSummary(title, ...texts) {
  const titleNorm = normalizeText(title);
  for (const raw of texts) {
    const text = cleanSentence(raw);
    if (!text) continue;
    const sentences = text
      .split(/(?<=[.!؟?。])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 25 && normalizeText(s) !== titleNorm
        && !normalizeText(s).startsWith(titleNorm));
    if (!sentences.length) continue;
    let out = "";
    for (const sentence of sentences) {
      if (out && (out.length + sentence.length + 1) > 500) break;
      out = out ? out + " " + sentence : sentence;
      if (out.length >= 220) break;
    }
    if (out.length >= 40 && normalizeText(out) !== titleNorm) {
      return out.slice(0, 500);
    }
  }
  return "";
}

export const BREAKING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Truth-in-labelling gate: breaking/exclusive only within 24 hours. */
export function isFreshForLabel(publishedAt, now = Date.now()) {
  const t = Date.parse(publishedAt || "");
  if (!Number.isFinite(t)) return false;
  const age = now - t;
  return age >= -5 * 60 * 1000 && age <= BREAKING_MAX_AGE_MS;
}

/** Explicit publisher exclusivity wording only; never inferred. */
export function hasExplicitExclusiveWording(title) {
  return /\bexclusive\b|حصري|انفراد/i.test(String(title || ""));
}
