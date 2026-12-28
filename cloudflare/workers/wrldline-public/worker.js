/* WRLDLINE public summary SSR. Module Worker; no service-role key or user sessions. */
import { SECTION_ROUTES, PRIMARY_NAV as REGISTRY_PRIMARY_NAV } from "./sections.generated.js";
import { DOSSIERS } from "./dossiers.generated.js";
import { matchDossier } from "./dossier-match.js";
/** @typedef {Record<string, unknown> & {id: string, published_at: string}} PublicArticle */
/** @typedef {{title: string, description: string, body: string, canonical?: string, alternatesFor?: string, lang?: string, image?: string, schema?: Record<string, unknown> | null, noindex?: boolean, enhance?: boolean, currentPath?: string}} PageOptions */
/** @typedef {{SUPABASE_URL?: string, SUPABASE_ANON_KEY?: string, PUBLIC_TRUST_ENABLED?: string, ENVIRONMENT?: string, GIT_COMMIT?: string, DEPLOYED_AT?: string, WORKER_SERVICE?: string}} WorkerEnv */
export const PUBLIC_ORIGIN = "https://al-ghaib.us.ci";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const XML_HEAD = '<?xml version="1.0" encoding="UTF-8"?>';
const SITEMAP_NS = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"';
const MAX_INDEX_PAGES = 50000;
const PUBLIC_FIELDS = ["id", "title", "summary", "image_url", "author", "lang", "has_english", "category", "country", "event_country", "source_language", "source_name", "source_url", "url", "sources", "image_credit", "published_at", "is_breaking", "verification", "correction_note", "corrected_at", "audience_lane", "content_type", "received_at", "gate_reason", "verification_note", "verification_note_en", "ten_why_it_matters_ar", "ten_why_it_matters_en", "ten_what_next_ar", "ten_what_next_en"];
const SOURCE_LABELS = {"arabnews.com":"Arab News","aa.com.tr":"Anadolu Agency","skynewsarabia.com":"Sky News Arabia","aljazeera.net":"Al Jazeera","aljazeera.com":"Al Jazeera","alarabiya.net":"Al Arabiya","reuters.com":"Reuters","apnews.com":"Associated Press","bbc.com":"BBC News","bbc.co.uk":"BBC News","france24.com":"France 24","dw.com":"DW","almodon.com":"Al-Modon","jamaicaobserver.com":"Jamaica Observer","nature.com":"Nature","siasat.com":"The Siasat Daily","al-madina.com":"Al-Madina","akhbaar24.com":"Akhbaar24","aawsat.com":"Asharq Al-Awsat","alriyadh.com":"Al Riyadh","okaz.com.sa":"Okaz","spa.gov.sa":"Saudi Press Agency","kuna.net.kw":"KUNA","wam.ae":"WAM","cnn.com":"CNN","nytimes.com":"The New York Times","theguardian.com":"The Guardian","washingtonpost.com":"The Washington Post","cnbc.com":"CNBC","bloomberg.com":"Bloomberg","ft.com":"Financial Times","gulfnews.com":"Gulf News","jpost.com":"The Jerusalem Post","moneycontrol.com":"Moneycontrol","themalaysianreserve.com":"The Malaysian Reserve","amnesty.org":"Amnesty International","dawn.com":"Dawn","wsj.com":"The Wall Street Journal","sabq.org":"Sabq","asharq.com":"Asharq News","ynet.co.il":"Ynet","tntsports.co.uk":"TNT Sports","skysports.com":"Sky Sports","ohchr.org":"OHCHR","who.int":"World Health Organization","un.org":"United Nations","almonitor.com":"Al-Monitor","middleeasteye.net":"Middle East Eye","haaretz.com":"Haaretz","timesofisrael.com":"The Times of Israel","thenationalnews.com":"The National","khaleejtimes.com":"Khaleej Times","scmp.com":"South China Morning Post","straitstimes.com":"The Straits Times","channelnewsasia.com":"CNA","lemonde.fr":"Le Monde","elpais.com":"El País","spiegel.de":"Der Spiegel","tass.com":"TASS","kyivindependent.com":"The Kyiv Independent","xinhuanet.com":"Xinhua","japantimes.co.jp":"The Japan Times","koreaherald.com":"The Korea Herald","yonhapnews.co.kr":"Yonhap News Agency","dailysabah.com":"Daily Sabah","tehrantimes.com":"Tehran Times","presstv.ir":"Press TV","irna.ir":"IRNA","sana.sy":"SANA","petra.gov.jo":"Petra","wafa.ps":"WAFA","ahram.org.eg":"Ahram Online","moroccoworldnews.com":"Morocco World News","allafrica.com":"AllAfrica","news24.com":"News24","premiumtimesng.com":"Premium Times","independent.co.uk":"The Independent","telegraph.co.uk":"The Telegraph","politico.com":"Politico","axios.com":"Axios","thehill.com":"The Hill","npr.org":"NPR","usatoday.com":"USA Today","latimes.com":"Los Angeles Times"};

/* Wires a «مؤكد من مصدر موثوق» grade may name: top-tier independent agencies
   only, mirroring TRUSTED_WIRES in verification-grade.js. The grade is only
   rendered when the story's own recorded links name one of these. */
const TRUSTED_WIRES = {
  "reuters.com": { ar: "رويترز", en: "Reuters" },
  "apnews.com": { ar: "أسوشيتد برس", en: "Associated Press" },
  "afp.com": { ar: "فرانس برس", en: "AFP" },
  "bbc.com": { ar: "بي بي سي", en: "BBC News" },
  "bbc.co.uk": { ar: "بي بي سي", en: "BBC News" }
};
function wireForHost(value) {
  let host = "";
  try { host = new URL(String(value || "")).hostname.replace(/^www\./, "").toLowerCase(); } catch { return null; }
  const parts = host.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    const tail = parts.slice(i).join(".");
    if (TRUSTED_WIRES[tail]) return { domain: tail, ...TRUSTED_WIRES[tail] };
  }
  return null;
}
function trustedWireOf(article) {
  const links = [article.source_url];
  for (const row of Array.isArray(article.sources) ? article.sources : []) {
    links.push(Array.isArray(row) ? row[1] : (row && (row.url || row.source_url || row.href || row.link)));
  }
  for (const link of links) {
    const hit = wireForHost(link);
    if (hit) return hit;
  }
  return null;
}

/* Common guesses and older links: slug -> the section that covers it. */
const SECTION_ALIASES = new Map([
  ["energy", "economy"], ["business", "economy"], ["markets", "economy"], ["trade", "economy"], ["oil", "economy"],
  ["defence", "security"], ["defense", "security"], ["military", "security"],
  ["technology", "tech"], ["ai", "tech"], ["climate", "environment"],
  ["international", "world"], ["global", "world"],
  ["freedoms", "rights"], ["human-rights", "rights"], ["justice", "rights"],
  ["education", "society"]
]);
/* Editorial sections. Generated from site-sections.js by
   scripts/build-sections.mjs, so the worker cannot drift from the navigation
   registry: one hierarchy, one set of labels, one set of parents. `key` must
   match public.articles.category. */
export const SECTIONS = SECTION_ROUTES;
const SECTION_BY_SLUG = new Map(SECTIONS.map(section => [section.slug, section]));
const SECTION_BY_KEY = new Map(SECTIONS.map(section => [section.key, section]));

/* Renders the public news bar from the same registry the client-side
   navigation uses. Static pages get a leading slash; the language edition is
   carried as ?lang=en so the bar never points at a different page set. */
function registryNav(l, currentPath) {
  const withLang = href => {
    let out = href === "index.html" ? "/" : href.startsWith("/") ? href : `/${href}`;
    if (l.en) out += out.includes("?") ? "&lang=en" : "?lang=en";
    return out;
  };
  const newsHref = withLang("/news");
  const items = [
    REGISTRY_PRIMARY_NAV.find(item => item.key === "home"),
    { href: "/news", ar: "الأرشيف", en: "Archive" },
    ...REGISTRY_PRIMARY_NAV.filter(item => item.key !== "home")
  ].filter(Boolean);
  return items.map(item => {
    const href = item.href === "/news" ? newsHref : withLang(item.href);
    const current = currentPath && (currentPath === href.replace(/\?lang=en$/, "") || currentPath === href) ? ' aria-current="page"' : "";
    return `<a href="${escapeHTML(href)}"${current} data-i18n-ar="${escapeHTML(item.ar)}" data-i18n-en="${escapeHTML(item.en)}">${escapeHTML(l.en ? item.en : item.ar)}</a>`;
  }).join("");
}

const ARCHIVE_LANES = {
  all: { ar: "كل الأخبار", en: "All published", note: "عربي ودولي مختار", noteEn: "Arabic and vetted international" },
  arabic: { ar: "عربي", en: "Arabic", note: "أولوية المنصة", noteEn: "Platform priority" },
  world: { ar: "دولي مختار", en: "Vetted world", note: "مصادر دولية موثوقة وذات صلة", noteEn: "Trusted international sources with a regional link" }
};

