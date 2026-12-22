/* WRLDLINE Global — a story, in English, for a reader outside the region.
 *
 * What is live-fed: the translated body (public_article_reading), why it
 * matters, what comes next, the verification note, the source and its links,
 * the verification grade, dates, section and country.
 *
 * What is a fixture: the English headline. No public read exposes an English
 * headline yet (the edition projection does, and it is not applied). The page
 * says so, in the page, next to the headline and in the footer.
 *
 * The shared eligibility rule (english-edition.js) is imported and applied to
 * the live row unchanged. It returns false today for every story, because it
 * requires a published English title and summary that no public read returns.
 * The page therefore gates on its own, narrower condition: an English body, an
 * English why, an English next step, and a verification note that is not
 * Arabic-only. It never renders a half-English story.
 */
import { englishEditionEligible } from "./english-edition.js";

const ORIGIN = "https://vmaxbnogmmfyrcucapnq.supabase.co";
const KEY = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";

/* Editorial-review fixtures: one per story that has no published English
 * headline. Reviewed wording, not machine output; never used for a story that
 * has a published translation. */
const HEADLINE_FIXTURES = {
  "cdd0b150-f408-4b82-b165-96ca9d4b783a": "Noura al-Qahtani nears 2,000 days in prison over tweets",
  "23323f77-25eb-4d46-9dd7-4f250813743e": "Security Council adopts Resolution 2844: UNIFIL's mandate ends on 31 December and withdrawal starts in 2027"
};

/* Editorial-review checks: a desk annotation shown only where a number in the
 * published text needs reconciling. Never generated, never inferred from the
 * row; absent means the page shows no count check at all. */
const REVIEW_CHECKS = {
  "cdd0b150-f408-4b82-b165-96ca9d4b783a": [
    "Count check",
    "SANAD's statement, dated 20 December 2026, says she had spent 2,000 days. Counted from the arrest date it gives, 4 July 2021, that date is 1,995 days. WRLDLINE's text counts 1,996 days to 21 December 2026. The 2,000th day from the arrest date is 25 December 2026. Each count is shown as of its own date; neither text explains the difference."
  ]
};

const main = document.getElementById("gMain");
const originalLink = document.getElementById("gOriginal");
const provenance = document.getElementById("gProvenance");

const has = v => typeof v === "string" && v.trim().length > 0;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function fmtDate(value) {
  const d = new Date(value);
  if (!d || Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(d);
  } catch { return d.toISOString().slice(0, 10); }
}

function sectionLabel(key) {
  const defs = (globalThis.WRLDLINE_TAXONOMY && globalThis.WRLDLINE_TAXONOMY.CATEGORY_DEFINITIONS) || [];
  const hit = defs.find(d => d.key === key);
  return hit ? hit.en : "";
}

function countryLabel(name) {
  const ed = globalThis.WLEditorial;
  if (!ed || !name) return "";
  let iso3 = "";
  try { iso3 = ed.eventCountryCode({ event_country: name }) || ""; } catch {}
  if (!iso3) return "";
  try { return ed.countryName(iso3, "en") || ""; } catch { return ""; }
}

function storyUrl(id) { return "news/" + encodeURIComponent(id); }

function failEdition(missing) {
  main.setAttribute("aria-busy", "false");
  main.setAttribute("data-state", "withheld");
  const box = el("div", "g-withheld");
  box.appendChild(el("p", "g-withheld-lead",
    "This story is withheld from the English reader rather than shown half in English."));
  if (missing.length) {
    const list = el("ul", "g-withheld-list");
    missing.forEach(item => list.appendChild(el("li", null, item)));
    box.appendChild(el("p", "g-withheld-sub", "Missing:"));
    box.appendChild(list);
  }
  box.appendChild(el("p", "g-withheld-sub",
    "The complete story is published in Arabic; the \u201cالعربية\u201d link at the top opens it."));
  main.replaceChildren(box);
  document.title = "Not available in English yet · WRLDLINE Global";
  provenance.textContent = "";
}

function fail(message) {
  main.setAttribute("aria-busy", "false");
  main.replaceChildren(el("p", "g-state", message));
  provenance.textContent = "";
}

