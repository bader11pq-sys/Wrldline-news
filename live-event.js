/* WRLDLINE live event (#1): read-only, safe DOM rendering (textContent only).
   Data comes from ten_live_events / ten_live_event_updates, which editors
   maintain with service_role. No RSS archive is read here. */
(() => {
  "use strict";
  const API = "https://vmaxbnogmmfyrcucapnq.supabase.co/rest/v1";
  const ORIGIN = "https://al-ghaib.us.ci";
  const KEY = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  const params = new URLSearchParams(location.search);
  const lang = params.get("lang") === "en" ? "en" : "ar";
  const slug = (params.get("slug") || "").trim();
  const id = (params.get("id") || "").trim();

  const T = {
    ar: {
      dir: "rtl", title: "حدث حي — WRLDLINE NEWS", allEvents: "كل الأحداث الحية",
      ask: "اسأل وردلاين", eyebrow: "حدث حي · LIVE EVENT", loading: "جارٍ التحميل…",
      listTitle: "الأحداث الحية الآن",
      listSummary: "أحداث نتابعها لحظة بلحظة تحريرياً. افتح أي حدث لترى آخر تطور، وش تغيّر، والخط الزمني بالمصادر.",
      active: "مباشر الآن", closed: "انتهت المتابعة الحية",
      latest: "آخر تطور", whatChanged: "وش تغيّر من آخر تحديث؟",
      timeline: "الخط الزمني — الأحدث أولاً", sources: "المصادر",
      source: "المصدر", published: "نُشر في", updated: "آخر تحديث", category: "التصنيف", country: "الدولة",
      emptyList: "لا يوجد حدث حي نشط الآن",
      emptyListBody: "حين يبدأ حدث يستحق متابعة لحظية سنفتح له صفحة هنا. لا نملأ الصفحة بأخبار أرشيفية.",
      emptyUpdates: "لا توجد تحديثات منشورة بعد",
      emptyUpdatesBody: "الحدث مفتوح، لكن لم ننشر أي تطور موثق حتى الآن.",
      notFound: "لم نجد هذا الحدث",
      notFoundBody: "ربما أُغلق الرابط أو تغيّر. جرّب قائمة الأحداث الحية.",
      error: "تعذّر تحميل الحدث الحي",
      errorBody: "حدث خطأ أثناء جلب البيانات. حدّث الصفحة بعد قليل؛ لن نعرض بيانات قديمة على أنها حية.",
      back: "← كل الأحداث الحية", openEvent: "افتح المتابعة الحية ←",
      correction: "تصحيح منشور", readStory: "اقرأ الخبر الكامل ←",
      grades: {multi:"مصادر متعددة",confirmed:"مؤكد",official_confirmed:"مؤكد رسمياً"}
    },
    en: {
      dir: "ltr", title: "Live event — WRLDLINE NEWS", allEvents: "All live events",
      ask: "Ask WRLDLINE", eyebrow: "LIVE EVENT · حدث حي", loading: "Loading…",
      listTitle: "Live events now",
      listSummary: "Events we are following editorially, update by update. Open one to see the latest development, what changed, and the sourced timeline.",
      active: "Live now", closed: "Live coverage ended",
      latest: "Latest development", whatChanged: "What changed since the last update?",
      timeline: "Timeline — newest first", sources: "Sources",
      source: "Source", published: "Published", updated: "Last updated", category: "Category", country: "Country",
      emptyList: "No active live event right now",
      emptyListBody: "When an event deserves moment-by-moment coverage we will open a page here. We do not pad this page with archive news.",
      emptyUpdates: "No published updates yet",
      emptyUpdatesBody: "The event is open, but we have not published any verified development yet.",
      notFound: "We could not find this event",
      notFoundBody: "The link may have closed or changed. Try the live events list.",
      error: "Could not load the live event",
      errorBody: "Something went wrong while fetching the data. Refresh shortly; we will not present stale data as live.",
      back: "← All live events", openEvent: "Open live coverage →",
      correction: "Published correction", readStory: "Read the full story →",
      grades: {multi:"Multiple sources",confirmed:"Confirmed",official_confirmed:"Officially confirmed"}
    }
  };
  const t = T[lang];
  const $ = (s) => document.querySelector(s);
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = String(text);
    if (cls) n.className = cls;
    return n;
  };
  const pick = (row, base) => (lang === "en" && row[base + "_en"]) || row[base + "_ar"] || row[base + "_en"] || "";
  const safeUrl = (value) => {
    try {
      const u = new URL(String(value || ""));
      return ["http:", "https:"].includes(u.protocol) ? u.href : "";
    } catch { return ""; }
  };
  // Explicit day, month name, year and 24-hour time remove the day/month
  // and AM/PM ambiguity of the old medium/short locale output.
  const fmtTime = (value) => {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory",
      { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
  };
  const whenNode = (label, value, cls) => {
    const stamp = fmtTime(value);
    if (!stamp) return null;
    const node = el("time", label ? label + ": " + stamp : stamp, cls);
    node.dateTime = String(value);
    return node;
  };
  const categoryLabel = (value) => {
    const raw = String(value || "").trim();
    if (!raw || /^uncategorized$/i.test(raw)) return "";
    const taxonomy = window.WRLDLINE_TAXONOMY;
    const name = taxonomy && typeof taxonomy.categoryName === "function" ? taxonomy.categoryName(raw, lang) : "";
    return name || raw;
  };
  const langSuffix = lang === "en" ? "&lang=en" : "";

  // The static page is the event list. Distinct event views (?slug=/?id= and
  // the English ?lang=en edition) must not canonicalize to the list URL.
  function applySeo() {
    const baseQuery = new URLSearchParams();
    if (slug) baseQuery.set("slug", slug);
    else if (id) baseQuery.set("id", id);
    const base = ORIGIN + "/live-event.html" + (baseQuery.toString() ? "?" + baseQuery.toString() : "");
    const english = base + (baseQuery.toString() ? "&" : "?") + "lang=en";
    const canonical = lang === "en" ? english : base;
    let link = document.querySelector('link[rel="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = canonical;
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((node) => node.remove());
    for (const [hreflang, href] of [["ar", base], ["en", english], ["x-default", base]]) {
      const alt = document.createElement("link");
      alt.rel = "alternate";
      alt.hreflang = hreflang;
      alt.href = href;
      document.head.appendChild(alt);
    }
    const script = document.querySelector('script[type="application/ld+json"]');
    if (script) {
      try {
        const data = JSON.parse(script.textContent);
        const graph = Array.isArray(data["@graph"]) ? data["@graph"] : [];
        const page = graph.find((node) => node["@type"] === "WebPage");
        const trail = graph.find((node) => node["@type"] === "BreadcrumbList");
        if (page) { page.url = canonical; page["@id"] = canonical + "#webpage"; }
        if (trail) {
          trail["@id"] = canonical + "#breadcrumb";
          const last = Array.isArray(trail.itemListElement) ? trail.itemListElement.at(-1) : null;
          if (last) last.item = canonical;
        }
        if (page && page.breadcrumb) page.breadcrumb["@id"] = canonical + "#breadcrumb";
        script.textContent = JSON.stringify(data);
      } catch { /* Keep the static structured data if parsing fails. */ }
    }
  }

  function applyChrome() {
    document.documentElement.lang = lang;
    document.documentElement.dir = t.dir;
    document.title = t.title;
    document.querySelectorAll("[data-t]").forEach((n) => {
      const v = t[n.dataset.t];
      if (v) n.textContent = v;
    });
    const toggle = $("#leLangToggle");
    const q = new URLSearchParams();
    if (slug) q.set("slug", slug);
    if (id) q.set("id", id);
    if (lang === "ar") q.set("lang", "en");
    toggle.href = "live-event.html" + (q.toString() ? "?" + q.toString() : "");
    toggle.textContent = lang === "ar" ? "English" : "العربية";
    toggle.lang = lang === "ar" ? "en" : "ar";
  }

  async function fetchRows(path, query) {
    const r = await fetch(API + path + "?" + new URLSearchParams(query).toString(), {
      headers: { apikey: KEY, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000)
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }

  function stateBox(title, body) {
    const box = el("div", null, "le-state");
    box.appendChild(el("strong", title));
    if (body) box.appendChild(el("span", body));
    return box;
  }

  function metaChips(event, latestAt) {
    const meta = $("#leMeta");
    meta.replaceChildren();
    meta.appendChild(el("span", event.status === "active" ? t.active : t.closed,
      "le-chip" + (event.status === "active" ? " le-chip-live" : "")));
    const category = categoryLabel(event.category);
    if (category) meta.appendChild(el("span", t.category + ": " + category, "le-chip"));
    if (event.country) meta.appendChild(el("span", t.country + ": " + event.country, "le-chip"));
    const when = whenNode(t.updated, latestAt || event.updated_at, "le-chip");
    if (when) meta.appendChild(when);
  }

  function sourceLine(update) {
    const url = safeUrl(update.source_url);
    if (!update.source_name && !url) return null;
    const p = el("p", null, "le-source");
    p.appendChild(document.createTextNode(t.source + ": "));
    if (url) {
      const a = el("a", update.source_name || url);
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer";
      p.appendChild(a);
    } else {
      p.appendChild(document.createTextNode(update.source_name));
    }
    return p;
  }

  function updateBody(update, headingTag) {
    const frag = document.createDocumentFragment();
    const published = whenNode(t.published, update.published_at, "le-time");
    if (published) frag.appendChild(published);
    frag.appendChild(el(headingTag, pick(update, "headline")));
    const changed = pick(update, "what_changed");
    if (changed) {
      const box = el("div", null, "le-changed");
      box.appendChild(el("strong", t.whatChanged));
      box.appendChild(document.createTextNode(changed));
      frag.appendChild(box);
    }
    const body = pick(update, "body");
    if (body) frag.appendChild(el("p", body, "le-body"));
    if (update.verification && t.grades[update.verification]) {
      frag.appendChild(el("p", t.grades[update.verification], "le-grade"));
    }
    if (update.correction_note) {
      const box = el("div", null, "le-correction");
      box.appendChild(el("strong", t.correction));
      box.appendChild(document.createTextNode(update.correction_note));
      frag.appendChild(box);
    }
    if (update.article_id) {
      const a = el("a", t.readStory, "le-read-story");
      a.href = "/news/" + encodeURIComponent(update.article_id) + (lang === "en" ? "#lang=en" : "");
      frag.appendChild(a);
    }
    const src = sourceLine(update);
    if (src) frag.appendChild(src);
    return frag;
  }

  async function renderList(root) {
    $("#leTitle").textContent = t.listTitle;
    $("#leSummary").textContent = t.listSummary;
    const events = await fetchRows("/ten_live_events", {
      select: "id,slug,title_ar,title_en,summary_ar,summary_en,status,category,country,image_url,updated_at",
      status: "eq.active", order: "updated_at.desc", limit: "30"
    });
    root.replaceChildren();
    if (!Array.isArray(events) || !events.length) {
      root.appendChild(stateBox(t.emptyList, t.emptyListBody));
      return;
    }
    const grid = el("div", null, "le-grid");
    events.forEach((event) => {
      const card = el("a", null, "le-event-card");
      card.href = "live-event.html?slug=" + encodeURIComponent(event.slug) + langSuffix;
      const thumb = safeUrl(event.image_url);
      if (thumb) {
        const image = el("img", null, "le-thumb");
        image.src = thumb; image.alt = pick(event, "title"); image.loading = "lazy"; image.decoding = "async";
        image.addEventListener("error", () => image.remove());
        card.appendChild(image);
      }
      card.appendChild(el("span", t.active, "le-chip le-chip-live"));
      card.appendChild(el("h2", pick(event, "title")));
      const summary = pick(event, "summary");
      if (summary) card.appendChild(el("p", summary));
      const updated = whenNode(t.updated, event.updated_at, "le-time");
      if (updated) card.appendChild(updated);
      card.appendChild(el("p", t.openEvent));
      grid.appendChild(card);
    });
    root.appendChild(grid);
  }

  async function renderEvent(root) {
    const query = {
      select: "id,slug,title_ar,title_en,summary_ar,summary_en,status,category,country,image_url,created_at,updated_at",
      limit: "1"
    };
    if (slug) query.slug = "eq." + slug;
    else query.id = "eq." + id;
    const events = await fetchRows("/ten_live_events", query);
    root.replaceChildren();
    if (!Array.isArray(events) || !events.length) {
      $("#leTitle").textContent = t.notFound;
      $("#leSummary").textContent = t.notFoundBody;
      root.appendChild(stateBox(t.notFound, t.notFoundBody));
      const back = el("a", t.back, "le-back");
      back.href = "live-event.html" + (lang === "en" ? "?lang=en" : "");
      root.appendChild(back);
      return;
    }
    const event = events[0];
    document.title = pick(event, "title") + " — WRLDLINE NEWS";
    $("#leTitle").textContent = pick(event, "title");
    $("#leSummary").textContent = pick(event, "summary");

    // Canonical RPC: headline/body/correction/grade come from the article
    // row itself (crossed-or-above only), never from a stored copy.
    const rpc = await fetch(API + "/rpc/public_live_event_updates", {
      method: "POST",
      headers: { apikey: KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ p_event_id: event.id }),
      cache: "no-store", signal: AbortSignal.timeout(12000)
    });
    if (!rpc.ok) throw new Error("HTTP " + rpc.status);
    const updates = await rpc.json();
    const rows = Array.isArray(updates) ? updates : [];
    metaChips(event, rows[0] && rows[0].published_at);

    const img = safeUrl(event.image_url);
    if (img) {
      const image = el("img", null, "le-img");
      image.src = img; image.alt = pick(event, "title"); image.loading = "eager"; image.decoding = "async";
      image.addEventListener("error", () => image.remove());
      root.appendChild(image);
    }

    if (!rows.length) {
      root.appendChild(stateBox(t.emptyUpdates, t.emptyUpdatesBody));
      return;
    }

    const latest = el("section", null, "le-card le-latest");
    latest.appendChild(el("div", t.latest, "le-eyebrow"));
    latest.appendChild(updateBody(rows[0], "h2"));
    root.appendChild(latest);

    const timelineCard = el("section", null, "le-card");
    timelineCard.appendChild(el("h2", t.timeline));
    const list = el("ol", null, "le-timeline");
    rows.forEach((update) => {
      const li = el("li");
      li.appendChild(updateBody(update, "h3"));
      list.appendChild(li);
    });
    timelineCard.appendChild(list);
    root.appendChild(timelineCard);

    const seen = new Map();
    rows.forEach((u) => {
      const url = safeUrl(u.source_url);
      if (url && !seen.has(url)) seen.set(url, u.source_name || url);
      else if (!url && u.source_name && !seen.has(u.source_name)) seen.set(u.source_name, null);
    });
    if (seen.size) {
      const box = el("section", null, "le-card le-sources");
      box.appendChild(el("h2", t.sources));
      const ul = el("ul");
      seen.forEach((name, key) => {
        const li = el("li");
        if (name) {
          const a = el("a", name);
          a.href = key; a.target = "_blank"; a.rel = "noopener noreferrer";
          li.appendChild(a);
        } else li.textContent = key;
        ul.appendChild(li);
      });
      box.appendChild(ul);
      root.appendChild(box);
    }
  }

  async function init() {
    applySeo();
    applyChrome();
    const root = $("#leRoot");
    try {
      if (slug || id) await renderEvent(root);
      else await renderList(root);
    } catch (e) {
      console.warn("WRLDLINE live event:", e);
      root.replaceChildren(stateBox(t.error, t.errorBody));
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