/** @param {unknown} value @param {number} [max] */
export function text(value, max = 12000) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).normalize("NFC").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\ufffe\uffff]/g, "").slice(0, max).trim();
}
/** @param {unknown} value */
export function escapeHTML(value) {
  return text(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] || c));
}
/** @param {unknown} value */
export function safeURL(value) {
  const raw = text(value, 4096);
  if (!/^https?:\/\//i.test(raw) || /[\s\\]/.test(raw)) return "";
  try {
    const url = new URL(raw);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
    return url.href;
  } catch { return ""; }
}
/** @param {unknown} value */
export function jsonLD(value) {
  return (JSON.stringify(value) || "null").replace(/[<>&\u2028\u2029]/g, c => ({ "<": "\\u003c", ">": "\\u003e", "&": "\\u0026", "\u2028": "\\u2028", "\u2029": "\\u2029" }[c] || c));
}
/** @param {unknown} value */
function iso(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT/.test(value)) return "";
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : "";
}
/** @param {unknown} value */
function language(value) {
  const lang = text(value, 30).toLowerCase();
  return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/.test(lang) ? lang : "ar";
}
/** @param {string} lang */
function labels(lang) {
  const en = !/^(ar|fa|he|ur)(-|$)/.test(lang);
  return {
    en, home: en ? "Newsroom" : "غرفة الأخبار", news: en ? "Published news" : "الأخبار المنشورة",
    source: en ? "Original source" : "المصدر الأصلي", published: en ? "Published" : "تاريخ النشر",
    author: en ? "By" : "الكاتب", correction: en ? "Published correction" : "تصحيح منشور",
    share: en ? "Share story" : "مشاركة الخبر", copy: en ? "Copy article link" : "نسخ رابط الخبر",
    original: en ? "Read at the original source" : "قراءة الخبر لدى المصدر الأصلي",
    missing: en ? "The original source link is unavailable." : "رابط المصدر الأصلي غير متوفر.",
    event: en ? "What happened?" : "ماذا حدث؟", known: en ? "What do we know?" : "ماذا نعرف؟",
    sourceQuestion: en ? "What is the source?" : "ما المصدر؟",
    impact: en ? "Reader impact" : "أثر الخبر على القارئ", watch: en ? "What we are following" : "ما الذي نتابعه؟", why: en ? "Why it matters" : "لماذا يهم؟", next: en ? "What next" : "ما التالي؟",
    details: en ? "Further details and references" : "تفاصيل إضافية ومراجع",
    reading: en ? "AI-assisted reading" : "قراءة مساعدة بالذكاء الاصطناعي",
    noSummary: en ? "No published summary is available here. See the source below." : "لا يتوفر ملخص منشور هنا. راجع المصدر أدناه.",
    aiNotice: en ? "AI-assisted context based on the available article text. It is not human verification, a prediction, or personal financial advice." : "سياق مساعد بالذكاء الاصطناعي مستند إلى نص الخبر المتاح؛ لا يُعد تحققاً بشرياً أو تنبؤاً أو نصيحة مالية شخصية.",
    disclosure: en ? "This page publishes a summary, not the full source story. Full reporting and subsequent updates remain with the attributed source." : "تنشر هذه الصفحة ملخصاً، لا النص الكامل للخبر لدى المصدر. التغطية الكاملة وتحديثاتها متاحة لدى المصدر المنسوب إليه الخبر.",
    related: en ? "Follow this story" : "تابع الموضوع",
    sections: en ? "Sections" : "الأقسام",
    editorial: en ? "From the WRLDLINE desk" : "من تحرير WRLDLINE",
    gate: en ? "Every story passes a publication gate before it appears: language, source standing, topic and a supported link to the region. Reaching the database is not enough to be published." : "لا يظهر الخبر لمجرد وصوله إلى قاعدة البيانات؛ تمر كل مادة ببوابة نشر تتحقق من اللغة ومكانة المصدر والموضوع وصلته المدعومة بالمنطقة.",
    more: en ? "More stories" : "المزيد من الأخبار",
    emptySection: en ? "No published story in this section yet. We do not pad sections with unrelated material." : "لا توجد مادة منشورة في هذا القسم بعد. لا نملأ الأقسام بمواد غير ذات صلة.",
    unavailableTitle: en ? "This section's news couldn't load." : "تعذّر تحميل أخبار هذا القسم الآن.",
    unavailableBody: en ? "Try again in a minute." : "جرّب مرة ثانية بعد دقيقة.",
    retry: en ? "Try again" : "إعادة المحاولة",
    withdrawn: en ? "This story is no longer published" : "هذا الخبر لم يعد منشوراً",
    withdrawnBody: en ? "It did not pass, or no longer meets, our publication gate. The archive keeps the permanent record of what was published and corrected." : "لم يجتز بوابة النشر أو لم يعد مطابقاً لها. يحفظ الأرشيف سجل ما نُشر وصُحّح."
  };
}
/** @param {string} id */
function articleURL(id) { return `${PUBLIC_ORIGIN}/news/${id.toLowerCase()}`; }
/** @param {unknown} value @param {string} lang */
function dateLabel(value, lang) {
  const valid = iso(value);
  if (!valid) return "";
  return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeStyle: "short", timeZone: "UTC" }).format(new Date(valid)) + " UTC";
}
/** @param {unknown} value @param {string} lang @param {Date} now */
function relativeLabel(value, lang, now) {
  const valid = iso(value);
  if (!valid) return "";
  const diff = Date.parse(valid) - now.getTime();
  const minutes = Math.round(diff / 60000);
  const formatter = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 8) return formatter.format(days, "day");
  return dateLabel(valid, lang);
}
/** @param {unknown} value */
function authors(value) {
  const list = Array.isArray(value) ? value : [value];
  return list.filter(v => typeof v === "string").map(v => text(v, 180)).filter(Boolean).slice(0, 10);
}
function sourceHost(url) {
  const href = safeURL(url); if (!href) return "";
  try { return new URL(href).hostname.replace(/^www\./i, "").toLowerCase(); } catch { return ""; }
}
function sourceLabelFromUrl(url) {
  const host = sourceHost(url); if (!host) return "";
  for (const [domain, label] of Object.entries(SOURCE_LABELS)) if (host === domain || host.endsWith("." + domain)) return label;
  return host;
}
function resolvedSourceName(name, url) {
  const raw = text(name, 300);
  const fromUrl = sourceLabelFromUrl(url);
  if (!fromUrl) return raw;
  const editorial = !raw || /^(?:WRLDLINE(?:\s+NEWS)?|editorial(?:\s+desk)?|عاجل|news alert|breaking news|breaking desk|غرفة الأخبار العاجلة|مصادر العاجل)$/i.test(raw);
  const known = Object.values(SOURCE_LABELS).find(value => value.toLowerCase() === raw.toLowerCase());
  return editorial || (known && known.toLowerCase() !== fromUrl.toLowerCase()) ? fromUrl : raw;
}
function sourceList(value, fallbackUrl, fallbackName) {
  const rows = Array.isArray(value) ? value : [], out = [], seen = new Set();
  for (const row of rows) {
    if (!row) continue;
    const href = safeURL(Array.isArray(row) ? row[1] : (row.url || row.source_url || row.href || row.link));
    if (!href) continue;
    const rawName = Array.isArray(row) ? row[0] : (row.name || row.publisher || row.title || row.source_name || "");
    const name = resolvedSourceName(rawName, href) || sourceHost(href);
    const key = href.replace(/#.*$/, "") + "|" + name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key); out.push({ name, url: href });
    if (out.length >= 8) break;
  }
  if (!out.length) { const href = safeURL(fallbackUrl); if (href) out.push({ name: resolvedSourceName(fallbackName, href) || sourceHost(href), url: href }); }
  return out;
}
/** @param {Record<string, unknown>} article */
function source(article) {
  const url = safeURL(article.url) || safeURL(article.source_url);
  const name = resolvedSourceName(article.source_name, url) || sourceHost(url);
  return { url, name };
}
/** @param {Record<string, unknown>} row @param {Date} now @returns {PublicArticle | null} */
function projectArticle(row, now) {
  if (!row || typeof row.id !== "string" || !UUID.test(row.id)) throw new Error("Invalid public projection");
  if (Object.hasOwn(row, "editorial_status") && row.editorial_status !== "published") return null;
  const published = iso(row.published_at);
  if (!published || Date.parse(published) > now.getTime()) return null;
  // Defensive allowlist: even an accidentally expanded RPC cannot leak private fields.
  const result = /** @type {PublicArticle} */ (Object.fromEntries(PUBLIC_FIELDS.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]])));
  result.id = row.id.toLowerCase();
  result.published_at = published;
  return result;
}
/** @param {Record<string, unknown>} row @param {Date} now */
function sitemapRow(row, now) {
  if (!row || typeof row.id !== "string" || !UUID.test(row.id)) throw new Error("Invalid sitemap projection");
  const published = iso(row.published_at);
  if (!published || Date.parse(published) > now.getTime()) throw new Error("Invalid sitemap publication date");
  return { id: row.id.toLowerCase(), published_at: published, corrected_at: iso(row.corrected_at) };
}
/** @param {PublicArticle} article @param {Date} now */
function modified(article, now) {
  const correction = iso(article.corrected_at);
  return correction && correction >= article.published_at && Date.parse(correction) <= now.getTime() ? correction : article.published_at;
}
/** @param {PublicArticle} article */
function sectionOf(article) {
  return SECTION_BY_KEY.get(text(article.category, 60).toLowerCase()) || null;
}
/** @param {PublicArticle} article @param {string} lang */
function typeBadge(article, lang) {
  const l = labels(lang);
  const kind = text(article.content_type, 40).toLowerCase();
  const isOriginal = kind === "original" || text(article.source_name, 120) === "WRLDLINE NEWS";
  if (isOriginal) return `<span class="pn-badge pn-badge--original" data-i18n-ar="من تحرير WRLDLINE" data-i18n-en="From the WRLDLINE desk">${l.editorial}</span>`;
  if (article.audience_lane === "world") return `<span class="pn-badge pn-badge--world" data-i18n-ar="دولي مختار" data-i18n-en="Vetted world">${l.en ? "Vetted world" : "دولي مختار"}</span>`;
  return `<span class="pn-badge" data-i18n-ar="ملخص منسوب" data-i18n-en="Attributed summary">${l.en ? "Attributed summary" : "ملخص منسوب"}</span>`;
}
/** @param {PublicArticle} article @param {Record<string, unknown> | null} record @param {string} lang @param {Date} now */
function trustSummary(article, record, lang, now) {
  const l = labels(lang), valid = record && record.id === article.id;
  const reviewed = valid ? iso(record.trust_reviewed_at) : "";
  const translationDate = valid ? iso(record.human_translation_reviewed_at) : "";
  const translated = language(article.source_language || article.lang) !== language(article.lang);
  const humanTranslation = valid && record.human_translation_status === "reviewed" && translationDate && Date.parse(translationDate) <= now.getTime();
  const confirmed = valid && record.editorial_trust_status === "confirmed" && record.trust_needs_review === false && reviewed && Date.parse(reviewed) <= now.getTime() && (!translated || humanTranslation);
  const disputed = valid ? record.editorial_trust_status === "disputed" : article.verification === "disputed";
  // Same grade rule as verification-grade.js, every state preserved:
  // official statement = confirmed; explicit single/preliminary are
  // authoritative and never collapsed into unconfirmed or multi.
  const v = article.verification;
  // «مصادر متعددة» only with >=2 documented distinct-domain source URLs;
  // a bare verification flag/count with empty documented lists is single.
  const documented = new Set((Array.isArray(article.sources) ? article.sources : [])
    .map(r => { try { return new URL(Array.isArray(r) ? r[1] : (r && (r.url || r.source_url || r.href || r.link)) || "").hostname.replace(/^www\./, ""); } catch { return ""; } })
    .filter(Boolean));
  // The desk's «مؤكد من مصدر موثوق» needs the named wire in the story's own
  // links; without it the counted grades decide, so the server badge never
  // claims a trusted source it cannot name.
  const wire = v === "trusted_source" ? trustedWireOf(article) : null;
  const key = confirmed || v === "official_confirmed" ? "confirmed"
    : v === "retracted" ? "retracted"
    : v === "corrected" ? "corrected"
    : disputed ? "disputed"
    : wire ? "trusted_source"
    : v === "preliminary" ? "preliminary"
    : v === "single" ? "single"
    : documented.size >= 2 ? "multi"
    : documented.size === 1 ? "single"
    : ["multi", "confirmed", "field_confirmed"].includes(v) && !Array.isArray(article.sources) ? "multi"
    : "unconfirmed";
  const status = { confirmed: l.en ? "Confirmed" : "مؤكد", disputed: l.en ? "Disputed" : "متنازع عليه",
    preliminary: l.en ? "Preliminary" : "أولي", single: l.en ? "Single source" : "مصدر واحد",
    multi: l.en ? "Multiple sources" : "مصادر متعددة", unconfirmed: l.en ? "Unconfirmed" : "غير مؤكد",
    corrected: l.en ? "Corrected" : "مصحّح", retracted: l.en ? "Retracted" : "مسحوب",
    trusted_source: wire ? (l.en ? "Confirmed from a trusted source · " + wire.en : "مؤكد من مصدر موثوق · " + wire.ar) : "" }[key];
  const note = key === "trusted_source" && wire
    ? (l.en ? "One report from " + wire.en + ", named above. Independent corroboration is still being sought." : "تقرير واحد من " + wire.ar + " مذكور بالاسم أعلاه. ما زال التأكيد المستقل من مصدر ثانٍ قيد المتابعة.")
    : (l.en ? "Breaking labels, AI analysis and source counts alone are not human verification." : "وسم العاجل وتحليل الذكاء الاصطناعي وأعداد المصادر وحدها ليست تحققاً بشرياً.");
  const translation = translated ? `<p data-translation-review="${humanTranslation ? "reviewed" : "unconfirmed"}">${humanTranslation ? (l.en ? "Human translation review recorded." : "مراجعة بشرية للترجمة مسجلة.") : (l.en ? "Human translation review is not established." : "لم تُثبت مراجعة بشرية للترجمة.")}</p>` : "";
  return `<div data-server-trust="${key}"><p><strong class="pn-badge pn-trust-badge pn-trust-badge--${key}">${status}</strong></p><p data-trust-note>${note}</p>${translation}</div>`;
}

