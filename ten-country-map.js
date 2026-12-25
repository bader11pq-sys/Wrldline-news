/* WRLDLINE ten developments: live country pages + real news map.
   Data: rpc/ten_editorial_feed only (edited WRLDLINE NEWS stories, enforced
   in the database and re-checked here). No RSS archive in these surfaces. */
(() => {
  "use strict";
  const API = "https://vmaxbnogmmfyrcucapnq.supabase.co/rest/v1/rpc/ten_editorial_feed";
  const KEY = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  // Capital / centre coordinates (WGS84), documented reference points.
  const PLACES = {
    "فلسطين": { en: "Palestine", iso3: "PSE", code: "PS", lat: 31.77, lon: 35.21, placeAr: "القدس", placeEn: "Jerusalem" },
    "سوريا": { en: "Syria", iso3: "SYR", code: "SY", lat: 33.51, lon: 36.29, placeAr: "دمشق", placeEn: "Damascus" },
    "السعودية": { en: "Saudi Arabia", iso3: "SAU", code: "SA", lat: 24.71, lon: 46.68, placeAr: "الرياض", placeEn: "Riyadh" },
    "مصر": { en: "Egypt", iso3: "EGY", code: "EG", lat: 30.04, lon: 31.24, placeAr: "القاهرة", placeEn: "Cairo" },
    "إيران": { en: "Iran", iso3: "IRN", code: "IR", lat: 35.69, lon: 51.39, placeAr: "طهران", placeEn: "Tehran" },
    "تونس": { en: "Tunisia", iso3: "TUN", code: "TN", lat: 36.80, lon: 10.18, placeAr: "تونس", placeEn: "Tunis" },
    "العراق": { en: "Iraq", iso3: "IRQ", code: "IQ", lat: 33.31, lon: 44.36, placeAr: "بغداد", placeEn: "Baghdad" },
    "الخليج": { en: "The Gulf", iso3: "", code: "", lat: 26.5, lon: 51.5, placeAr: "منطقة الخليج", placeEn: "Gulf region", region: true },
    "لبنان": { en: "Lebanon", iso3: "LBN", code: "LB", lat: 33.89, lon: 35.50, placeAr: "بيروت", placeEn: "Beirut" },
    "الأردن": { en: "Jordan", iso3: "JOR", code: "JO", lat: 31.95, lon: 35.93, placeAr: "عمّان", placeEn: "Amman" },
    "اليمن": { en: "Yemen", iso3: "YEM", code: "YE", lat: 15.37, lon: 44.19, placeAr: "صنعاء", placeEn: "Sanaa" },
    "ليبيا": { en: "Libya", iso3: "LBY", code: "LY", lat: 32.90, lon: 13.19, placeAr: "طرابلس", placeEn: "Tripoli" },
    "السودان": { en: "Sudan", iso3: "SDN", code: "SD", lat: 15.50, lon: 32.56, placeAr: "الخرطوم", placeEn: "Khartoum" },
    "المغرب": { en: "Morocco", iso3: "MAR", code: "MA", lat: 34.02, lon: -6.84, placeAr: "الرباط", placeEn: "Rabat" },
    "الجزائر": { en: "Algeria", iso3: "DZA", code: "DZ", lat: 36.75, lon: 3.06, placeAr: "الجزائر", placeEn: "Algiers" },
    "قطر": { en: "Qatar", iso3: "QAT", code: "QA", lat: 25.29, lon: 51.53, placeAr: "الدوحة", placeEn: "Doha" },
    "الإمارات": { en: "UAE", iso3: "ARE", code: "AE", lat: 24.45, lon: 54.38, placeAr: "أبوظبي", placeEn: "Abu Dhabi" },
    "الكويت": { en: "Kuwait", iso3: "KWT", code: "KW", lat: 29.38, lon: 47.99, placeAr: "مدينة الكويت", placeEn: "Kuwait City" },
    "عُمان": { en: "Oman", iso3: "OMN", code: "OM", lat: 23.59, lon: 58.41, placeAr: "مسقط", placeEn: "Muscat" },
    "البحرين": { en: "Bahrain", iso3: "BHR", code: "BH", lat: 26.23, lon: 50.59, placeAr: "المنامة", placeEn: "Manama" },
    "تركيا": { en: "Turkey", iso3: "TUR", code: "TR", lat: 39.93, lon: 32.86, placeAr: "أنقرة", placeEn: "Ankara" },
    "إسرائيل": { en: "Israel", iso3: "ISR", code: "IL", lat: 32.08, lon: 34.78, placeAr: "تل أبيب", placeEn: "Tel Aviv" },
    "أمريكا": { en: "United States", iso3: "USA", code: "US", lat: 38.90, lon: -77.04, placeAr: "واشنطن", placeEn: "Washington" },
    "الولايات المتحدة": { en: "United States", iso3: "USA", code: "US", lat: 38.90, lon: -77.04, placeAr: "واشنطن", placeEn: "Washington" },
    "روسيا": { en: "Russia", iso3: "RUS", code: "RU", lat: 55.76, lon: 37.62, placeAr: "موسكو", placeEn: "Moscow" },
    "أوكرانيا": { en: "Ukraine", iso3: "UKR", code: "UA", lat: 50.45, lon: 30.52, placeAr: "كييف", placeEn: "Kyiv" },
    "الصين": { en: "China", iso3: "CHN", code: "CN", lat: 39.90, lon: 116.40, placeAr: "بكين", placeEn: "Beijing" }
  };
  // City / place label translations for the map points. Keyed on the stored Arabic place label
  // (ai_location_name). English mode uses these; an unknown place keeps its Arabic label rather
  // than inventing a translation.
  const PLACE_EN = {
    "أبوظبي": "Abu Dhabi",
    "عدن": "Aden",
    "الراعي": "Al-Rai",
    "الجزائر": "Algiers",
    "عمّان": "Amman",
    "أنقرة": "Ankara",
    "أثينا": "Athens",
    "بغداد": "Baghdad",
    "باجل": "Bajil",
    "البصرة": "Basra",
    "بكين": "Beijing",
    "بيروت": "Beirut",
    "بورين": "Burin",
    "القاهرة": "Cairo",
    "كارمل": "Carmel",
    "دمشق": "Damascus",
    "الدوحة": "Doha",
    "غزة": "Gaza",
    "مدينة غزة": "Gaza City",
    "جنيف": "Geneva",
    "حماة": "Hama",
    "الحسكة": "Hasakah",
    "جازان": "Jazan",
    "القدس": "Jerusalem",
    "كرم أبو سالم": "Kerem Abu Salem",
    "خان يونس": "Khan Younis",
    "الخرطوم": "Khartoum",
    "مدينة الكويت": "Kuwait City",
    "كييف": "Kyiv",
    "لندن": "London",
    "المنامة": "Manama",
    "موسكو": "Moscow",
    "مسقط": "Muscat",
    "الناصرية": "Nasiriyah",
    "نيويورك": "New York",
    "نيالا": "Nyala",
    "بالم بيتش": "Palm Beach",
    "باريس": "Paris",
    "الرباط": "Rabat",
    "الرياض": "Riyadh",
    "صنعاء": "Sanaa",
    "سديروت": "Sderot",
    "ستاربيس": "Starbase",
    "مضيق هرمز": "Strait of Hormuz",
    "السويداء": "Sweida",
    "تعز": "Taiz",
    "طهران": "Tehran",
    "تل أبيب": "Tel Aviv",
    "طرابلس": "Tripoli",
    "تونس": "Tunis",
    "أورومتشي": "Urumqi",
    "واشنطن": "Washington",
    "زابوريجيا": "Zaporizhzhia",
  };
  const MAIN_COUNTRIES = ["فلسطين", "سوريا", "السعودية", "مصر", "إيران"];
  const CATEGORIES = {
    politics: { ar: "سياسة", en: "Politics" },
    rights: { ar: "حقوق وحريات", en: "Rights & freedoms" },
    economy: { ar: "اقتصاد", en: "Economy" }
  };
  const normalizeName = (s) => String(s || "").trim().toLowerCase()
    .replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ");
  function resolveCountry(input) {
    const raw = String(input || "").trim();
    if (!raw) return null;
    for (const [ar, p] of Object.entries(PLACES)) {
      if (raw === ar || normalizeName(raw) === normalizeName(ar) ||
          raw.toUpperCase() === p.iso3 || raw.toUpperCase() === p.code ||
          raw.toLowerCase() === p.en.toLowerCase()) return { ar, ...p };
    }
    return null;
  }
  function articlePlace(a) {
    // event_country (the place of the event, incl. regions) wins over the
    // AI country code, so a Gulf story is never pinned on Riyadh.
    const byName = resolveCountry(a.event_country) || resolveCountry(a.country);
    const lat = Number(a.ai_latitude), lon = Number(a.ai_longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) {
      const aiName = a.ai_location_name || "";
      const arName = aiName || (byName && byName.placeAr) || a.event_country || "";
      return { lat, lon, labelAr: arName,
               labelEn: PLACE_EN[arName] || (aiName ? "" : ((byName && byName.placeEn) || a.event_country || "")),
               countryAr: byName ? byName.ar : (a.event_country || "") };
    }
    if (byName) return { lat: byName.lat, lon: byName.lon, labelAr: byName.placeAr, labelEn: byName.placeEn, countryAr: byName.ar, region: !!byName.region };
    const byCode = resolveCountry(a.ai_country_code);
    if (byCode) return { lat: byCode.lat, lon: byCode.lon, labelAr: byCode.placeAr, labelEn: byCode.placeEn, countryAr: byCode.ar };
    return null;
  }
  const isEdited = (a) => !!a && a.source_name === "WRLDLINE NEWS";
  const filterCategory = (rows, cat) => !cat || cat === "all" ? rows.slice() : rows.filter(a => a.category === cat);
  function matchesCountry(a, country) {
    if (!country) return false;
    const place = articlePlace(a);
    return (place && place.countryAr === country.ar) ||
      normalizeName(a.event_country) === normalizeName(country.ar) ||
      normalizeName(a.country) === normalizeName(country.ar);
  }
  // Equirectangular projection into a 1000x500 viewBox.
  const project = (lat, lon) => ({ x: (lon + 180) / 360 * 1000, y: (90 - lat) / 180 * 500 });

  async function fetchFeed(params) {
    const r = await fetch(API, {
      method: "POST",
      headers: { apikey: KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ p_limit: 100, p_category: null, p_country: null, ...params }),
      cache: "no-store", signal: AbortSignal.timeout(12000)
    });
    if (!r.ok) throw new Error("ten_editorial_feed HTTP " + r.status);
    const rows = await r.json();
    return (Array.isArray(rows) ? rows : []).filter(isEdited);
  }

  const pure = { PLACES, MAIN_COUNTRIES, CATEGORIES, normalizeName, resolveCountry, articlePlace, isEdited, filterCategory, matchesCountry, project };
  if (typeof module !== "undefined" && module.exports) { module.exports = pure; return; }
  window.WLTenCountryMap = pure;

  // Language follows the site switch: an explicit ?lang= wins, then the shared product helper,
  // then the stored preference, then the document language. The URL alone is not the switch.
  const langOf = () => {
    const u = new URLSearchParams(location.search).get("lang");
    if (u === "ar" || u === "en") return u;
    try { const p = window.WLProduct && window.WLProduct.currentLang && window.WLProduct.currentLang(); if (p === "ar" || p === "en") return p; } catch { /* ignore */ }
    try { const s = localStorage.getItem("wrldline:language"); if (s === "ar" || s === "en") return s; } catch { /* ignore */ }
    const d = document.documentElement.lang;
    return d === "en" ? "en" : "ar";
  };
  let lang = langOf();
  const t = (ar, en) => lang === "en" ? en : ar;
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = String(text); if (cls) n.className = cls; return n; };
  const fmtDate = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? "" :
    new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory", { dateStyle: "medium", timeStyle: "short" }).format(d); };
  const catName = (c) => (CATEGORIES[c] ? CATEGORIES[c][lang] : c || "");
  // The headline a map point or its list row carries: the English edition in
  // English mode when one exists, the Arabic headline otherwise.
  const storyTitle = (a) => (lang === "en" && a.title_en ? String(a.title_en) : String(a.title || ""));

  function storyCard(a) {
    const card = el("article", null, "ten-cm-card");
    const meta = el("p", null, "ten-cm-meta");
    const gradeAr = {multi:"مصادر متعددة",confirmed:"مؤكد",official_confirmed:"مؤكد رسمياً",single:"مصدر واحد",preliminary:"أولي",unconfirmed:"غير مؤكد"};
    const gradeEn = {multi:"Multiple sources",confirmed:"Confirmed",official_confirmed:"Officially confirmed",single:"Single source",preliminary:"Preliminary",unconfirmed:"Unconfirmed"};
    meta.textContent = [a.is_breaking ? t("عاجل","Breaking") : "", catName(a.category),
      (lang === "en" ? gradeEn : gradeAr)[a.verification] || "",
      a.event_country || a.country, fmtDate(a.published_at)].filter(Boolean).join(" · ");
    // English mode uses the English edition the article page already renders.
    // A story without one keeps its Arabic headline and says so, rather than
    // showing Arabic silently inside an English page.
    const titleEn = lang === "en" ? String(a.title_en || "") : "";
    const summaryEn = lang === "en" ? String(a.summary_en || "") : "";
    const pendingEn = lang === "en" && !titleEn;
    const h = el("h3"); const link = el("a", titleEn || a.title); link.href = "/news/" + a.id; h.append(link);
    if (pendingEn) h.append(el("span", t("النسخة الإنجليزية قيد الإعداد", "English edition pending"), "ten-cm-pending"));
    card.append(meta, h);
    const body = summaryEn || a.summary;
    if (body) card.append(el("p", String(body).slice(0, 220), "ten-cm-summary"));
    if (a.correction_note) {
      const corr = el("p", null, "ten-cm-correction");
      corr.append(el("strong", t("تصحيح منشور: ", "Published correction: ")));
      corr.append(document.createTextNode(a.correction_note));
      card.append(corr);
    }
    if (a.live_event_slug) {
      const live = el("a", t("الحدث الحي", "Live event"));
      live.href = "live-event.html?slug=" + encodeURIComponent(a.live_event_slug) + (lang === "en" ? "&lang=en" : "");
      card.append(live);
    }
    return card;
  }

  async function mountCountry() {
    const host = document.getElementById("tenCountryLive");
    if (!host) return;
    const q = new URLSearchParams(location.search);
    const country = resolveCountry(q.get("country") || q.get("code") || q.get("c") || "");
    const title = el("h2", t("أخبارنا المحررة عن هذه الدولة", "Our edited coverage of this country"));
    host.append(title);
    // Clear links to the five main live country pages.
    const nav = el("nav", null, "ten-cm-countries");
    nav.setAttribute("aria-label", t("صفحات دول حية", "Live country pages"));
    MAIN_COUNTRIES.forEach(name => {
      const p = PLACES[name];
      const a = el("a", lang === "en" ? p.en : name);
      a.href = "country.html?country=" + encodeURIComponent(name) + (p.iso3 ? "&c=" + p.iso3 : "") + (lang === "en" ? "&lang=en" : "");
      if (country && country.ar === name) a.setAttribute("aria-current", "page");
      nav.append(a);
    });
    host.append(nav);
    if (!country) {
      host.append(el("p", t("اختر دولة من الروابط أعلاه لعرض أخبارنا المحررة عنها في خط زمني حي.",
        "Pick a country above to see our edited coverage of it as a live timeline."), "ten-cm-empty"));
      return;
    }
    const status = el("p", t("جارٍ جلب أخبارنا المحررة…", "Loading our edited coverage…"), "ten-cm-status");
    host.append(status);
    try {
      const rows = (await fetchFeed({ p_country: country.ar })).filter(a => matchesCountry(a, country));
      status.remove();
      if (!rows.length) {
        host.append(el("p", t("لا أخبار محررة منشورة عن " + country.ar + " بعد. هذه الصفحة تعرض أخبار WRLDLINE NEWS المحررة فقط، وستظهر هنا تلقائياً عند نشر أول خبر.",
          "No edited stories about " + country.en + " yet. This page shows WRLDLINE NEWS edited coverage only and will fill automatically once we publish."), "ten-cm-empty"));
        return;
      }
      const cats = [...new Set(rows.map(a => catName(a.category)).filter(Boolean))];
      host.append(el("p", t(rows.length + " خبراً محرراً · آخر تحديث " + fmtDate(rows[0].published_at) + (cats.length ? " · الأقسام: " + cats.join("، ") : ""),
        rows.length + " edited stories · last update " + fmtDate(rows[0].published_at) + (cats.length ? " · sections: " + cats.join(", ") : "")), "ten-cm-status"));
      const ol = el("ol", null, "ten-cm-timeline");
      rows.forEach(a => { const li = el("li"); li.append(storyCard(a)); ol.append(li); });
      host.append(ol);
    } catch {
      status.textContent = t("تعذر جلب أخبارنا المحررة الآن. حاول لاحقاً.",
        "Could not load our edited coverage right now. Please try again later.");
    }
  }

  async function mountMap() {
    const host = document.getElementById("tenNewsMap");
    if (!host) return;
    host.append(el("h2", t("خريطة أخبارنا المحررة", "Map of our edited coverage")));
    host.append(el("p", t("نقاط من أخبار WRLDLINE NEWS المحررة فقط، بمواقع عواصم ومراكز الدول أو إحداثيات الخبر نفسه. انقر نقطة لفتح بطاقة الخبر.",
      "Points from WRLDLINE NEWS edited stories only, at capital/centre locations or the story's own coordinates. Select a point for its story card."), "ten-cm-status"));
    const filters = el("div", null, "ten-cm-filters");
    const mapWrap = el("div", null, "ten-cm-mapwrap");
    const cardHost = el("div", null, "ten-cm-mapcard");
    const status = el("p", t("جارٍ جلب أخبارنا المحررة…", "Loading our edited coverage…"), "ten-cm-status");
    host.append(filters, status, mapWrap, cardHost);
    let rows = [];
    const draw = (cat) => {
      mapWrap.textContent = ""; cardHost.textContent = "";
      const shown = filterCategory(rows, cat).map(a => ({ a, place: articlePlace(a) })).filter(x => x.place);
      if (!shown.length) {
        mapWrap.append(el("p", t("لا أخبار محررة بمواقع معروفة في هذا القسم بعد.",
          "No edited stories with known locations in this section yet."), "ten-cm-empty"));
        return;
      }
      const svgNS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(svgNS, "svg");
      svg.setAttribute("viewBox", "0 0 1000 500");
      svg.setAttribute("class", "ten-cm-svg");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", t("خريطة عالم بنقاط أخبارنا المحررة", "World map with our edited story points"));
      // Graticule every 30 degrees: a plain equirectangular frame, no tiles.
      for (let lon = -180; lon <= 180; lon += 30) {
        const l = document.createElementNS(svgNS, "line");
        const x = project(0, lon).x;
        l.setAttribute("x1", x); l.setAttribute("x2", x); l.setAttribute("y1", 0); l.setAttribute("y2", 500);
        l.setAttribute("class", "ten-cm-grat"); svg.append(l);
      }
      for (let lat = -60; lat <= 60; lat += 30) {
        const l = document.createElementNS(svgNS, "line");
        const y = project(lat, 0).y;
        l.setAttribute("x1", 0); l.setAttribute("x2", 1000); l.setAttribute("y1", y); l.setAttribute("y2", y);
        l.setAttribute("class", "ten-cm-grat"); svg.append(l);
      }
      shown.forEach(({ a, place }, i) => {
        const { x, y } = project(place.lat, place.lon);
        const g = document.createElementNS(svgNS, "g");
        g.setAttribute("class", "ten-cm-point ten-cm-point--" + (a.category || "other"));
        g.setAttribute("tabindex", "0"); g.setAttribute("role", "button");
        g.setAttribute("aria-label", storyTitle(a));
        const c = document.createElementNS(svgNS, "circle");
        c.setAttribute("cx", x + (i % 3 - 1) * 7); c.setAttribute("cy", y + (Math.floor(i / 3) % 3 - 1) * 7); c.setAttribute("r", 8);
        const label = document.createElementNS(svgNS, "text");
        label.setAttribute("x", x + 12); label.setAttribute("y", y + 4);
        label.textContent = lang === "en" ? (place.labelEn || place.labelAr) : place.labelAr;
        g.append(c, label);
        const open = () => { cardHost.textContent = ""; cardHost.append(storyCard(a)); };
        g.addEventListener("click", open);
        g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
        svg.append(g);
      });
      mapWrap.append(svg);
      const list = el("ul", null, "ten-cm-maplist");
      shown.forEach(({ a, place }) => {
        const li = el("li");
        const b = el("button", (lang === "en" ? (place.labelEn || place.labelAr) : place.labelAr) + " — " + storyTitle(a));
        b.type = "button"; b.addEventListener("click", () => { cardHost.textContent = ""; cardHost.append(storyCard(a)); });
        li.append(b); list.append(li);
      });
      mapWrap.append(list);
    };
    [["all", t("الكل", "All")], ["politics", t("سياسة", "Politics")],
     ["rights", t("حقوق وحريات", "Rights")], ["economy", t("اقتصاد", "Economy")]].forEach(([cat, label], i) => {
      const b = el("button", label); b.type = "button";
      b.setAttribute("aria-pressed", i === 0 ? "true" : "false");
      b.addEventListener("click", () => {
        filters.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", "true"); draw(cat);
      });
      filters.append(b);
    });
    try {
      rows = await fetchFeed({});
      status.textContent = rows.length
        ? t(rows.length + " خبراً محرراً على الخريطة", rows.length + " edited stories on the map")
        : t("لا أخبار محررة منشورة بعد.", "No edited stories published yet.");
      draw("all");
    } catch {
      status.textContent = t("تعذر جلب أخبارنا المحررة الآن. حاول لاحقاً.",
        "Could not load our edited coverage right now. Please try again later.");
    }
  }

  const remount = () => {
    for (const id of ["tenCountryLive", "tenNewsMap"]) {
      const host = document.getElementById(id);
      if (host) host.replaceChildren();
    }
    mountCountry(); mountMap();
  };
  document.addEventListener("DOMContentLoaded", remount);
  // language.js switches language in place and fires this event; the map has to redraw.
  document.addEventListener("wrldline:language", () => {
    const next = langOf();
    if (next === lang) return;
    lang = next;
    remount();
  });
})();