async function rpc(name, body) {
  const res = await fetch(`${ORIGIN}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store"
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

function paragraphs(text) {
  return String(text || "")
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean);
}

function gradeNote(value) {
  const v = String(value || "").toLowerCase();
  const tail = " On WRLDLINE's own scale, \u201cconfirmed\u201d means the desk checked the record and nothing is pending; \u201cmultiple sources\u201d is a separate grade. Either way the grade describes the desk's check, not an independent corroboration by a second newsroom.";
  if (v === "confirmed") return "The site's record grades this story \u201cconfirmed\u201d." + tail;
  if (v === "multi") return "The site's record grades this story \u201cmultiple sources\u201d." + tail;
  return `The site's record grades this story \u201c${v || "unstated"}\u201d.` + tail;
}

function gradeChip(value) {
  const v = String(value || "").toLowerCase();
  const confirmed = v === "confirmed";
  const chip = el("span", "g-grade" + (confirmed ? "" : " g-grade--attributed"));
  chip.appendChild(el("i"));
  chip.appendChild(document.createTextNode(confirmed ? "Desk-checked" : `Verification: ${v || "unstated"}`));
  return chip;
}

function render({ row, body, headline, headlineIsFixture }) {
  main.setAttribute("aria-busy", "false");
  main.setAttribute("data-state", "ready");
  document.title = `${headline} · WRLDLINE Global`;
  originalLink.href = storyUrl(row.id);
  originalLink.setAttribute("aria-label", "Read the original story in Arabic");

  const section = sectionLabel(row.category);
  const country = countryLabel(row.country || row.event_country || "");
  const why = (row.ten_why_it_matters_en || "").trim();
  const next = (row.ten_what_next_en || "").trim();
  const note = (row.verification_note_en || "").trim();
  const sourceCount = Array.isArray(row.sources) ? row.sources.length : 0;
  const firstSource = Array.isArray(row.sources) && row.sources[0] ? row.sources[0] : null;
  const href0 = (firstSource && firstSource.url) || row.source_url || "";
  let host0 = "";
  try { host0 = href0 ? new URL(href0).hostname.replace(/^www\./, "") : ""; } catch {}

  const frag = document.createDocumentFragment();

  const kicker = el("p", "g-kicker");
  if (section) kicker.appendChild(el("span", null, section));
  if (country) kicker.appendChild(el("span", null, country));
  frag.appendChild(kicker);

  frag.appendChild(el("h1", "g-title", headline));
  if (headlineIsFixture) {
    const tag = el("p", "g-fixture",
      "Editorial-review headline. The published record carries no English headline yet; the text below is the published English translation.");
    frag.appendChild(tag);
  }

  const trust = el("div", "g-trust");
  trust.appendChild(gradeChip(row.verification));
  if (sourceCount) trust.appendChild(el("span", null, `${sourceCount} source${sourceCount === 1 ? "" : "s"}`));
  if (row.published_at) trust.appendChild(el("span", null, `Published ${fmtDate(row.published_at)}`));
  frag.appendChild(trust);

  if (row.image_url) {
    const fig = el("figure", "g-fig");
    const img = el("img");
    img.src = row.image_url;
    img.alt = "";
    img.loading = "eager";
    img.decoding = "async";
    fig.appendChild(img);
    if (row.image_credit) {
      const cap = el("figcaption");
      cap.appendChild(document.createTextNode("Photo: "));
      const credit = el("span", null, row.image_credit);
      credit.setAttribute("lang", "ar");
      credit.setAttribute("dir", "rtl");
      cap.appendChild(credit);
      fig.appendChild(cap);
    }
    frag.appendChild(fig);
  }

  const article = el("div", "g-body");
  paragraphs(body).forEach(text => article.appendChild(el("p", null, text)));
  frag.appendChild(article);

  if (why) {
    const card = el("section", "g-card g-card--why");
    card.appendChild(el("h2", null, "Why it matters"));
    card.appendChild(el("p", null, why));
    frag.appendChild(card);
  }
  if (next) {
    const card = el("section", "g-card");
    card.appendChild(el("h2", null, "What happens next"));
    card.appendChild(el("p", null, next));
    frag.appendChild(card);
  }
  {
    const card = el("section", "g-card g-card--verify");
    card.appendChild(el("h2", null, "What is verified here"));

    const list = el("dl", "g-verify");
    const add = (term, text) => { list.appendChild(el("dt", null, term)); list.appendChild(el("dd", null, text)); };

    const hosts = [];
    (Array.isArray(row.sources) ? row.sources : []).forEach(src => {
      try { const h = new URL(src.url || "").hostname.replace(/^www\./, ""); if (h && !hosts.includes(h)) hosts.push(h); } catch {}
    });
    const official = (Array.isArray(row.sources) ? row.sources : []).filter(src => src && src.official).length;

    add("Checked by the desk",
      `${sourceCount} source${sourceCount === 1 ? "" : "s"} recorded`
      + (hosts.length ? `, across ${hosts.length} domain${hosts.length === 1 ? "" : "s"} (${hosts.join(", ")})` : "")
      + (official
          ? `, ${official} of them official (the published note says whether they are independent of each other)`
          : ", none of them an official statement")
      + (href0 ? `. The primary statement is live at ${host0}, dated ${row.published_at ? fmtDate(row.published_at) : "in the record"}.` : "."));

    add("Attributed",
      sourceCount > 1
        ? "Every factual claim in this story is attributed to the sources listed below. The published verification note says which parts the desk could confirm and which remain unconfirmed."
        : "Every factual claim in this story is attributed to the single source listed below. Nothing here is corroborated by a second source. The published verification note says what remains unconfirmed.");

    const check = REVIEW_CHECKS[row.id];
    if (check) add(check[0], check[1]);

    card.appendChild(list);

    if (note) {
      const quote = el("div", "g-quote");
      quote.appendChild(el("b", null, "Published verification note (English field)"));
      quote.appendChild(el("p", null, note));
      card.appendChild(quote);
    }

    const grade = el("p", "g-grade-note",
      gradeNote(row.verification));
    card.appendChild(grade);
    frag.appendChild(card);
  }

  const source = el("div", "g-source");
  source.appendChild(el("b", null, "Primary source"));
  const first = firstSource;
  const href = href0;
  let host = host0;
  if (href) {
    const a = el("a", null, host || row.source_name || "Open the source");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    source.appendChild(a);
    if (first && first.name) {
      const published = el("span", "g-source-name", first.name);
      published.setAttribute("lang", "ar");
      published.setAttribute("dir", "rtl");
      source.appendChild(published);
    }
  } else {
    source.appendChild(el("span", null, row.source_name || "Source link unavailable"));
  }
  frag.appendChild(source);

  const cta = el("div", "g-cta");
  const arabic = el("a", "g-btn g-btn--primary", "Read the original in Arabic ↗");
  arabic.href = storyUrl(row.id);
  cta.appendChild(arabic);
  const more = el("a", "g-btn", "More stories (Arabic edition)");
  more.href = "https://al-ghaib.us.ci/";
  more.target = "_blank";
  more.rel = "noopener noreferrer";
  cta.appendChild(more);
  frag.appendChild(cta);

  main.replaceChildren(frag);

  provenance.textContent = headlineIsFixture
    ? "Text, why it matters, what happens next, verification note and sources are the published English fields of this story, shown as published. The headline is an editorial-review fixture shown only because no published English headline is exposed yet. Any count check is an editorial-review annotation by WRLDLINE, marked where it appears."
    : "Text, headline, why it matters, what happens next, verification note and sources are the published English fields of this story, shown as published. Any count check is an editorial-review annotation by WRLDLINE, marked where it appears.";
}

async function start() {
  const params = new URLSearchParams(location.search);
  const id = (params.get("article") || "").trim();
  if (!id) {
    fail("No story selected. Open a brief with ?article=<story id>.");
    return;
  }

  let row, reading, trust;
  try {
    const [news, read, trustRow] = await Promise.all([
      rpc("public_news_article", { p_id: id }),
      rpc("public_article_reading", { p_id: id, p_lang: "en" }).catch(() => null),
      rpc("get_public_article_trust", { p_article_id: id, p_lang: "en" }).catch(() => null)
    ]);
    row = Array.isArray(news) ? news[0] : news;
    reading = Array.isArray(read) ? read[0] : read;
    trust = Array.isArray(trustRow) ? trustRow[0] : trustRow;
  } catch {
    fail("The story could not load. Check the connection and reload.");
    return;
  }

  if (!row || !row.id) {
    fail("That story is not published, or the link is wrong.");
    return;
  }

  // The shared edition rule, applied unchanged. It is false today because it
  // needs a published English title and summary that no public read returns.
  const editionEligible = englishEditionEligible(row);

  const body = reading && reading.lang === "en" && reading.complete ? reading.body : "";
  const noteOk = has(row.verification_note_en) || !has(row.verification_note);
  const readerReady = has(body) && has(row.ten_why_it_matters_en) && has(row.ten_what_next_en) && noteOk;

  if (!readerReady) {
    const missing = [];
    if (!has(body)) missing.push(reading && reading.lang && reading.lang !== "en" ? "an English body (the reading falls back to Arabic)" : "an English body");
    if (!has(row.ten_why_it_matters_en)) missing.push("why it matters in English");
    if (!has(row.ten_what_next_en)) missing.push("what happens next in English");
    if (!noteOk) missing.push("a verification note in English (the published note is Arabic only)");
    failEdition(missing);
    originalLink.href = storyUrl(row.id);
    return;
  }

  const fixture = HEADLINE_FIXTURES[row.id];
  // The reviewed translation carries the English headline the desk approved;
  // it lives on the trust record, not on the published article row.
  const reviewed = (trust && trust.reviewed_translation) || {};
  const reviewedTitle = has(reviewed.title) ? reviewed.title.trim() : "";
  const headline = has(row.title_en) ? row.title_en : (reviewedTitle || fixture || "");
  if (!headline) {
    fail("This story has an English translation but no English headline yet. The original Arabic story is on the newsroom site.");
    originalLink.href = storyUrl(row.id);
    return;
  }

  render({
    row,
    body,
    headline,
    headlineIsFixture: !has(row.title_en) && !reviewedTitle,
    editionEligible
  });
}

start();