/* Arabic and English editions of the same Worker page. Only pages that actually
   render an English edition declare alternates: section pages and the news
   index. An article URL now honors a lone ?lang=en, so an English reader gets
   English chrome and the reviewed English edition when one exists; the story
   itself keeps its own language. No English alternate is declared for article
   pages yet, because that would put an English URL into the search surface for
   stories that have no reviewed English edition. Every other query string on an
   article URL is still 308-redirected to the clean canonical. */
/** @param {string} target canonical path, optionally with a query string */
function alternates(target) {
  const base = target.split("?")[0];
  const query = target.includes("?") ? target.slice(target.indexOf("?")) : "";
  const en = `${base}${query ? `${query}&lang=en` : "?lang=en"}`;
  return `<link rel="alternate" hreflang="ar" href="${escapeHTML(base + query)}">`
    + `<link rel="alternate" hreflang="en" href="${escapeHTML(en)}">`
    + `<link rel="alternate" hreflang="x-default" href="${escapeHTML(base + query)}">`;
}

/** @param {PageOptions} options */
function shell({ title, description, canonical, alternatesFor = "", lang = "ar", image = "", body, schema = null, noindex = false, enhance = false, currentPath = "" }) {
  const l = labels(lang), direction = l.en ? "ltr" : "rtl";
  // Nonce permits JSON-LD, while executable scripts must be same-origin files.
  const nonce = schema ? crypto.randomUUID().replace(/-/g, "") : "";
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0d1a2b"><title>${escapeHTML(title)}</title>
<script src="/theme.js?v=20261221-theme"></script>
<meta name="description" content="${escapeHTML(description)}"><meta name="robots" content="${noindex ? "noindex,nofollow" : "index,follow,max-image-preview:large"}">
${canonical ? `<link rel="canonical" href="${escapeHTML(canonical)}">` : ""}${!noindex && alternatesFor ? alternates(alternatesFor) : ""}
<meta property="og:type" content="${schema ? "article" : "website"}"><meta property="og:site_name" content="WRLDLINE NEWS">
<meta property="og:locale" content="${l.en ? "en_US" : "ar_SA"}"><meta property="og:title" content="${escapeHTML(title)}"><meta property="og:description" content="${escapeHTML(description)}">
${canonical ? `<meta property="og:url" content="${escapeHTML(canonical)}">` : ""}
${image ? `<meta property="og:image" content="${escapeHTML(image)}"><meta name="twitter:image" content="${escapeHTML(image)}">` : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}"><meta name="twitter:title" content="${escapeHTML(title)}"><meta name="twitter:description" content="${escapeHTML(description)}">
${schema ? `<meta property="article:published_time" content="${escapeHTML(schema.datePublished)}"><script nonce="${nonce}" type="application/ld+json">${jsonLD(schema)}</script>` : ""}
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/wrld.css?v=20261218-credit2"><link rel="stylesheet" href="/public-news.css?v=20261227-feedback1"><link rel="stylesheet" href="/quality.css?v=quality-2">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Noto+Kufi+Arabic:wght@500;700&family=Manrope:wght@500;700;800&display=swap" rel="stylesheet">
<link rel="alternate" type="application/rss+xml" title="WRLDLINE NEWS RSS" href="${PUBLIC_ORIGIN}/rss.xml"><link rel="alternate" type="application/atom+xml" title="WRLDLINE NEWS Atom" href="${PUBLIC_ORIGIN}/atom.xml">
${!noindex ? '<script src="/analytics-config.js?v=20261115-1" defer></script><script src="/analytics.js?v=20261115-1" defer></script>' : ""}
${!noindex ? '<script src="/site-editor.js?v=20261129-simple-composer" defer></script>' : ""}
${enhance ? '<link rel="stylesheet" href="/article-trust.css?v=20261219-readerfix"><link rel="stylesheet" href="/wrldline-r6-stage2.css?v=r6s2"><script src="/share.js?v=20261115-canonical" defer></script><script src="/public-news.js?v=20261227-feedback2" defer></script><script src="/verification-grade.js?v=20261220-trustedsource-a11y" defer></script><script src="/article-trust.js?v=20261220-trustedsource" defer></script>' : ""}`;  const html = `<!doctype html><html lang="${escapeHTML(lang)}" dir="${direction}" data-theme="light"><head>${head}</head><body class="wl-public-news">
<a class="skip-link" href="#mainContent">${l.en ? "Skip to content" : "تجاوز إلى المحتوى"}</a>
<header class="wl-header public-news-header"><div class="wl-container wl-masthead"><a class="wl-brand" href="/" aria-label="WRLDLINE NEWS"><span class="wl-brand-mark" aria-hidden="true">W</span><span class="wl-brand-copy"><strong>WRLDLINE</strong><small>GLOBAL NEWS NETWORK</small></span></a><div class="pn-head-actions"><button class="wl-icon-btn" id="themeButton" type="button" aria-label="${l.en ? "Switch to dark theme" : "التبديل إلى المظهر الداكن"}" data-label-dark="${l.en ? "Switch to dark theme" : "التبديل إلى المظهر الداكن"}" data-label-light="${l.en ? "Switch to light theme" : "التبديل إلى المظهر الفاتح"}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg></button><a class="wl-account" href="/account.html">${l.en ? "My account" : "حسابي"}</a></div>
<nav class="wl-container public-news-nav" aria-label="${l.en ? "News navigation" : "تصفح الأخبار"}">${registryNav(l, currentPath)}</nav></header>
<main class="public-news-main" id="mainContent">${body}</main>
<footer class="public-news-footer"><div class="wl-container"><p class="pn-gate-note">${l.gate}</p>WRLDLINE NEWS · <a href="/about.html">${l.en ? "Editorial policy" : "السياسة التحريرية"}</a> · <a href="/corrections.html">${l.en ? "Corrections" : "التصحيحات"}</a> · <a href="/rss.xml">RSS</a> · <a href="/atom.xml">Atom</a></div></footer></body></html>`;
  return { html, nonce };
}
/** @param {PageOptions} options @param {number} [status] */
function htmlResponse(options, status = 200) {
  const { html, nonce } = shell(options);
  return new Response(html, { status, headers: {
    "Content-Type": "text/html; charset=utf-8",
    // Public only, but deliberately no shared cache: corrections/rejections should not linger.
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // No API surface here needs device sensors, camera, microphone or geolocation.
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    // Keep article pages out of other sites' window references and cross-origin reads.
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": `default-src 'self'; script-src 'self' https://static.cloudflareinsights.com${nonce ? ` 'nonce-${nonce}'` : ""}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: http: data: blob:; connect-src 'self' https://vmaxbnogmmfyrcucapnq.supabase.co https://cloudflareinsights.com; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'`,
    ...(status !== 200 ? { "X-Robots-Tag": "noindex, nofollow" } : {}),
    ...(status === 503 ? { "Retry-After": "60" } : {})
  } });
}
/** @param {number} status */
function errorPage(status) {
  const l = labels("ar");
  if (status === 410) {
    return htmlResponse({ title: `${l.withdrawn} | WRLDLINE`, description: l.withdrawnBody, noindex: true, body: `<p class="public-news-kicker">WRLDLINE · PUBLIC NEWS</p><h1>${l.withdrawn}</h1><p class="public-news-summary">${l.withdrawnBody}</p><p><a href="/news/">${l.news}</a> · <a href="/about.html">${l.en ? "Editorial policy" : "السياسة التحريرية"}</a></p>` }, 410);
  }
  const missing = status === 404;
  return htmlResponse({ title: missing ? "الخبر غير متوفر | WRLDLINE" : "الأخبار غير متاحة مؤقتاً | WRLDLINE", description: missing ? "لم نعثر على خبر منشور في هذا الرابط." : "تعذر تحميل الخبر الآن. يرجى المحاولة لاحقاً.", noindex: true, body: `<h1>${missing ? "الخبر غير متوفر" : "الأخبار غير متاحة مؤقتاً"}</h1><p class="public-news-summary">${missing ? "قد يكون الرابط غير صحيح أو الخبر غير منشور." : "تعذر تحميل الخبر الآن. يرجى المحاولة لاحقاً."}</p><a href="/news/">العودة إلى الأخبار المنشورة</a>` }, status);
}
/** @param {string} body @param {string} [type] */
function xmlResponse(body, type = "application/xml") {
  return new Response(XML_HEAD + body, { headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}

const TOPIC_STOP = new Set("في من الى علي عن ان ما لا لم لن هو هي كان كانت بعد قبل عند لدى بين غير اكثر اول خلال ضد نحو حول منذ حتى اذا كما لكن بل او ثم قد لقد يتم تكون يكون هذا هذه ذلك التي الذي مع له لها به بها فيه فيها منه منها عليه عليها عنوان الخبر خبر قال قالت اعلن اعلنت اليوم امس جديد جديدة رسمي رسمية مسؤول مسؤولون حكومة دولة منطقة مدينة الف مليون مليار نسبة تقرير بيان مصادر مصدر وكالة صحيفة قناة موقع حساب منشور صورة فيديو هيئة السبت الاحد الاثنين الثلاثاء الاربعاء الخميس الجمعة السعودية سعودية السعودي the and for with from that this after before over under into says said new تقارير اولية اولي اميركي اميركية الاميركي الاميركية الامريكي الامريكية واشنطن ترامب اسرائيل اسرائيلية ايران ايراني ايرانية طهران حماس غزة الضفة لبنان لبنانية سوريا سورية العراق تركيا روسيا اوكرانيا الصين الصينية بكين موسكو وول ستريت الكونغرس النواب الشيوخ البرلمان الاوروبي المتحدة الامم مجلس الرئيس وزير وزيرة الخارجية المسؤولين مسؤولة دول دولية هجوم هجمات عملية عمليات محادثات اتفاق اتفاقات ازمة مفاوضات لاول مرة دون يبلغ بلغت هزيمة فوز تعادل يستعد تستعد يعلن تعلن يقول تقول يؤكد تؤكد يرفع ترفع يخفض تخفض يقلص يتراجع مستوى مستويات شخص اشخاص دولة دول عاصمة مدينة منطقة اشهر أدنى أعلى فعليا مشروع مشاريع قرب نحو خلال بعد قبل منذ حتى لدى بين ضد حول يناير فبراير مارس ابريل مايو يونيو يوليو اغسطس سبتمبر اكتوبر نوفمبر ديسمبر ايرادات قياسية انشطة اجزاء".split(" "));
/** Keep in step with normalize/topicStem in reader-discovery.js. @param {string} value */
function topicNormalize(value) {
  return String(value ?? "").normalize("NFKD").toLowerCase()
    .replace(/[\p{M}\p{Cf}\u0640]/gu, "").replace(/\u0671/g, "ا").replace(/ى/g, "ي")
    .replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, c => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
/** Mark derived ة/plural stems so منطقة/منطق and جامعة/جامع stay distinct while
 * ناقلة and الناقلات share the marked stem. Keep in step with reader-discovery.js.
 * @param {string} word */
function topicStem(word) {
  let w = word;
  if (w.length > 4) w = w.replace(/^(?:و|ف|ب|ك|ل)?ال/, "");
  const feminine = w.match(/^(.*)ة$/);
  if (feminine && feminine[1].length >= 4) return feminine[1] + "~";
  const plural = w.match(/^(.*)(?:ات|ون|ين|ان|ها|هم|هن)$/);
  if (plural && plural[1].length >= 4) return plural[1] + "~";
  return w;
}
/** @param {string} value */
function topicTokens(value) {
  return new Set(topicNormalize(value).split(" ")
    .filter(w => w.length >= 3 && !TOPIC_STOP.has(w) && !/^\d+$/.test(w))
    .map(topicStem).filter(w => w.length >= 3));
}
/** Topic, not section: drop same-category stories sharing no subject words.
 * @param {PublicArticle} article @param {PublicArticle[]} related */
export function topicRelated(article, related) {
  // Title only on both sides: summary boilerplate and actor names produced
  // false matches in the live feed. Keep in step with reader-discovery.related.
  const mine = topicTokens(text(article.title, 1000));
  if (!mine.size) return [];
  const currentTitle = topicNormalize(text(article.title, 1000));
  const pool = related.filter(item => item && item.id !== article.id && topicNormalize(text(item.title, 1000)) !== currentTitle);
  // Words carried by a large share of the whole related pool are scenery, not
  // a shared subject; drop them before counting, like the browser reader.
  const df = new Map();
  for (const item of pool) for (const w of topicTokens(text(item.title, 1000))) df.set(w, (df.get(w) || 0) + 1);
  const ceiling = Math.max(3, Math.ceil(pool.length * 0.25));
  const category = text(article.category, 120).toLowerCase();
  return pool.map(item => {
      const shared = [...topicTokens(text(item.title, 1000))].filter(w => mine.has(w) && (df.get(w) || 0) <= ceiling).length;
      // Same order and limit (3) as reader-discovery.related. The RPC projection
      // has no event country, so only the section tie-breaker is available here.
      const score = shared * 2 + (category && category !== "uncategorized" && text(item.category, 120).toLowerCase() === category ? 0.5 : 0);
      return { item, shared, score };
    })
    .filter(x => x.shared >= 2)
    .sort((a, b) => b.score - a.score || (Date.parse(b.item.published_at) || 0) - (Date.parse(a.item.published_at) || 0))
    .slice(0, 3)
    .map(x => x.item);
}

/** @param {PublicArticle[]} related @param {string} lang */
function relatedBlock(related, lang) {
  const l = labels(lang);
  if (!related.length) return "";
  const items = [...related].sort((a,b)=>(Date.parse(b.published_at)||0)-(Date.parse(a.published_at)||0)).map(item => { const label = source(item).name; return `<li><a href="${articleURL(item.id)}">${escapeHTML(text(item.title, 200))}</a><small>${escapeHTML(relativeLabel(item.published_at, lang, new Date()))}${label ? ` · ${escapeHTML(label)}` : ""}</small></li>`; }).join("");
  return `<section class="pn-related"><h2>${l.related}</h2><ul>${items}</ul></section>`;
}

/** Keep in step with the progressive reader in reader-prose.js. @param {string} value */
export function splitLead(value) {
  const body = String(value ?? "").replace(/\r\n?/g, "\n").trim();
  const heading = /^#{2,4}\s+(.+)$/u, bullet = /^[•●▪]\s+(.+)$/u;
  let start = 0;
  for (const match of body.matchAll(/[^\n]+/gu)) {
    const line = match[0].trim();
    if (!line || heading.test(line)) continue;
    start = match.index;
    break;
  }
  const first = body.slice(start).match(/^[^\n]*/u)?.[0] || "";
  let end = start + first.length;
  if (first.length > 560 && !bullet.test(first.trim()) && !heading.test(first.trim())) {
    const stop = [...first.matchAll(/[.!?؟]\s+(?=\S)/gu)].find(match => match.index >= 140 && match.index < 520);
    if (stop) end = start + stop.index + 1;
  }
  return { lead: body.slice(0, end).trim(), details: body.slice(end).trim() };
}

/** @param {PublicArticle} article @param {Date} now @param {Record<string, unknown> | null} [trust] @param {PublicArticle[]} [related] */
export function renderArticle(article, now, trust = null, related = [], readerLang = "") {
  // The reader's edition language decides the chrome and the trust panel; the
  // story's own text and title keep the language they were published in.
  const lang = language(readerLang || article.lang || article.source_language), l = labels(lang);
  const title = text(article.title, 1000) || (l.en ? "Published news" : "خبر منشور");
  const summary = text(article.summary), description = (summary || title).replace(/\s+/g, " ").slice(0, 160);
  const canonical = articleURL(article.id), image = safeURL(article.image_url), original = source(article), by = authors(article.author);
  const originalSources = sourceList(article.sources, original.url, article.source_name);
  const section = sectionOf(article);
  const rawCategory = text(article.category, 120);
  // "uncategorized" is a database placeholder, not a section a reader can visit.
  const sectionLabel = section ? (l.en ? section.en : section.ar) : (/^(?:uncategorized|unknown|other|غير مصنف)$/iu.test(rawCategory) ? "" : rawCategory);
  const isOriginal = text(article.content_type, 40).toLowerCase() === "original" || text(article.source_name, 120) === "WRLDLINE NEWS";
  /** @type {Record<string, unknown>} */
  const schema = {
    "@context": "https://schema.org", "@type": "NewsArticle", "@id": `${canonical}#article`,
    url: canonical, mainEntityOfPage: { "@type": "WebPage", "@id": `${canonical}#webpage` },
    headline: title, description, inLanguage: lang,
    datePublished: article.published_at,
    isAccessibleForFree: true,
    publisher: {
      "@type": "Organization", name: "WRLDLINE NEWS", url: PUBLIC_ORIGIN,
      // Google needs the publisher mark to be a real, sized image, not just a URL.
      logo: { "@type": "ImageObject", url: `${PUBLIC_ORIGIN}/assets/brand/wrldline-symbol.png`, width: 499, height: 233 }
    }
  };
  if (summary) schema.articleBody = summary;
  if (image) schema.image = [image];
  // An aggregated summary is authored by the desk that selected and attributed it,
  // never by the source newsroom.
  schema.author = by.length
    ? by.map(name => ({ "@type": "Person", name }))
    : [{ "@type": "Organization", name: isOriginal ? "WRLDLINE NEWS" : "WRLDLINE NEWS editorial desk" }];
  const updated = modified(article, now);
  // dateModified is required for article rich results; an untouched story simply
  // reports its publication time rather than omitting the field.
  schema.dateModified = updated;
  if (original.url && !isOriginal) schema.isBasedOn = original.url;
  if (sectionLabel) schema.articleSection = sectionLabel;
  const country = text(article.country, 120);
  const keywords = [sectionLabel, country].filter(Boolean);
  if (keywords.length) schema.keywords = keywords.join(", ");
  const trail = [{ "@type": "ListItem", position: 1, name: l.en ? "Home" : "الرئيسية", item: `${PUBLIC_ORIGIN}/` }];
  if (section && sectionLabel) trail.push({ "@type": "ListItem", position: 2, name: sectionLabel, item: `${PUBLIC_ORIGIN}/section/${section.slug}` });
  trail.push({ "@type": "ListItem", position: trail.length + 1, name: title, item: canonical });
  schema.breadcrumb = { "@type": "BreadcrumbList", itemListElement: trail };
  const correction = text(article.correction_note, 4000);
  const { lead, details } = splitLead(summary);
  const readingSummary = text(article.ai_summary, 1200), impact = text(article.ai_reader_impact, 900), watch = text(article.ai_watch_next, 900);
  const whyAr = text(article.ten_why_it_matters_ar, 1200), whyEn = text(article.ten_why_it_matters_en, 1200);
  const nextAr = text(article.ten_what_next_ar, 1200), nextEn = text(article.ten_what_next_en, 1200);
  const why = l.en ? whyEn : whyAr, next = l.en ? nextEn : nextAr;
  const bilingual = (ar, en) => `${ar ? `<p dir="auto" lang="ar" data-lang-text="ar"${l.en && en ? " hidden" : ""}>${escapeHTML(ar)}</p>` : ""}${en ? `<p dir="auto" lang="en" data-lang-text="en"${l.en || !ar ? "" : " hidden"}>${escapeHTML(en)}</p>` : ""}`;
  const verificationNote = text(article.verification_note, 4000), verificationNoteEn = text(article.verification_note_en, 4000);
  const verificationNoteMarkup = (extra = "") => (verificationNote || verificationNoteEn) ? `<div class="pn-verification-note"${extra}><h3>${l.en ? "Verification note" : "ملاحظة التحقق"}</h3>${bilingual(verificationNote, verificationNoteEn)}</div>` : "";
  const paragraphs = (/** @type {string} */ value) => {
    const blocks = [];
    let list = [];
    const flush = () => { if (list.length) blocks.push(`<ul>${list.join("")}</ul>`); list = []; };
    for (const row of value.split("\n")) {
      const line = row.trim();
      if (!line) continue;
      const item = line.match(/^[•●▪]\s+(.+)$/u);
      if (item) { list.push(`<li dir="auto">${escapeHTML(item[1])}</li>`); continue; }
      flush();
      const heading = line.match(/^#{2,4}\s+(.+)$/u);
      blocks.push(heading ? `<h3 dir="auto">${escapeHTML(heading[1])}</h3>` : `<p dir="auto">${escapeHTML(line)}</p>`);
    }
    flush();
    return blocks.join("");
  };
  const reportedCountry = text(article.event_country, 120);
  const eventCountry = /^(?:دولي|غير محدد|unknown|international|world)$/iu.test(reportedCountry) ? "" : reportedCountry;
  const shareUrl = encodeURIComponent(canonical);
  const shareTitle = encodeURIComponent(title);
  const shareCaption = encodeURIComponent(`${title} — ${description}`);
  const socialShare = `<div class="public-news-social" aria-label="${l.en ? "Share on social networks" : "مشاركة عبر الشبكات"}"><a href="https://wa.me/?text=${shareCaption}%20${shareUrl}" target="_blank" rel="noopener noreferrer">WhatsApp</a><a href="https://twitter.com/intent/tweet?text=${shareTitle}&url=${shareUrl}" target="_blank" rel="noopener noreferrer">X</a><a href="https://t.me/share/url?url=${shareUrl}&text=${shareTitle}" target="_blank" rel="noopener noreferrer">Telegram</a></div>`;
  const breadcrumb = section
    ? `<a href="/news/">${l.news}</a> / <a href="/section/${section.slug}"><span data-breadcrumb-section>${escapeHTML(sectionLabel)}</span></a>`
    : sectionLabel
      ? `<a href="/news/">${l.news}</a> / <span data-breadcrumb-section>${escapeHTML(sectionLabel)}</span>`
      : `<a href="/news/">${l.news}</a>`;
  // A reader who arrives in Arabic must be able to reach the English edition of the
  // same story, but only when a reviewed translation actually exists; otherwise the
  // link would send them to a refusal.
  // A reviewed English edition is the only thing that earns an English URL: it
  // is what a reader following the hreflang alternate would actually get, and
  // declaring one for a story without it would advertise a page that only has
  // Arabic chrome.
  const hasEnglishEdition = Boolean(trust && trust.reviewed_translation && text(trust.reviewed_translation.title, 500));
  const englishEdition = lang !== "en" && hasEnglishEdition
    ? `<a class="public-news-edition-link" href="/en/${encodeURIComponent(article.id)}" lang="en" hreflang="en">English</a>`
    : "";
  // A cold reader arriving from a link needs the way into the running story,
  // not only this one story: name the event file the headline belongs to.
  const dossier = matchDossier(article, DOSSIERS);
  const followFile = dossier
    ? `<p class="public-news-follow-file"><a href="/dossier/${encodeURIComponent(dossier.slug)}.html">${l.en ? "Follow this event file" : `تابع ملف ${escapeHTML(dossier.shortTitle)}`}</a></p>`
    : "";
  const body = `<nav class="public-news-breadcrumb" aria-label="${l.en ? "Breadcrumb" : "مسار الصفحة"}">${breadcrumb}${englishEdition}</nav>
<article data-public-article data-audience-article data-article-id="${article.id}" data-source-language="${escapeHTML(language(article.lang || article.source_language))}" data-category="${escapeHTML(text(article.category, 120))}" data-share-title="${escapeHTML(title)}" data-share-text="${escapeHTML(description)}" data-share-source="${escapeHTML(original.name)}" data-share-image="${escapeHTML(image)}" data-share-url="${canonical}">
<p class="public-news-kicker">${typeBadge(article, lang)}<span data-kicker-label data-kicker-country="${escapeHTML(eventCountry)}">${escapeHTML([sectionLabel, eventCountry].filter(Boolean).join(" · "))}</span></p>
<h1>${escapeHTML(title)}</h1><div class="public-news-meta"><span>${l.published}: <time datetime="${article.published_at}" title="${escapeHTML(dateLabel(article.published_at, lang))}">${escapeHTML(relativeLabel(article.published_at, lang, now))}</time></span>${by.length ? `<span>${l.author}: ${escapeHTML(by.join(" · "))}</span>` : ""}${original.name && !isOriginal ? `<span>${l.source}: ${escapeHTML(original.name)}</span>` : ""}${updated !== article.published_at ? `<span>${l.en ? "Updated" : "آخر تحديث"}: ${escapeHTML(dateLabel(updated, lang))}</span>` : ""}</div>
<section class="pn-reading-step" data-reader-step="event"><h2>${l.event}</h2><div class="public-news-summary" data-reading-lead>${paragraphs(lead)}</div><p data-reading-missing${lead ? " hidden" : ""}>${l.noSummary}</p></section>
<section class="pn-reading-step" data-reader-step="known"><h2>${l.known}</h2>${trustSummary(article, trust, lang, now)}${verificationNoteMarkup(" data-verification-note")}
${followFile}
${correction ? `<aside class="public-news-correction" role="note"><h3>${l.correction}</h3><p>${escapeHTML(correction)}</p>${iso(article.corrected_at) ? `<time datetime="${escapeHTML(iso(article.corrected_at))}">${escapeHTML(dateLabel(article.corrected_at, lang))}</time>` : ""}</aside>` : ""}</section>
${whyAr || whyEn ? `<section class="pn-reading-step pn-reading-context" data-reader-step="why"><h2>${l.why}</h2>${bilingual(whyAr, whyEn)}</section>` : ""}
${nextAr || nextEn ? `<section class="pn-reading-step pn-reading-context" data-reader-step="next"><h2>${l.next}</h2>${bilingual(nextAr, nextEn)}</section>` : ""}
${impact && !whyAr && !whyEn ? `<section class="pn-reading-step pn-reading-context" data-reader-step="impact"><h2>${l.impact}</h2><p dir="auto">${escapeHTML(impact)}</p><small data-ai-notice>${l.aiNotice}</small></section>` : ""}
${watch && !nextAr && !nextEn ? `<section class="pn-reading-step pn-reading-context" data-reader-step="watch"><h2>${l.watch}</h2><p dir="auto">${escapeHTML(watch)}</p><small data-ai-notice>${l.aiNotice}</small></section>` : ""}
<section class="pn-reading-step public-news-source" data-reader-step="source" data-primary-source="${isOriginal}"><h2>${l.sourceQuestion}</h2>${originalSources.length ? `<ul class="pn-source-list">${originalSources.map(item => `<li><a href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.name)} ↗</a></li>`).join("")}</ul>` : `<p data-source-missing>${l.missing}</p>`}</section>
<section class="pn-reading-step" data-reader-step="details"><h2>${l.details}</h2>
<div class="public-news-summary" data-reading-body>${paragraphs(details)}</div>
${image ? `<figure class="public-news-image"><img src="${escapeHTML(image)}" alt="${escapeHTML(title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">${text(article.image_credit, 600) ? `<figcaption class="pn-image-credit"><span data-i18n-ar="الصورة: " data-i18n-en="Image: ">${l.en ? "Image: " : "الصورة: "}</span>${escapeHTML(text(article.image_credit, 600))}</figcaption>` : ""}</figure>` : ""}
${readingSummary ? `<aside class="pn-reading-context"><h3 data-ai-reading>${l.reading}</h3><p dir="auto">${escapeHTML(readingSummary)}</p><small data-ai-notice>${l.aiNotice}</small></aside>` : ""}
<p class="public-news-disclosure">${isOriginal ? (l.en ? "Published by the WRLDLINE newsroom." : "نشرته هيئة تحرير WRLDLINE.") : l.disclosure}</p>
<details class="pn-reading-evidence"><summary>${l.en ? "Verification record and references" : "سجل التحقق وروابط الأدلة"}</summary>${verificationNoteMarkup()}${originalSources.length ? `<ul class="pn-source-list">${originalSources.map(item => `<li><a href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.name)} ↗</a></li>`).join("")}</ul>` : ""}<div id="articleTrust" data-article-id="${article.id}"></div><noscript><p>${l.en ? "See the original source above for the documents and links available without JavaScript." : "راجع المصدر أعلاه للاطلاع على الروابط والوثائق المتاحة دون جافاسكريبت."}</p></noscript></details></section>
<div class="public-news-actions"><button type="button" id="publicNewsShare">${l.share}</button><button type="button" id="publicNewsCopy">${l.copy}</button><a href="${canonical}">${l.en ? "Permanent article link" : "الرابط الدائم للخبر"}</a></div>${socialShare}<span class="public-news-status" id="publicNewsStatus" role="status" aria-live="polite"></span><section class="pn-feedback" data-article-feedback data-feedback-article="${escapeHTML(article.id)}"><p class="pn-feedback-q" id="pnFeedbackQ" data-i18n-ar="هل أفادك هذا الخبر؟" data-i18n-en="Did this article help you?">${l.en ? "Did this article help you?" : "هل أفادك هذا الخبر؟"}</p><div class="pn-feedback-btns" role="group" aria-labelledby="pnFeedbackQ"><button type="button" class="pn-feedback-btn" data-feedback-vote="useful" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 22V11l4-8a2.4 2.4 0 0 1 2.3 3l-.8 4H19a2 2 0 0 1 2 2.4l-1.2 6A2 2 0 0 1 17.8 20H7Z"/><path d="M7 11H4v11h3"/></svg><span data-i18n-ar="أفادني" data-i18n-en="Yes">${l.en ? "Yes" : "أفادني"}</span></button><button type="button" class="pn-feedback-btn" data-feedback-vote="not_useful" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2v11l-4 8a2.4 2.4 0 0 1-2.3-3l.8-4H5a2 2 0 0 1-2-2.4l1.2-6A2 2 0 0 1 6.2 4H17Z"/><path d="M17 13h3V2h-3"/></svg><span data-i18n-ar="لم يفدني" data-i18n-en="Not really">${l.en ? "Not really" : "لم يفدني"}</span></button></div><p class="pn-feedback-thanks" data-feedback-thanks role="status" aria-live="polite" hidden data-i18n-ar="شكراً، سُجّل رأيك." data-i18n-en="Thanks, your answer is recorded.">${l.en ? "Thanks, your answer is recorded." : "شكراً، سُجّل رأيك."}</p></section>
<noscript><p class="public-news-disclosure">${l.en ? "This published summary and source link are available without JavaScript." : "الملخص المنشور ورابط المصدر متاحان دون جافاسكريبت."}</p></noscript></article>
${relatedBlock(related, lang)}`;
  return htmlResponse({ title: `${title} | WRLDLINE NEWS`, description, canonical, alternatesFor: hasEnglishEdition ? articleURL(article.id) : "", lang, image, body, schema, enhance: true, currentPath: section ? `/section/${section.slug}` : "" });
}

/** @param {PublicArticle} article @param {string} lang @param {Date} now */
function feedItem(article, lang, now) {
  const s = source(article), originalLang = language(article.source_language || article.lang);
  const section = sectionOf(article);
  const sectionLabel = section ? section.ar : "";
  const excerpt = text(article.summary).replace(/^[ \t]*(?:#{2,4}|[•●▪])[ \t]+/gmu, "").replace(/\s+/gu, " ").trim().slice(0, 220);
  // The hash carries the reader's edition preference to the article page; it is
  // never sent to the server, so it cannot affect canonicalisation.
  const link = articleURL(article.id) + (lang === "en" ? "#lang=en" : "");
  return `<li class="pn-card"><article data-site-editor-row="${escapeHTML(article.id)}"><p class="pn-card-top">${typeBadge(article, lang)}${sectionLabel ? `<a class="pn-card-section" href="/section/${section.slug}">${escapeHTML(sectionLabel)}</a>` : ""}</p><h2><a href="${link}" lang="${originalLang}" dir="auto">${escapeHTML(text(article.title, 1000) || labels(lang).news)}</a></h2><p class="pn-card-summary" lang="${originalLang}" dir="auto">${escapeHTML(excerpt)}</p><p class="pn-card-meta"><span>${escapeHTML(s.name || (lang === "en" ? "Source unavailable" : "المصدر غير متاح"))}</span><time datetime="${article.published_at}" title="${escapeHTML(dateLabel(article.published_at, lang))}">${escapeHTML(relativeLabel(article.published_at, lang, now))}</time></p></article></li>`;
}

/** @param {PublicArticle[]} articles @param {number} page @param {string} lang @param {string} lane @param {Date} now */
function renderIndex(articles, page, lang, lane, now) {
  const shown = articles.slice(0, 50);
  const l = labels(lang);
  /** @param {number} p @param {string} edition @param {string} targetLane */
  function pageURL(p, edition, targetLane) {
    const query = new URLSearchParams();
    if (p > 1) query.set("page", String(p));
    if (edition !== "ar") query.set("lang", edition);
    if (targetLane !== "all") query.set("lane", targetLane);
    const qs = query.toString();
    return "/news/" + (qs ? `?${qs}` : "");
  }
  // The Arabic edition is canonical for a given page and lane; ?lang=en is a
  // reading edition of the same stories, not a separate document.
  const canonical = `${PUBLIC_ORIGIN}${pageURL(page, "ar", lane)}`;
  const description = l.en
    ? "Browse published WRLDLINE news. Every story passes a publication gate on language, source standing, topic and a supported regional link before it appears."
    : "تصفّح الأخبار المنشورة في WRLDLINE. لا يظهر أي خبر قبل أن يجتاز بوابة نشر تتحقق من اللغة ومكانة المصدر والموضوع وصلته المدعومة بالمنطقة.";
  const tabs = Object.entries(ARCHIVE_LANES).map(([key, value]) => `<a href="${escapeHTML(pageURL(1, lang === "en" ? "en" : "ar", key))}"${key === lane ? ' aria-current="page"' : ""}>${l.en ? value.en : value.ar}</a>`).join("");
  const body = `<p class="public-news-kicker">WRLDLINE · PUBLIC NEWS</p><h1>${l.news}</h1>
<a class="public-news-edition-link" href="${escapeHTML(pageURL(page, lang === "en" ? "ar" : "en", lane))}" lang="${lang === "en" ? "ar" : "en"}">${l.en ? "العربية" : "English"}</a>
<nav class="pn-tabs" aria-label="${l.en ? "Publication lanes" : "مسارات النشر"}">${tabs}</nav>
<p class="public-news-disclosure">${description}</p>
<ul class="public-news-list pn-card-list">${shown.map(a => feedItem(a, lang, now)).join("")}</ul>
${!shown.length ? `<p class="public-news-summary">${l.en ? "No published news on this page." : "لا توجد أخبار منشورة في هذه الصفحة."}</p>` : ""}
<nav class="public-news-paging" aria-label="${l.en ? "News pages" : "صفحات الأخبار"}">${page > 1 ? `<a href="${escapeHTML(pageURL(page - 1, lang, lane))}">${l.en ? "Previous page" : "الصفحة السابقة"}</a>` : "<span></span>"}${articles.length > 50 ? `<a href="${escapeHTML(pageURL(page + 1, lang, lane))}">${l.en ? "Next page" : "الصفحة التالية"}</a>` : ""}</nav>`;
  return htmlResponse({ title: `${l.news}${page > 1 ? ` · ${page}` : ""} | WRLDLINE NEWS`, description, canonical, alternatesFor: `${PUBLIC_ORIGIN}${pageURL(page, "ar", lane)}`, body, lang, currentPath: "/news/" });
}

/** @param {Record<string, unknown>} section @param {PublicArticle[]} articles @param {string} lang @param {Date} now */
function renderSection(section, articles, lang, now) {
  const l = labels(lang), title = l.en ? section.en : section.ar, intro = l.en ? section.introEn : section.intro;
  const canonical = `${PUBLIC_ORIGIN}/section/${section.slug}`;
  const description = `${intro}`.slice(0, 158);
  const parent = section.parent ? SECTION_BY_KEY.get(section.parent) : null;
  const parentLine = parent
    ? `<p class="pn-section-parent">${l.en ? "Part of" : "ضمن"} <a href="/section/${parent.slug}${l.en ? "?lang=en" : ""}">${escapeHTML(l.en ? parent.en : parent.ar)}</a></p>`
    : "";
  const body = `<p class="public-news-kicker">WRLDLINE · ${l.sections.toUpperCase()}</p>
${parentLine}<h1>${escapeHTML(title)}</h1><p class="pn-section-intro">${escapeHTML(intro)}</p>
<p class="public-news-disclosure">${l.gate}</p>
<ul class="public-news-list pn-card-list">${articles.map(a => feedItem(a, lang, now)).join("")}</ul>
${!articles.length ? `<p class="public-news-summary">${l.emptySection}</p>` : ""}
${section.slug === "rights" ? `<section class="pn-rights-files" aria-labelledby="rightsFilesHeading"><h2 id="rightsFilesHeading">${l.en ? "Rights files and library" : "ملفات ومكتبة الحقوق والحريات"}</h2><p>${l.en ? "Reference case files and the rights guide sit with the news in one place." : "الملفات المرجعية ودليل الحقوق مع أخبار الحقوق في مكان واحد."}</p><nav class="pn-tabs"><a href="/rights-cases/index.html">${l.en ? "Case files" : "ملفات القضايا"}</a><a href="/rights.html#rightsGuides">${l.en ? "Rights guide" : "دليل الحقوق"}</a><a href="/rights.html">${l.en ? "Rights desk" : "مكتب الحقوق والحريات"}</a></nav></section>` : ""}
${section.slug === "economy" ? `<section class="pn-rights-files" aria-labelledby="economyFilesHeading"><h2 id="economyFilesHeading">${l.en ? "Event files on this desk" : "ملفات الأحداث في هذا القسم"}</h2><p>${l.en ? "The energy and shipping files behind this desk's stories." : "ملفات الطاقة والشحن التي تشرح أخبار هذا القسم."}</p><nav class="pn-tabs"><a href="/dossier/hormuz-closure-2026.html">${l.en ? "Hormuz: a closed passage" : "هرمز: ممر مغلق"}</a><a href="/dossier/opec-plus-december-2026.html">${l.en ? "OPEC+ December" : "أوبك+ ديسمبر"}</a><a href="/dossier/qatarenergy-lng-2026.html">${l.en ? "QatarEnergy LNG" : "قطر للطاقة"}</a><a href="/dossier/">${l.en ? "All event files" : "كل ملفات الأحداث"}</a></nav></section>` : ""}
<nav class="public-news-paging" aria-label="${l.more}"><a href="/news/">${l.news}</a><a href="/">${l.home}</a></nav>`;
  return htmlResponse({ title: `${title} | WRLDLINE NEWS`, description, canonical, alternatesFor: canonical, body, lang, currentPath: `/section/${section.slug}` });
}

/* A section page whose feed could not be read. The list is the whole point of
   the page, so rather than a bare error the reader keeps the section's own
   identity, the navigation and a way to try again. Three things are deliberate:
   no stories are rendered, so nothing stale or unchecked is served; the copy
   never claims the section is empty, because we do not know that; and the
   response stays 503 with the same headers, so nothing about the status or
   caching contract changes for crawlers or the edge. */
/** @param {any} section @param {string} lang */
function renderSectionUnavailable(section, lang) {
  const l = labels(lang), title = l.en ? section.en : section.ar, intro = l.en ? section.introEn : section.intro;
  const path = `/section/${section.slug}`, query = l.en ? "?lang=en" : "";
  const body = `<p class="public-news-kicker">WRLDLINE · ${l.sections.toUpperCase()}</p>
<h1>${escapeHTML(title)}</h1><p class="pn-section-intro">${escapeHTML(intro)}</p>
<div class="pn-unavailable" role="alert" data-section-unavailable="1"><p><strong>${l.unavailableTitle}</strong> ${l.unavailableBody}</p></div>
<nav class="public-news-paging" aria-label="${l.retry}"><a href="${escapeHTML(path + query)}">${l.retry}</a> <a href="/news/${query}">${l.news}</a> <a href="/${query}">${l.home}</a></nav>`;
  return htmlResponse({ title: `${title} | WRLDLINE NEWS`, description: `${l.unavailableTitle} ${l.unavailableBody}`, body, lang, noindex: true, currentPath: path }, 503);
}

/** @param {PublicArticle[]} articles @param {Date} now */
function newsSitemap(articles, now) {
  const since = now.getTime() - 48 * 60 * 60 * 1000;
  const recent = articles.filter(a => Date.parse(a.published_at) >= since && Date.parse(a.published_at) <= now.getTime()).slice(0, 1000);
  // The English alternate is declared only where a reviewed English edition
  // exists, the same rule the article head follows. The flag arrives from the
  // sitemap projection; a row without it simply gets no alternate.
  const alternate = a => (a.has_english ? `<xhtml:link rel="alternate" hreflang="en" href="${articleURL(a.id)}?lang=en"/>` : "");
  return xmlResponse(`<urlset ${SITEMAP_NS} xmlns:news="http://www.google.com/schemas/sitemap-news/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${recent.map(a => `<url><loc>${articleURL(a.id)}</loc>${alternate(a)}<news:news><news:publication><news:name>WRLDLINE NEWS</news:name><news:language>${escapeHTML(language(a.lang || a.source_language).split("-")[0])}</news:language></news:publication><news:publication_date>${a.published_at}</news:publication_date><news:title>${escapeHTML(text(a.title, 1000))}</news:title></news:news></url>`).join("")}</urlset>`);
}
/** @param {PublicArticle[]} articles @param {Date} now */
function rss(articles, now) {
  return xmlResponse(`<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>WRLDLINE NEWS</title><link>${PUBLIC_ORIGIN}/news/</link><language>ar</language><description>ملخصات الأخبار المنشورة وروابط مصادرها الأصلية — WRLDLINE NEWS</description><atom:link href="${PUBLIC_ORIGIN}/rss.xml" rel="self" type="application/rss+xml"/>${articles.length ? `<lastBuildDate>${new Date(articles[0].published_at).toUTCString()}</lastBuildDate>` : ""}${articles.map(a => { const s = source(a), section = sectionOf(a); return `<item><title>${escapeHTML(text(a.title, 1000))}</title><link>${articleURL(a.id)}</link><guid isPermaLink="true">${articleURL(a.id)}</guid><description>${escapeHTML(text(a.summary))}</description><pubDate>${new Date(a.published_at).toUTCString()}</pubDate>${section ? `<category>${escapeHTML(section.ar)}</category>` : ""}${s.url ? `<source url="${escapeHTML(s.url)}">${escapeHTML(s.name || new URL(s.url).hostname)}</source>` : ""}</item>`; }).join("")}</channel></rss>`, "application/rss+xml");
}
/** @param {PublicArticle[]} articles @param {Date} now */
function atom(articles, now) {
  const latest = articles.map(a => modified(a, now)).sort().at(-1) || now.toISOString();
  return xmlResponse(`<feed xmlns="http://www.w3.org/2005/Atom"><id>${PUBLIC_ORIGIN}/atom.xml</id><title>WRLDLINE NEWS</title><subtitle>ملخصات الأخبار المنشورة</subtitle><updated>${latest}</updated><author><name>WRLDLINE NEWS</name><uri>${PUBLIC_ORIGIN}</uri></author><link href="${PUBLIC_ORIGIN}/atom.xml" rel="self" type="application/atom+xml"/><link href="${PUBLIC_ORIGIN}/news/" rel="alternate"/>${articles.map(a => { const s = source(a), by = authors(a.author); return `<entry><id>${articleURL(a.id)}</id><title type="text">${escapeHTML(text(a.title, 1000))}</title><link href="${articleURL(a.id)}" rel="alternate"/><published>${a.published_at}</published><updated>${modified(a, now)}</updated><summary type="text">${escapeHTML(text(a.summary))}</summary>${by.map(name => `<author><name>${escapeHTML(name)}</name></author>`).join("")}${s.name ? `<contributor><name>${escapeHTML(s.name)}</name></contributor>` : ""}${s.url ? `<link href="${escapeHTML(s.url)}" rel="related" title="Original source"/>` : ""}</entry>`; }).join("")}</feed>`, "application/atom+xml");
}

/* Routes this Worker owns on the production host. Every other path is proxied
   to the origin (GitHub Pages) untouched, so the Worker can never shadow a
   static page — see tests/deploy-config.test.js. */
export const OWNED_ROUTES = [
  "/news",
  "/news/*",
  "/section/*",
  "/news-sitemap.xml*",
  "/article-sitemap*",
  "/rss.xml*",
  "/atom.xml*",
  "/en/*",
  "/__version"
];

/* The deployment identity is injected by the deploy workflow as plain vars
   (`--var GIT_COMMIT:<sha> --var DEPLOYED_AT:<iso>`). Nothing is guessed: an
   unconfigured deploy reports "unknown" instead of borrowing a commit it was
   not built from. */
/** @param {WorkerEnv} env @param {Date} [now] */
export function deploymentInfo(env = {}, now = new Date()) {
  const rawCommit = text(env.GIT_COMMIT, 64).toLowerCase();
  const commit = /^[0-9a-f]{7,40}$/.test(rawCommit) ? rawCommit : "unknown";
  const deployedAt = iso(env.DEPLOYED_AT) || "unknown";
  const environment = text(env.ENVIRONMENT, 40).toLowerCase() || "unknown";
  return {
    service: text(env.WORKER_SERVICE, 80) || "wrldline-public",
    environment,
    commit,
    deployed_at: deployedAt,
    reported_at: now.toISOString(),
    routes: OWNED_ROUTES.slice()
  };
}

/** @param {Request} request @param {WorkerEnv} env */
function versionResponse(request, env) {
  const info = deploymentInfo(env);
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex",
    "X-Wrldline-Commit": info.commit,
    "X-Wrldline-Environment": info.environment,
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*"
  };
  return new Response(request.method === "HEAD" ? null : JSON.stringify(info, null, 2), { status: 200, headers });
}


// ---- Homepage picks -------------------------------------------------------
// index.html carries a five-story picks block. It is the only news content a
// renderer without JavaScript sees, so it must never be days old. On a
// homepage request the Worker fills that block from the newest WRLDLINE
// originals with a short cache, and leaves the block untouched when the
// newsroom has curated it by hand (data-curated="true").
const HOME_PICKS_START = "<!-- FRONT_PAGE_START -->";
const HOME_PICKS_END = "<!-- FRONT_PAGE_END -->";
const HOME_PICKS_TTL_MS = 5 * 60 * 1000;
const HOME_PICKS_COUNT = 5;
const HOME_CATEGORY = {
  politics: ["سياسة", "Politics"], economy: ["اقتصاد", "Economy"], security: ["أمن ودفاع", "Security and defence"],
  tech: ["تقنية", "Technology"], sports: ["رياضة", "Sport"], culture: ["ثقافة", "Culture"],
  rights: ["الحقوق والحريات", "Rights and freedoms"], health: ["صحة", "Health"], science: ["علوم", "Science"],
  environment: ["بيئة", "Environment"], society: ["مجتمع", "Society"], world: ["عالم", "World"]
};
let homePicksCache = { at: 0, markup: "" };

/** @param {string} ar @param {string} en */
function picksPair(ar, en) {
  const left = `<span lang="ar">${escapeHTML(ar)}</span>`;
  return en ? `${left}<span lang="en">${escapeHTML(en)}</span>` : left;
}
/** @param {unknown} value */
function picksSummary(value) {
  const raw = text(value, 2000).replace(/\s+/g, " ");
  if (!raw) return "";
  if (raw.length <= 320) return raw;
  const sentences = raw.match(/[^.!?…]+[.!?…]+(?=\s|$)/g) || [];
  let out = "";
  for (const sentence of sentences) {
    const candidate = (out + " " + sentence).trim();
    if (out && candidate.length > 320) break;
    out = candidate;
  }
  return out || raw.slice(0, 317).replace(/[\s،,]+$/, "") + "…";
}
/** @param {any} row */
function picksEnglish(row) {
  const editions = Array.isArray(row?.article_translations) ? row.article_translations : [];
  const en = editions.find(entry => entry && entry.lang === "en" && text(entry.title));
  if (!en) return null;
  return { title: text(en.title, 300), summary: text(en.summary || en.ai_summary, 4000) };
}
/** @param {any} row @param {boolean} lead */
function renderPickCard(row, lead) {
  const [arCat, enCat] = HOME_CATEGORY[text(row.category, 40).toLowerCase()] || ["أخبار", "News"];
  const en = picksEnglish(row);
  const title = text(row.title, 300);
  const summary = picksSummary(row.ai_summary || row.summary);
  const classes = `front-pick front-pick--original${lead ? " front-pick--lead" : ""}`;
  return `    <li class="${classes}">
      <a class="front-pick-link" href="/news/${escapeHTML(text(row.id, 64).toLowerCase())}" data-article-edition-link>
        <span class="front-pick-meta"><span class="front-pick-type">${picksPair("تقرير WRLDLINE الأصلي", "WRLDLINE original reporting")}</span><span>${picksPair(arCat, enCat)}</span></span>
        <h3>${picksPair(title, en ? en.title : "")}</h3>
        <p>${picksPair(summary, en ? picksSummary(en.summary) : "")}</p>
        <span class="front-pick-foot"><span>${picksPair("WRLDLINE NEWS", "WRLDLINE NEWS")}</span><span class="front-pick-cta">${picksPair("اقرأ القصة", "Read the story")} <span aria-hidden="true">↗</span><span class="front-pick-original-lang"></span></span></span>
      </a>
    </li>`;
}
/** @param {any[]} rows @param {string} editionDate */
function renderPicksBlock(rows, editionDate) {
  const cards = rows.map((row, index) => renderPickCard(row, index === 0)).join("\n");
  return `<section id="heroLayout" class="front-edition" aria-labelledby="frontEditionTitle" data-language-managed data-front-picks="live">
  <div class="front-edition-masthead">
    <div><h2 id="frontEditionTitle">${picksPair("اختيار المحرر", "Editor’s picks")}</h2>
      <p>${picksPair("خمس قصص رتّبتها غرفة الأخبار حسب الأهمية.", "Five stories selected and ordered by the newsroom.")}</p></div>
    <div class="front-edition-index"><a href="/dossier/">${picksPair("كل ملفات الأحداث", "All event dossiers")} <span aria-hidden="true">↗</span></a>
    <span>${picksPair("تاريخ الاختيار", "Edition date")} <time datetime="${escapeHTML(editionDate)}" dir="ltr">${escapeHTML(editionDate)}</time></span></div>
  </div>
  <ol class="front-edition-grid">
${cards}
  </ol>
</section>`;
}
/** Test hook: forget the cached homepage picks. */
export function resetHomePicksCache() { homePicksCache = { at: 0, markup: "" }; }
/** @param {string} block @param {Date} clock */
function homeEditionIsStale(block, clock) {
  const stamped = block.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})"/i);
  if (!stamped) return true;
  const edition = Date.parse(`${stamped[1]}T00:00:00Z`);
  if (!Number.isFinite(edition)) return true;
  return clock.getTime() - edition > 24 * 60 * 60 * 1000;
}
/** @param {WorkerEnv} env @param {typeof fetch} fetchImpl @param {Date} clock */
async function homePicksMarkup(env, fetchImpl, clock) {
  if (Date.now() - homePicksCache.at < HOME_PICKS_TTL_MS && homePicksCache.markup) return homePicksCache.markup;
  const base = safeURL(env?.SUPABASE_URL);
  if (!base || !env?.SUPABASE_ANON_KEY) return homePicksCache.markup || "";
  try {
    const response = await fetchImpl(`${new URL(base).origin}/rest/v1/rpc/public_home_news_recent_v3`, {
      method: "POST",
      headers: { apikey: env.SUPABASE_ANON_KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ p_limit: 40, p_before: clock.toISOString(), p_since: null, p_offset: 0, p_newsdata_only: false }),
      signal: AbortSignal.timeout(6000), redirect: "manual"
    });
    if (!response.ok) return homePicksCache.markup || "";
    const rows = await response.json();
    const usable = (Array.isArray(rows) ? rows : []).filter(row => row && text(row.id) && text(row.title) && text(row.ai_summary || row.summary));
    if (usable.length < HOME_PICKS_COUNT) return homePicksCache.markup || "";
    const markup = renderPicksBlock(usable.slice(0, HOME_PICKS_COUNT), clock.toISOString().slice(0, 10));
    homePicksCache = { at: Date.now(), markup };
    return markup;
  } catch (error) {
    console.warn(JSON.stringify({ event: "home_picks_failure", message: String((error && error.message) || error) }));
    return homePicksCache.markup || "";
  }
}

/** @param {{fetchImpl?: typeof fetch, now?: () => Date}} [options] */
export function createWorker({ fetchImpl = globalThis.fetch.bind(globalThis), now = () => new Date() } = {}) {
  return {
  /** @param {Request} request @param {WorkerEnv} env */
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname;
    // Version reporting is answered from configuration only: no database call,
    // no cache, no session, so it stays truthful even during a backend outage.
    if (path === "/__version" || path === "/__version.json") {
      if (!["GET", "HEAD"].includes(request.method)) return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD", "Cache-Control": "no-store" } });
      return versionResponse(request, env);
    }
    // English reading permalink. /en/<uuid> is the clean form of the by-id page;
    // only that exact shape is rewritten, and every other /en/ path is proxied to
    // the origin untouched, so no static page is shadowed.
    const englishId = path.match(/^\/en\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i);
    if (englishId) {
      if (!["GET", "HEAD"].includes(request.method)) return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
      const target = new URL(request.url);
      target.pathname = "/global.html";
      target.search = `?article=${englishId[1].toLowerCase()}`;
      return fetchImpl(new Request(target.toString(), request));
    }
    // The homepage is served by the static origin, but its picks block is
    // filled here from the newest originals so the block is never stale, in a
    // browser or in a renderer that runs no JavaScript.
    if ((path === "/" || path === "/index.html") && request.method === "GET") {
      const origin = await fetchImpl(request);
      if (!origin.ok) return origin;
      const html = await origin.text();
      const start = html.indexOf(HOME_PICKS_START), end = html.indexOf(HOME_PICKS_END);
      if (start < 0 || end < start) return new Response(html, origin);
      const block = html.slice(start + HOME_PICKS_START.length, end);
      // A block the newsroom curated is served as committed, and so is an
      // edition from today: their hand outranks the automatic five. Only an
      // aged edition is replaced.
      if (/data-curated="true"/.test(block) || !homeEditionIsStale(block, now())) return new Response(html, origin);
      const markup = await homePicksMarkup(env, fetchImpl, now());
      if (!markup) return new Response(html, origin);
      const headers = new Headers(origin.headers);
      headers.set("Cache-Control", "public, max-age=60, s-maxage=120");
      headers.set("X-Wrldline-Picks", "live");
      return new Response(html.slice(0, start + HOME_PICKS_START.length) + "\n" + markup + "\n        " + html.slice(end), { status: origin.status, headers });
    }
    const owned = path === "/news" || path.startsWith("/news/") || path.startsWith("/section/") || path.startsWith("/news-sitemap.xml") || path.startsWith("/article-sitemap") || path.startsWith("/rss.xml") || path.startsWith("/atom.xml");
    // Defensive origin preservation if an overbroad Cloudflare route is accidentally installed.
    if (!owned) return fetchImpl(request);
    if (!["GET", "HEAD"].includes(request.method)) return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
    const startedAt = Date.now();
    /** @type {string[]} */
    const rpcTimings = [];
    // One exit point for owned routes: HEAD gets headers only, and every
    // response carries the server-side duration so slow pages can be diagnosed
    // without exposing backend details.
    const finish = /** @param {Response} response */ response => {
      const headers = new Headers(response.headers);
      headers.set("Server-Timing", [`wrldline;dur=${Date.now() - startedAt}`, ...rpcTimings].join(", "));
      // Every generated page names the bundle that produced it, so a reader (or
      // a support ticket) can prove which deploy is live.
      headers.set("X-Wrldline-Commit", deploymentInfo(env).commit);
      return new Response(request.method === "HEAD" ? null : response.body, { status: response.status, headers });
    };
    const clock = now(), deadline = Date.now() + 20000;
    /** @param {string} name @param {Record<string, unknown>} args @param {number} maxRows @param {boolean} [scalar] @returns {Promise<any>} */
    async function rpc(name, args, maxRows, scalar = false, timeoutMs = 8000) {
      const rpcStarted = Date.now();
      try {
        return await rpcCall(name, args, maxRows, scalar, timeoutMs);
      } finally {
        rpcTimings.push(`${name.replace(/^public_/, "")};dur=${Date.now() - rpcStarted}`);
      }
    }
    /** @param {string} name @param {Record<string, unknown>} args @param {number} maxRows @param {boolean} scalar @returns {Promise<any>} */
    async function rpcCall(name, args, maxRows, scalar, timeoutMs = 8000) {
      const base = safeURL(env?.SUPABASE_URL);
      if (!base || !base.startsWith("https://") || !env?.SUPABASE_ANON_KEY) throw new Error("Public backend unconfigured");
      const baseURL = new URL(base);
      if (baseURL.pathname !== "/" || baseURL.search || baseURL.hash) throw new Error("Invalid backend origin");
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error("Backend deadline exceeded");
      const response = await fetchImpl(`${baseURL.origin}/rest/v1/rpc/${name}`, {
        method: "POST", headers: { apikey: env.SUPABASE_ANON_KEY, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(args), signal: AbortSignal.timeout(Math.min(remaining, timeoutMs)), redirect: "manual"
      });
      // Never forward caller cookies or Authorization; publishable sb_* keys use apikey only.
      if (!response.ok) {
        console.warn(JSON.stringify({ event: "public_rpc_failure", rpc: name, status: response.status }));
        throw new Error("Public backend failed");
      }
      if (Number(response.headers.get("content-length") || 0) > 20000000) throw new Error("Projection too large");
      const raw = await response.text();
      if (raw.length > 20000000) throw new Error("Projection too large");
      const rows = JSON.parse(raw);
      if (scalar) {
        if (raw.length > 1500000 || (rows !== null && (typeof rows !== "object" || Array.isArray(rows)))) throw new Error("Invalid trust projection");
        return rows;
      }
      if (!Array.isArray(rows) || rows.length > maxRows) throw new Error("Invalid bounded projection");
      return rows;
    }
/** @param {number} limit @param {string | null} [since] @param {number} [offset] @returns {Promise<PublicArticle[]>} */
    async function recent(limit, since = null, offset = 0) {
      /** @type {Record<string, unknown>[]} */
      const rows = await rpc("public_news_recent", { p_limit: limit, p_before: clock.toISOString(), p_since: since, p_offset: offset }, limit);
      return rows.map(row => projectArticle(row, clock)).filter(/** @returns {a is PublicArticle} */ a => Boolean(a && (!since || a.published_at >= since))).sort((a, b) => b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id));
    }
    // Narrow projection (no full article bodies) so a 50-item page stays small
    // on mobile and the query can use the lane index.
    /** @param {number} limit @param {number} offset @param {string} lane @returns {Promise<PublicArticle[]>} */
    async function listFeed(limit, offset, lane) {
      /** @type {Record<string, unknown>[]} */
      const rows = await rpc("public_news_list", { p_limit: limit, p_before: clock.toISOString(), p_since: null, p_offset: offset, p_lane: lane }, limit);
      return rows.map(row => projectArticle(row, clock)).filter(/** @returns {a is PublicArticle} */ a => Boolean(a)).sort((a, b) => b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id));
    }
    try {
      if (path === "/news") return finish(new Response(null, { status: 308, headers: { Location: `${PUBLIC_ORIGIN}/news/${url.search}`, "Cache-Control": "no-store" } }));

      const sectionMatch = path.match(/^\/section\/([a-z-]{2,30})\/?$/);
      if (sectionMatch) {
        // Slugs readers and other sites already guess or link to. They resolve to
        // the section that actually covers the subject instead of a 404.
        const section = SECTION_BY_SLUG.get(sectionMatch[1]) || SECTION_BY_SLUG.get(SECTION_ALIASES.get(sectionMatch[1]) || "");
        if (!section) return finish(errorPage(404));
        if (path !== `/section/${section.slug}`) return finish(new Response(null, { status: 308, headers: { Location: `${PUBLIC_ORIGIN}/section/${section.slug}`, "Cache-Control": "no-store" } }));
        const lang = url.searchParams.get("lang") === "en" ? "en" : "ar";
        /** @type {Record<string, unknown>[]} */
        // The section feed is the whole page, so it gets more room than the other
        // calls and one retry: a slow first read from the edge otherwise turns a
        // section that answers 200 into a retry page. Two attempts, each bounded by
        // the request deadline, still fail a real outage.
        // The world section is a lane, not a category: no article is filed under
        // the 'world' category, so the category feed would always be empty while
        // the lane that holds that material is full. Every other section keeps
        // reading its own category.
        /** @type {PublicArticle[]} */
        let articles;
        if (section.key === "world") {
          try {
            articles = await listFeed(30, 0, "world");
          } catch (error) {
            console.warn(JSON.stringify({ event: "public_section_unavailable", section: section.slug, attempt: 1, reason: error instanceof Error ? error.message : "unknown" }));
            return finish(renderSectionUnavailable(section, lang));
          }
        } else {
          let rows;
          for (let attempt = 1; attempt <= 2; attempt += 1) {
            try {
              rows = await rpc("public_section_feed", { p_category: section.key, p_limit: 30, p_before: clock.toISOString(), p_offset: 0 }, 30, false, 10000);
              break;
            } catch (error) {
              console.warn(JSON.stringify({ event: "public_section_unavailable", section: section.slug, attempt, reason: error instanceof Error ? error.message : "unknown" }));
              if (attempt === 2) return finish(renderSectionUnavailable(section, lang));
            }
          }
          articles = rows.map(row => projectArticle(row, clock)).filter(/** @returns {a is PublicArticle} */ a => Boolean(a)).sort((a, b) => b.published_at.localeCompare(a.published_at) || a.id.localeCompare(b.id));
        }
        return finish(renderSection(section, articles, lang, clock));
      }

      if (path === "/news/") {
        const value = url.searchParams.get("page") || "1";
        if (!/^[1-9]\d{0,5}$/.test(value) || Number(value) > 50000) return finish(errorPage(404));
        const laneParam = url.searchParams.get("lane") || "all";
        if (!Object.hasOwn(ARCHIVE_LANES, laneParam)) return finish(errorPage(404));
        const page = Number(value), lang = url.searchParams.get("lang") === "en" ? "en" : "ar";
        const articles = await listFeed(51, (page - 1) * 50, laneParam);
        if (page > 1 && !articles.length) return finish(errorPage(404));
        return finish(renderIndex(articles, page, lang, laneParam, clock));
      }

      if (path.startsWith("/news/")) {
        const match = path.match(/^\/news\/([^/]+)(\/?)$/);
        if (!match || !UUID.test(match[1])) return finish(errorPage(404));
        const id = match[1].toLowerCase();
        const rows = await rpc("public_news_article", { p_id: id }, 1);
        const article = rows.length ? projectArticle(rows[0], clock) : null;
        if (!article || article.id !== id) return finish(errorPage(404));
        // A withdrawn story must stop being indexable and stop being served.
        if (article.audience_lane === "excluded" || article.audience_lane === "leisure") return finish(errorPage(410));
        // A reader can ask for the English edition with a lone ?lang=en; that
        // one parameter is honored rather than redirected away. Every other
        // query string, a trailing slash and a case-mismatched id still go to
        // the clean canonical, and ?lang=ar is the canonical itself.
        const asked = url.searchParams.get("lang");
        const onlyLang = [...url.searchParams.keys()].length === 1 && (asked === "en" || asked === "ar");
        if (match[2] || match[1] !== id || (url.search && !onlyLang) || (onlyLang && asked === "ar")) return finish(new Response(null, { status: 308, headers: { Location: articleURL(id), "Cache-Control": "no-store" } }));
        const readerLang = asked === "en" ? "en" : "";
        // The three optional panels are independent: fetch them together so the
        // reader waits once, not three times. Each may fail without taking the
        // published summary down with it.
        const trustPromise = env.PUBLIC_TRUST_ENABLED === "true"
          ? rpc("get_public_article_trust", { p_article_id: id, p_lang: readerLang || language(article.lang) }, 1, true).catch(() => null)
          : Promise.resolve(null);
        const intelligencePromise = rpc("public_news_article_intelligence", { p_id: id }, 1)
          .then(/** @param {Record<string, unknown>[]} rows */ rows => (rows[0] && rows[0].id === id ? rows[0] : null))
          .catch(() => null);
        const relatedPromise = rpc("public_related_articles", { p_id: id, p_limit: 8 }, 8)
          .then(/** @param {Record<string, unknown>[]} rows */ rows => rows.map(row => projectArticle(row, clock)).filter(/** @returns {a is PublicArticle} */ a => Boolean(a && a.id !== id)))
          .catch(() => []);
        const [trust, intelligence, related] = await Promise.all([trustPromise, intelligencePromise, relatedPromise]);
        return finish(renderArticle(intelligence ? { ...article, ...intelligence } : article, clock, trust, topicRelated(article, related), readerLang));
      }
      if (path === "/news-sitemap.xml") {
        // Dedicated projection: 1000 identifiers without article bodies. Asking
        // public_news_recent for 1000 full rows used to exceed the statement
        // timeout and returned 503 to crawlers.
        /** @type {Record<string, unknown>[]} */
        const rows = await rpc("public_news_sitemap_recent", { p_hours: 48, p_limit: 1000 }, 1000);
        const recentArticles = rows.map(row => projectArticle(row, clock)).filter(/** @returns {a is PublicArticle} */ a => Boolean(a));
        return finish(newsSitemap(recentArticles, clock));
      }
      if (path === "/rss.xml" || path === "/atom.xml") {
        const articles = await recent(100, new Date(clock.getTime() - 7 * 86400000).toISOString());
        return finish(path === "/rss.xml" ? rss(articles, clock) : atom(articles, clock));
      }
      if (path === "/article-sitemap.xml") {
        const pages = [];
        for (let offset = 0; offset <= MAX_INDEX_PAGES; offset += 1000) {
          const chunk = await rpc("public_news_sitemap_index", { p_page: null, p_offset: offset }, 1000);
          for (const row of chunk) {
            const page = Number(row.page);
            if (!Number.isInteger(page) || page !== pages.length + 1 || page > MAX_INDEX_PAGES || (page === 1 ? row.after_id !== null : !UUID.test(row.after_id || ""))) throw new Error("Invalid sitemap index");
            pages.push({ page });
          }
          if (chunk.length < 1000) break;
        }
        return finish(xmlResponse(`<sitemapindex ${SITEMAP_NS}>${pages.map(p => `<sitemap><loc>${PUBLIC_ORIGIN}/article-sitemap-${p.page}.xml</loc></sitemap>`).join("")}</sitemapindex>`));
      }
      const pageMatch = path.match(/^\/article-sitemap-([1-9]\d{0,4})\.xml$/);
      if (!pageMatch || Number(pageMatch[1]) > MAX_INDEX_PAGES) return finish(errorPage(404));
      const page = Number(pageMatch[1]);
      const boundaries = await rpc("public_news_sitemap_index", { p_page: page, p_offset: 0 }, 1);
      if (!boundaries.length) return finish(errorPage(404));
      const boundary = boundaries[0];
      if (Number(boundary.page) !== page || (page === 1 ? boundary.after_id !== null : !UUID.test(boundary.after_id || ""))) throw new Error("Invalid sitemap boundary");
      /** @type {Record<string, unknown>[]} */
      const projection = await rpc("public_news_sitemap", { p_after: boundary.after_id }, 1000);
      const rows = projection.map(row => sitemapRow(row, clock));
      for (let i = 0; i < rows.length; i++) if ((i && rows[i].id <= rows[i - 1].id) || (boundary.after_id && rows[i].id <= boundary.after_id.toLowerCase())) throw new Error("Unordered sitemap projection");
      return finish(xmlResponse(`<urlset ${SITEMAP_NS}>${rows.map(row => `<url><loc>${articleURL(row.id)}</loc><lastmod>${modified(row, clock)}</lastmod></url>`).join("")}</urlset>`));
    } catch (error) {
      const safeReasons = ["Public backend unconfigured", "Invalid backend origin", "Backend deadline exceeded", "Public backend failed", "Projection too large", "Invalid trust projection", "Invalid bounded projection", "Invalid public projection", "Invalid sitemap index", "Invalid sitemap boundary", "Unordered sitemap projection"];
      const reason = error instanceof Error && safeReasons.includes(error.message) ? error.message : error instanceof Error ? error.name : "Unknown";
      console.warn(JSON.stringify({ event: "public_route_failure", reason }));
      // Backend details, keys and error payloads never enter public HTML or logs.
      return finish(errorPage(503));
    }
  } };
}
export default createWorker();
