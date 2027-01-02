/* Which event file does this story belong to?
 *
 * Pure and dependency-free so the Worker and the tests share one rule. The
 * match is keyword-based on the headline and summary, and it requires at least
 * two distinct keyword hits so a passing mention ("إيران" in an unrelated
 * story) does not claim a file. Ties break toward the more specific file: the
 * one with more hits, then the longer keyword, then the more recently updated
 * file.
 */

/* The signature term of each file. Country names, "the Gulf" and "oil" appear in
 * market round-ups and macro stories that have nothing to do with a file, so two
 * such hits are not enough. A file is only claimed when at least one of its own
 * signature terms is present, unless the file has no entry here at all. */
const ANCHORS = {
  "hormuz-closure-2026": ["هرمز", "Hormuz", "ناقلات", "UKMTO"],
  "bab-al-mandab-2026": ["باب المندب", "Bab al-Mandab", "البحر الأحمر"],
  "opec-plus-december-2026": ["أوبك", "OPEC", "OSP", "حصة الإنتاج"],
  "qatarenergy-lng-2026": ["قطر للطاقة", "QatarEnergy", "غاز مسال", "LNG", "North Field"],
  "iran-us-israel-escalation-2027": ["ضربات", "صواريخ", "باليستية", "الحرس الثوري", "أصفهان", "مشهد", "خامنئي"],
};

function normalize(value) {
  return String(value || "")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase();
}

/**
 * @param {{title?: string, summary?: string}} article
 * @param {{slug: string, shortTitle?: string, title?: string, keywords?: string[], updatedAt?: string}[]} dossiers
 * @returns {{slug: string, shortTitle: string, hits: number} | null}
 */
export function matchDossier(article, dossiers) {
  const haystack = normalize(`${article && article.title ? article.title : ""} ${article && article.summary ? article.summary : ""}`);
  if (!haystack.trim()) return null;
  let best = null;
  for (const dossier of Array.isArray(dossiers) ? dossiers : []) {
    const keywords = Array.isArray(dossier && dossier.keywords) ? dossier.keywords : [];
    const anchors = Array.isArray(ANCHORS[dossier && dossier.slug]) ? ANCHORS[dossier.slug].map(normalize) : null;
    let hits = 0;
    let longest = 0;
    let anchorHits = 0;
    for (const keyword of keywords) {
      const needle = normalize(keyword);
      if (needle.length < 2) continue;
      if (haystack.includes(needle)) {
        hits += 1;
        longest = Math.max(longest, needle.length);
        if (anchors && anchors.some((anchor) => anchor.length >= 2 && haystack.includes(anchor))) anchorHits += 1;
      }
    }
    if (hits < 2) continue;
    if (anchors && anchorHits === 0) continue;
    const candidate = {
      slug: dossier.slug,
      shortTitle: dossier.shortTitle || dossier.title || dossier.slug,
      hits,
      longest,
      updatedAt: dossier.updatedAt || "",
    };
    if (!best) { best = candidate; continue; }
    if (candidate.hits !== best.hits) { if (candidate.hits > best.hits) best = candidate; continue; }
    if (candidate.longest !== best.longest) { if (candidate.longest > best.longest) best = candidate; continue; }
    if (String(candidate.updatedAt) > String(best.updatedAt)) best = candidate;
  }
  return best ? { slug: best.slug, shortTitle: best.shortTitle, hits: best.hits } : null;
}
