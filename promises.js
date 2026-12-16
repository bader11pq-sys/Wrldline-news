/* WRLDLINE — «وعد ومتابعة» promise tracker (feature 6).
   Reads public.ten_promises over Supabase REST with the publishable key.
   No promises are hard-coded: an empty or not-yet-created table renders an
   honest empty state explaining the editorial standard. */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.WRLDLINE_PROMISES = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var STATUSES = ["pending", "fulfilled", "broken", "postponed"];
  var API = "https://vmaxbnogmmfyrcucapnq.supabase.co/rest/v1/ten_promises";
  var KEY = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  /* Pure logic (unit-tested in tests/ten-promises-quality.test.mjs). */
  function filterPromises(rows, status) {
    var list = Array.isArray(rows) ? rows : [];
    if (!status || status === "all") return list.slice();
    return list.filter(function (row) { return row && row.status === status; });
  }
  function countByStatus(rows) {
    var counts = { all: 0, pending: 0, fulfilled: 0, broken: 0, postponed: 0 };
    (Array.isArray(rows) ? rows : []).forEach(function (row) {
      if (!row) return;
      counts.all += 1;
      if (Object.prototype.hasOwnProperty.call(counts, row.status)) counts[row.status] += 1;
    });
    return counts;
  }
  function safeUrl(value) {
    try {
      var url = new URL(String(value || ""));
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch (e) { return ""; }
  }

  var TEXT = {
    ar: {
      title: "وعد ومتابعة", kicker: "PROMISE LEDGER · وعد ومتابعة",
      lead: "نسجل الوعد كما قيل: من قال، وش وعد، ومتى، وبأي موعد، ثم نتابعه حتى يُنفّذ أو يتأجل أو ينكسر. كل وعد هنا موثق برابط مصدره؛ لا وعد بلا مصدر ولا حكم بلا دليل.",
      all: "الكل",
      status: { pending: "قيد المتابعة", fulfilled: "نُفّذ", broken: "لم يُنفّذ", postponed: "أُجّل" },
      promisedAt: "تاريخ الوعد", dueAt: "الموعد المعلن", noDue: "بدون موعد معلن",
      source: "المصدر", article: "خبرنا المرتبط", verdict: "الحكم والمتابعة",
      loading: "جارٍ تحميل الوعود الموثقة…",
      emptyTitle: "لا وعود موثقة منشورة بعد",
      emptyBody: "المتتبع فارغ حالياً، وهذا مقصود: لا نملأه بأمثلة أو وعود غير موثقة. يدخل الوعد هنا فقط إذا توفرت فيه الشروط التالية:",
      unavailableTitle: "المتتبع غير مفعّل بعد",
      unavailableBody: "جدول الوعود لم يُفعّل في قاعدة البيانات بعد، لذلك لا نعرض أي وعود. عند تفعيله سيدخل الوعد فقط إذا توفرت فيه الشروط التالية:",
      criteria: [
        "قائل محدد بالاسم: شخص أو جهة بعينها.",
        "التزام قابل للفحص: فعل أو رقم أو إجراء يمكن التحقق منه، لا شعار عام.",
        "تاريخ وعد واضح، وموعد معلن إن وُجد — لا نخترع موعداً لم يُعلن.",
        "رابط مصدر موثق للتصريح الأصلي أو لتغطية موثوقة تنقله."
      ],
      noneInFilter: "لا وعود بهذه الحالة حتى الآن."
    },
    en: {
      title: "Promise & follow-up", kicker: "PROMISE LEDGER",
      lead: "We record each promise as it was made: who said it, what they pledged, when, and by what deadline — then follow it until it is fulfilled, postponed or broken. Every promise here carries its source link; no promise without a source, no verdict without evidence.",
      all: "All",
      status: { pending: "Pending", fulfilled: "Fulfilled", broken: "Broken", postponed: "Postponed" },
      promisedAt: "Promised on", dueAt: "Announced deadline", noDue: "No deadline announced",
      source: "Source", article: "Our related story", verdict: "Verdict & follow-up",
      loading: "Loading documented promises…",
      emptyTitle: "No documented promises published yet",
      emptyBody: "The tracker is currently empty, deliberately: we do not fill it with examples or undocumented pledges. A promise enters here only when it meets all of the following:",
      unavailableTitle: "The tracker is not activated yet",
      unavailableBody: "The promises table has not been activated in the database yet, so we show no promises. Once active, a promise will enter only when it meets all of the following:",
      criteria: [
        "A named speaker: a specific person or body.",
        "A checkable commitment: an action, figure or procedure that can be verified, not a general slogan.",
        "A clear promise date, and an announced deadline if one exists — we never invent a deadline.",
        "A documented source link to the original statement or reliable coverage of it."
      ],
      noneInFilter: "No promises with this status yet."
    }
  };

  function init() {
    var lang = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "ar";
    var t = TEXT[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
    document.title = t.title + " — WRLDLINE";

    var rootEl = document.getElementById("tenPromises");
    if (!rootEl) return;
    var titleEl = document.getElementById("tpTitle");
    var kickerEl = document.getElementById("tpKicker");
    var leadEl = document.getElementById("tpLead");
    var filtersEl = document.getElementById("tpFilters");
    var statusEl = document.getElementById("tpStatus");
    var listEl = document.getElementById("tpList");
    if (titleEl) titleEl.textContent = t.title;
    if (kickerEl) kickerEl.textContent = t.kicker;
    if (leadEl) leadEl.textContent = t.lead;
    if (statusEl) statusEl.textContent = t.loading;

    var rows = [];
    var active = "all";

    function el(tag, text, cls) {
      var node = document.createElement(tag);
      if (text !== undefined && text !== null) node.textContent = String(text);
      if (cls) node.className = cls;
      return node;
    }
    function pick(row, arField, enField) {
      if (lang === "en") return row[enField] || row[arField] || "";
      return row[arField] || row[enField] || "";
    }
    function formatDate(value) {
      if (!value) return "";
      var date = new Date(value + "T00:00:00Z");
      if (isNaN(date.getTime())) return String(value);
      return date.toLocaleDateString(lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory",
        { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
    }

    function renderFilters() {
      var counts = countByStatus(rows);
      filtersEl.textContent = "";
      ["all"].concat(STATUSES).forEach(function (key) {
        var button = el("button", key === "all" ? t.all : t.status[key], "tp-filter");
        button.type = "button";
        button.setAttribute("aria-pressed", active === key ? "true" : "false");
        button.appendChild(el("span", counts[key], "tp-count"));
        button.addEventListener("click", function () { active = key; render(); });
        filtersEl.appendChild(button);
      });
    }

    function renderEmpty(unavailable) {
      listEl.textContent = "";
      var box = el("div", null, "tp-empty");
      box.appendChild(el("h2", unavailable ? t.unavailableTitle : t.emptyTitle));
      box.appendChild(el("p", unavailable ? t.unavailableBody : t.emptyBody));
      var ul = el("ul");
      t.criteria.forEach(function (item) { ul.appendChild(el("li", item)); });
      box.appendChild(ul);
      listEl.appendChild(box);
    }

    function renderCard(row) {
      var card = el("article", null, "tp-card");
      var top = el("div", null, "tp-card-top");
      top.appendChild(el("span", pick(row, "who_ar", "who_en"), "tp-who"));
      var badge = el("span", t.status[row.status] || row.status, "tp-badge");
      badge.dataset.status = row.status;
      top.appendChild(badge);
      card.appendChild(top);
      card.appendChild(el("p", pick(row, "promise_ar", "promise_en"), "tp-promise"));
      var meta = el("div", null, "tp-meta");
      var promised = el("span", t.promisedAt);
      promised.appendChild(el("b", formatDate(row.promised_at)));
      var due = el("span", t.dueAt);
      due.appendChild(el("b", row.due_at ? formatDate(row.due_at) : t.noDue));
      meta.appendChild(promised);
      meta.appendChild(due);
      card.appendChild(meta);
      var verdict = pick(row, "verdict_ar", "verdict_en");
      if (verdict) card.appendChild(el("p", t.verdict + ": " + verdict, "tp-verdict"));
      var links = el("div", null, "tp-links");
      var sourceUrl = safeUrl(row.source_url);
      if (sourceUrl) {
        var source = el("a", t.source + (row.source_name ? ": " + row.source_name : ""));
        source.href = sourceUrl;
        source.target = "_blank";
        source.rel = "noopener noreferrer";
        links.appendChild(source);
      }
      if (row.article_id && UUID.test(row.article_id)) {
        var article = el("a", t.article);
        article.href = "/news/" + row.article_id + (lang === "en" ? "?lang=en" : "");
        links.appendChild(article);
      }
      if (links.childNodes.length) card.appendChild(links);
      return card;
    }

    function render() {
      renderFilters();
      if (!rows.length) { renderEmpty(false); return; }
      var visible = filterPromises(rows, active);
      listEl.textContent = "";
      if (!visible.length) {
        listEl.appendChild(el("p", t.noneInFilter, "tp-status"));
        return;
      }
      var grid = el("div", null, "tp-grid");
      visible.forEach(function (row) { grid.appendChild(renderCard(row)); });
      listEl.appendChild(grid);
    }

    var query = new URLSearchParams({
      select: "id,who_ar,who_en,promise_ar,promise_en,promised_at,due_at,status,source_name,source_url,verdict_ar,verdict_en,article_id",
      order: "promised_at.desc",
      limit: "500"
    });
    fetch(API + "?" + query.toString(), {
      headers: { apikey: KEY, Accept: "application/json" },
      cache: "no-store"
    }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    }).then(function (data) {
      rows = Array.isArray(data) ? data : [];
      if (statusEl) statusEl.textContent = "";
      render();
    }).catch(function () {
      /* Table missing / not applied yet / offline: honest empty state,
         never invented promises. */
      if (statusEl) statusEl.textContent = "";
      renderFilters();
      renderEmpty(true);
    });
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
    else init();
  }

  return { STATUSES: STATUSES, filterPromises: filterPromises, countByStatus: countByStatus, safeUrl: safeUrl };
});
