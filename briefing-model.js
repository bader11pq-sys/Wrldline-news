(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.WLBriefing = factory();
})(globalThis, function () {
  "use strict";
  const base = "https://vmaxbnogmmfyrcucapnq.supabase.co";
  const apikey = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  const dayMs = 86400000;
  const fields = [
    "briefing_date", "window_start", "window_end", "generated_at", "article_count",
    "selected_article_count", "source_count", "title", "title_en", "executive_summary",
    "executive_summary_en", "top_developments",
    "sections", "global_trends", "watchlist"
  ].join(",");
  const previousDay = (now = Date.now()) => new Date(+now - dayMs).toISOString().slice(0, 10);
  function windowOf(day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const start = Date.parse(day + "T00:00:00Z");
    if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== day) return null;
    return { start, end: start + dayMs };
  }
  function accountReturn(value, now = Date.now()) {
    const match = /^\/daily-briefing\.html(?:\?date=(\d{4}-\d{2}-\d{2}))?$/.exec(value || "");
    if (!match || match[1] && (!windowOf(match[1]) || match[1] > previousDay(now))) return "";
    return match[0];
  }
  function link(value) {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
    } catch { return ""; }
  }
  const fingerprint = (v) => String(v ?? "").normalize("NFKC").toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const aggregators = /(?:^|\.)(?:news\.google\.com|newsbreak\.com|digg\.com|smartnews\.com)$/i;
  function publisherLink(value) {
    const safe = link(value);
    return safe && !aggregators.test(new URL(safe).hostname) ? safe : "";
  }
  const SOURCE_LABELS = {"arabnews.com":"Arab News","aa.com.tr":"Anadolu Agency","skynewsarabia.com":"Sky News Arabia","aljazeera.net":"Al Jazeera","aljazeera.com":"Al Jazeera","alarabiya.net":"Al Arabiya","reuters.com":"Reuters","apnews.com":"Associated Press","bbc.com":"BBC News","bbc.co.uk":"BBC News","france24.com":"France 24","dw.com":"DW","almodon.com":"Al-Modon","jamaicaobserver.com":"Jamaica Observer","nature.com":"Nature","siasat.com":"The Siasat Daily","al-madina.com":"Al-Madina","akhbaar24.com":"Akhbaar24","aawsat.com":"Asharq Al-Awsat","alriyadh.com":"Al Riyadh","okaz.com.sa":"Okaz","spa.gov.sa":"Saudi Press Agency","kuna.net.kw":"KUNA","wam.ae":"WAM","cnn.com":"CNN","nytimes.com":"The New York Times","theguardian.com":"The Guardian","washingtonpost.com":"The Washington Post","cnbc.com":"CNBC","bloomberg.com":"Bloomberg","ft.com":"Financial Times","gulfnews.com":"Gulf News","jpost.com":"The Jerusalem Post","moneycontrol.com":"Moneycontrol","themalaysianreserve.com":"The Malaysian Reserve","amnesty.org":"Amnesty International","dawn.com":"Dawn","wsj.com":"The Wall Street Journal","sabq.org":"Sabq","asharq.com":"Asharq News","ynet.co.il":"Ynet","tntsports.co.uk":"TNT Sports","skysports.com":"Sky Sports","ohchr.org":"OHCHR","who.int":"World Health Organization","un.org":"United Nations","almonitor.com":"Al-Monitor","middleeasteye.net":"Middle East Eye","haaretz.com":"Haaretz","timesofisrael.com":"The Times of Israel","thenationalnews.com":"The National","khaleejtimes.com":"Khaleej Times","scmp.com":"South China Morning Post","straitstimes.com":"The Straits Times","channelnewsasia.com":"CNA","lemonde.fr":"Le Monde","elpais.com":"El País","spiegel.de":"Der Spiegel","tass.com":"TASS","kyivindependent.com":"The Kyiv Independent","xinhuanet.com":"Xinhua","japantimes.co.jp":"The Japan Times","koreaherald.com":"The Korea Herald","yonhapnews.co.kr":"Yonhap News Agency","dailysabah.com":"Daily Sabah","tehrantimes.com":"Tehran Times","presstv.ir":"Press TV","irna.ir":"IRNA","sana.sy":"SANA","petra.gov.jo":"Petra","wafa.ps":"WAFA","ahram.org.eg":"Ahram Online","moroccoworldnews.com":"Morocco World News","allafrica.com":"AllAfrica","news24.com":"News24","premiumtimesng.com":"Premium Times","independent.co.uk":"The Independent","telegraph.co.uk":"The Telegraph","politico.com":"Politico","axios.com":"Axios","thehill.com":"The Hill","npr.org":"NPR","usatoday.com":"USA Today","latimes.com":"Los Angeles Times"};
  function sourceLabel(value) {
    const safe = link(value);
    if (!safe) return "";
    const host = new URL(safe).hostname.replace(/^www\./i, "").toLowerCase();
    for (const [domain, label] of Object.entries(SOURCE_LABELS)) if (host === domain || host.endsWith("." + domain)) return label;
    return host;
  }
  function resolvedSourceName(name, url) {
    const raw = String(name || "").trim().replace(/\s+/g, " ");
    const fromUrl = sourceLabel(url);
    if (!fromUrl) return raw;
    const editorial = !raw || /^(?:WRLDLINE(?:\s+NEWS)?|editorial(?:\s+desk)?|عاجل|news alert|breaking news|breaking desk|غرفة الأخبار العاجلة|مصادر العاجل)$/i.test(raw);
    const known = Object.values(SOURCE_LABELS).find(value => value.toLowerCase() === raw.toLowerCase());
    return editorial || (known && known.toLowerCase() !== fromUrl.toLowerCase()) ? fromUrl : raw;
  }
  async function read(response) {
    if (!response.ok) throw Object.assign(new Error("Briefing data unavailable"), { status: response.status });
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new TypeError("Unexpected briefing response");
    return rows;
  }
  async function edition(token, day, latest = false, fetcher = fetch) {
    if (!token || !windowOf(day)) return null;
    const params = new URLSearchParams({
      select: fields, briefing_date: (latest ? "lte." : "eq.") + day,
      order: "briefing_date.desc", limit: "1"
    });
    const rows = await read(await fetcher(`${base}/rest/v1/daily_news_briefings?${params}`, {
      headers: { apikey, Authorization: `Bearer ${token}` },
      credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(9000)
    }));
    return rows[0] && windowOf(rows[0].briefing_date) &&
      (latest ? rows[0].briefing_date <= day : rows[0].briefing_date === day) ? rows[0] : null;
  }
  function publicItemsIn(rows, start, end, now) {
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
    const seen = new Set(), ids = new Set();
    return rows.flatMap(row => {
      if (!row || ["retracted", "disputed"].includes(row.editorial_trust_status) ||
          Number(row.verification_retraction_count) > 0 || Number(row.verification_conflict_count) > 0 ||
          String(row.content_type || "").toLowerCase() === "sponsored") return [];
      const published = Date.parse(row.published_at);
      if (!Number.isFinite(published) || published < start || published >= end || published > now) return [];
      const translated = String(row.lang || "").startsWith("ar") ? null : Array.isArray(row.article_translations) &&
        row.article_translations.find(t => t?.lang === "ar" && t.translation_status === "published" && t.title);
      const title = String(translated?.title || row.title || "").trim();
      const key = fingerprint(title);
      const url = publisherLink(row.source_url) || publisherLink(row.url);
      const source = resolvedSourceName(row.source_name, url);
      const id = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(row.id || "") ? row.id : "";
      if (!title || key.length < 8 || seen.has(key) || (id && ids.has(id)) || !source || !url) return [];
      seen.add(key);
      if (id) ids.add(id);
      return [{
        id, title, source, url, category: row.category === "uncategorized" ? "world" : row.category, published,
        needsReview: row.trust_needs_review === true || ["unconfirmed", "unverified"].includes(row.editorial_trust_status),
        language: translated ? "ar" : row.lang || "",
        summary: String((translated ? translated.summary : row.summary) || "").trim().slice(0, 400)
      }];
    });
  }
  function publicItems(rows, day, now = Date.now()) {
    const time = windowOf(day);
    return time ? publicItemsIn(rows, time.start, time.end, now) : [];
  }
  function selectPublic(items, limit = 10) {
    const selected = [], counts = new Map(), sections = new Set();
    function add(item, varied) {
      const category = item.category || "world", source = fingerprint(item.source);
      if (selected.length >= limit || selected.includes(item) ||
          (varied && sections.has(category)) || (counts.get(source) || 0) >= 3) return;
      selected.push(item);
      sections.add(category);
      counts.set(source, (counts.get(source) || 0) + 1);
    }
    const sorted = [...items].sort((a, b) => Number(a.needsReview) - Number(b.needsReview) || b.published - a.published);
    sorted.forEach(item => add(item, true));
    sorted.forEach(item => add(item, false));
    return selected;
  }
  async function publicRows(start, end, limit, fetcher = fetch, timeout = 9000) {
    const response = await fetcher(`${base}/rest/v1/rpc/public_home_news_recent_v3`, {
      method: "POST", headers: { apikey, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ p_limit: limit, p_since: new Date(start).toISOString(), p_before: new Date(end - 1).toISOString().replace(".999Z", ".999999Z") }),
      credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(timeout)
    });
    return read(response);
  }
  async function publicEdition(day, fetcher = fetch) {
    const time = windowOf(day);
    if (!time) return [];
    return selectPublic(publicItems(await publicRows(time.start, time.end, 24, fetcher), day));
  }
  async function latestPublic(day, { throughNow = false, now = Date.now() } = {}, fetcher = fetch) {
    const time = windowOf(day);
    if (!time) return { items: [], exact: false, fromDay: day, toDay: day };
    const clock = Number.isFinite(now) ? now : Date.now();
    // The latest edition may still be open today; historical dates never read ahead.
    const widenedEnd = throughNow ? Math.max(time.end, clock + 1) : time.end;
    const attempts = [
      { start: time.start, end: time.end, limit: 24, exact: true },
      { start: time.start - 7 * dayMs, end: widenedEnd, limit: 96, exact: false },
      { start: time.start - 30 * dayMs, end: widenedEnd, limit: 200, exact: false }
    ];
    let lastError = null;
    // A shared deadline stops three serial timeouts from delaying the reader.
    const deadline = Date.now() + 16000;
    for (const attempt of attempts) {
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      let rows;
      try {
        rows = await publicRows(attempt.start, attempt.end, attempt.limit, fetcher, Math.max(1000, Math.min(9000, remaining)));
      } catch (error) {
        lastError = error;
        continue;
      }
      const items = selectPublic(publicItemsIn(rows, attempt.start, attempt.end, clock));
      if (!items.length) continue;
      const days = items.map(item => new Date(item.published).toISOString().slice(0, 10)).sort();
      return { items, exact: attempt.exact, fromDay: days[0], toDay: days[days.length - 1] };
    }
    // Never report an error-only run as a valid empty news day.
    if (lastError) throw lastError;
    return { items: [], exact: false, fromDay: day, toDay: day };
  }
  return { base, apikey, previousDay, windowOf, accountReturn, link, fingerprint, edition, publicItems, selectPublic, publicEdition, latestPublic };
});
