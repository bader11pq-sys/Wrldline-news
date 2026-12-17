(() => {
  const SUPABASE_URL = "https://vmaxbnogmmfyrcucapnq.supabase.co";
  const ANON = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  const CATS = {
    politics:  { ar: "سياسة", en: "Politics", color: "#e8b64c" },
    rights:    { ar: "حقوق وحريات", en: "Rights & freedoms", color: "#e5484d" },
    economy:   { ar: "اقتصاد", en: "Economy", color: "#3fb68b" },
    tech:      { ar: "تقنية", en: "Tech", color: "#5b8def" },
    breaking:  { ar: "عاجل", en: "Breaking", color: "#ff7847" }
  };
  // Breaking-signal room: a candidate is under watch, never confirmed news.
  const SIGNAL_LAYERS = {
    primary:     { ar: "الطبقة الأولية", en: "Primary layer" },
    independent: { ar: "الطبقة المستقلة", en: "Independent layer" },
    silent:      { ar: "الطبقة الصامتة", en: "Silent layer" }
  };
  const CANDIDATE_STATUS = {
    watching:         { ar: "قيد الرصد", en: "Watching" },
    crossing:         { ar: "يتقاطع", en: "Crossing" },
    ready_for_editor: { ar: "جاهز للمحرر", en: "Ready for editor" },
    published:        { ar: "نُشر", en: "Published" },
    dismissed:        { ar: "مستبعد", en: "Dismissed" }
  };
  // Grade names/colours come from verification-grade.js, loaded before this file.
  let lang = (localStorage.getItem("wrldline:language") || "ar") === "en" ? "en" : "ar";
  const t = (ar, en) => lang === "en" ? en : ar;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const state = { items: [], layers: new Set(Object.keys(CATS)), window: "week", day: null, loaded: false, loadFailed: false,
    candidates: [], candidatesState: "waiting", candidatesLoading: false };
  const $ = id => document.getElementById(id);

  // Default view: the Arab region and its surroundings (MENA + Europe).
  // Latitude bounds keep Antarctica off the map entirely.
  const REGION_BOUNDS = L.latLngBounds([13, -13], [48, 63]);
  const WORLD_BOUNDS = L.latLngBounds([-56, -168], [80, 180]);
  const map = L.map("warMap", {
    worldCopyJump: true, zoomControl: true, minZoom: 2,
    maxBounds: L.latLngBounds([-60, -190], [85, 190]), maxBoundsViscosity: 1.0
  }).fitBounds(REGION_BOUNDS, { padding: [8, 8] });
  $("wrRegion").onclick = () => map.fitBounds(REGION_BOUNDS, { padding: [8, 8] });
  $("wrWorld").onclick = () => map.fitBounds(WORLD_BOUNDS, { padding: [4, 4] });
  fetch("vendor/natural-earth-countries-110m-v5.1.2.geojson").then(r => r.json()).then(geo => {
    L.geoJSON(geo, { style: { color: "#2c4a7c", weight: .7, fillColor: "#12294d", fillOpacity: 1 } }).addTo(map);
    render();
  }).catch(() => render());
  const markerLayer = L.layerGroup().addTo(map);
  map.on("zoomend moveend", render);

  function range() {
    if (state.day) {
      const from = new Date(state.day + "T00:00:00");
      const to = new Date(from.getTime() + 864e5);
      return [from, to];
    }
    const now = Date.now();
    const span = state.window === "hour" ? 36e5 : state.window === "day" ? 864e5 : 7 * 864e5;
    return [new Date(now - span), new Date(now + 864e5)];
  }

  const fmtTime = (iso, options) => {
    const at = Date.parse(iso || "");
    return Number.isFinite(at)
      ? new Date(at).toLocaleString(lang === "en" ? "en" : "ar-SA-u-ca-gregory", options) : "";
  };
  const safeUrl = url => /^https?:\/\//i.test(String(url || "")) ? String(url) : "";

  function signalGroups(signals) {
    const list = Array.isArray(signals) ? signals : [];
    const order = [...Object.keys(SIGNAL_LAYERS),
      ...new Set(list.map(s => s && s.layer).filter(l => l && !SIGNAL_LAYERS[l]))];
    return order.map(layer => [layer, list.filter(s => s && s.layer === layer)])
      .filter(([, group]) => group.length);
  }

  function candidateCard(c) {
    const title = (lang === "en" ? c.title_en || c.title_ar : c.title_ar || c.title_en) || "";
    const place = [c.place_name, c.country_code].filter(Boolean).join(" · ");
    const score = Math.max(0, Math.min(100, Number(c.score) || 0));
    const status = CANDIDATE_STATUS[c.status];
    const lastSeen = fmtTime(c.last_seen_at, { dateStyle: "short", timeStyle: "short" });
    const firstSeen = fmtTime(c.first_seen_at, { hour: "2-digit", minute: "2-digit" });
    const lat = Number(c.latitude), lng = Number(c.longitude);
    const onMap = Number.isFinite(lat) && Number.isFinite(lng)
      ? `<button class="wr-cand-map" type="button" data-cand-lat="${lat}" data-cand-lng="${lng}">${t("على الخريطة", "On map")}</button>` : "";
    const article = c.article_id
      ? `<a class="wr-cand-article" href="https://al-ghaib.us.ci/news/${encodeURIComponent(c.article_id)}">${t("الخبر المنشور", "Published story")}</a>` : "";
    const groups = signalGroups(c.signals).map(([layer, group]) => {
      const name = SIGNAL_LAYERS[layer] ? t(SIGNAL_LAYERS[layer].ar, SIGNAL_LAYERS[layer].en) : layer;
      const rows = group.map(s => {
        const url = safeUrl(s.source_url);
        const source = url
          ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.source_name || url)}</a>`
          : esc(s.source_name || "");
        const when = fmtTime(s.signal_at, { hour: "2-digit", minute: "2-digit" });
        return `<li>${source}${when ? ` <span class="wr-cand-when">${esc(when)}</span>` : ""}
          ${s.title ? `<span class="wr-cand-title">${esc(s.title)}</span>` : ""}</li>`;
      }).join("");
      return `<div class="wr-cand-layer"><h4>${esc(name)} <b>${group.length}</b></h4><ul>${rows}</ul></div>`;
    }).join("");
    return `<article class="wr-cand" data-status="${esc(c.status || "watching")}">
      <div class="wr-cand-tags">
        <span class="wr-badge wr-cand-watch">${t("مرشح قيد الرصد — ليس خبراً مؤكداً", "Candidate under watch — not confirmed news")}</span>
        ${status ? `<span class="wr-badge wr-cand-status">${esc(t(status.ar, status.en))}</span>` : ""}
      </div>
      <h3>${esc(title)}</h3>
      <p class="wr-cand-meta">${esc(place)}${place && lastSeen ? " · " : ""}${lastSeen ? esc(t("آخر إشارة ", "Last signal ") + lastSeen) : ""}${firstSeen ? esc(t(" · أول رصد ", " · First seen ") + firstSeen) : ""}</p>
      <div class="wr-cand-score" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(score)}"
        aria-label="${t("درجة الرصد", "Watch score")}">
        <span class="wr-cand-score-fill" style="--score:${score}%"></span>
      </div>
      <p class="wr-cand-meta">${t("الدرجة", "Score")} <b>${Math.round(score)}</b> ·
        ${Number(c.layer_count) || 0} ${t("طبقات", "layers")} ·
        ${Number(c.signal_count) || 0} ${t("إشارات", "signals")} ·
        ${Number(c.domain_count) || 0} ${t("نطاقات", "domains")}${c.event_type ? ` · ${esc(c.event_type)}` : ""}</p>
      ${groups}
      ${onMap || article ? `<div class="wr-cand-links">${onMap}${article}</div>` : ""}
    </article>`;
  }

  function renderCandidates() {
    const box = $("wrCandidates");
    if (!box) return;
    if (state.candidatesState !== "ready") {
      // Honest quiet state: migration/RPC absent or failed — the map keeps working.
      box.innerHTML = `<p class="sub wr-cand-state">${t("غرفة الرصد بانتظار التفعيل", "Signal room awaiting activation")}</p>`;
      return;
    }
    if (!state.candidates.length) {
      box.innerHTML = `<p class="sub wr-cand-state">${t("لا مرشحين قيد الرصد الآن.", "No candidates under watch right now.")}</p>`;
      return;
    }
    box.innerHTML = [...state.candidates]
      .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))
      .map(candidateCard).join("");
    box.querySelectorAll("[data-cand-lat]").forEach(btn => btn.onclick = () => {
      document.body.dataset.view = "map";
      map.setView([Number(btn.dataset.candLat), Number(btn.dataset.candLng)], Math.max(map.getZoom(), 5));
    });
  }

  async function loadCandidates() {
    if (state.candidatesLoading) return;
    state.candidatesLoading = true;
    try {
      const res = await fetch(SUPABASE_URL + "/rest/v1/rpc/public_breaking_candidates", {
        method: "POST",
        headers: { apikey: ANON, "Content-Type": "application/json" },
        body: JSON.stringify({ p_hours: 24 })
      });
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("unexpected candidates payload");
      state.candidates = data;
      state.candidatesState = "ready";
    } catch {
      state.candidates = [];
      state.candidatesState = "unavailable";
    } finally {
      state.candidatesLoading = false;
      renderCandidates();
    }
  }

  async function load() {
    // Candidates refresh with the map (every minute) but never block or break it.
    loadCandidates();
    const [from, to] = range();
    try {
      const res = await fetch(SUPABASE_URL + "/rest/v1/rpc/public_war_room_feed", {
        method: "POST",
        headers: { apikey: ANON, "Content-Type": "application/json" },
        body: JSON.stringify({ p_from: from.toISOString(), p_to: to.toISOString(), p_limit: 300 })
      });
      if (!res.ok) throw new Error(res.status);
      state.items = await res.json();
      state.loaded = true; state.loadFailed = false;
      $("wrUpdated").textContent = t("آخر تحديث ", "Updated ") +
        new Date().toLocaleTimeString(lang === "en" ? "en" : "ar-SA-u-ca-gregory", { hour: "2-digit", minute: "2-digit" });
    } catch { state.loadFailed = true; $("wrUpdated").textContent = t("تعذر التحديث، نعرض آخر بيانات", "Refresh failed, showing last data"); }
    render();
  }

  const visible = () => state.items.filter(it =>
    state.layers.has(it.category) || (it.is_breaking && state.layers.has("breaking")));
  const catOf = it => it.is_breaking ? "breaking" : (CATS[it.category] ? it.category : "politics");
  const titleOf = it => lang === "en" && it.title_en ? it.title_en : it.title;
  const stampOf = (it, options) => {
    const at = Date.parse(it.published_at || "");
    return Number.isFinite(at)
      ? new Date(at).toLocaleString(lang === "en" ? "en" : "ar-SA-u-ca-gregory", options) : "";
  };

  function card(it) {
    const grade = window.WRLDLINE_VERIFICATION.grade(it, lang);
    const upd = it.latest_update
      ? `<p><b>${t("آخر تطور: ", "Latest: ")}</b>${esc(it.latest_update)}</p>` : "";
    const dossier = it.dossier_slug
      ? `<a class="alt" href="dossier/${encodeURIComponent(it.dossier_slug)}.html">${t("ملف الحدث", "Event dossier")}</a>` : "";
    return `<div class="wr-card" dir="${lang === "en" ? "ltr" : "rtl"}">
      ${it.image_url ? `<img src="${esc(it.image_url)}" alt="">` : ""}
      <h3>${esc(titleOf(it))}</h3>
      <p>${esc(it.location_name || it.country || "")} · <span class="${grade.className}" data-verification-state="${grade.state}">${esc(grade.label)}</span> ·
      ${stampOf(it, { dateStyle: "short", timeStyle: "short" })}</p>
      ${upd}
      <div class="links"><a href="https://al-ghaib.us.ci/news/${it.id}">${t("اقرأ الخبر", "Read story")}</a>${dossier}</div></div>`;
  }

  function render() {
    const items = visible();
    // counters: "…" until the first feed arrives, never a false 0
    document.querySelectorAll("[data-count]").forEach(el => {
      const key = el.dataset.count;
      el.textContent = !state.loaded ? "…"
        : key === "breaking"
          ? state.items.filter(i => i.is_breaking).length
          : state.items.filter(i => i.category === key).length;
    });
    // Cluster only near-identical coordinates (same city), never whole
    // regions: at the default regional zoom most events stay single pins.
    markerLayer.clearLayers();
    const zoom = map.getZoom();
    const near = zoom >= 6 ? 0.05 : zoom >= 5 ? 0.12 : 0.3; // degrees
    const groups = [];
    for (const it of items) {
      const group = groups.find(g =>
        Math.abs(g[0].latitude - it.latitude) <= near &&
        Math.abs(g[0].longitude - it.longitude) <= near);
      if (group) group.push(it); else groups.push([it]);
    }
    for (const group of groups) {
      if (group.length > 1) {
        const lat = group.reduce((s, i) => s + i.latitude, 0) / group.length;
        const lng = group.reduce((s, i) => s + i.longitude, 0) / group.length;
        const cats = [...new Set(group.map(i => CATS[catOf(i)].color))].slice(0, 4)
          .map(c => `<i style="background:${c}"></i>`).join("");
        L.marker([lat, lng], { icon: L.divIcon({ className: "", iconSize: [28, 28],
          html: `<div class="wr-cluster" style="width:28px;height:28px">${group.length}<span class="cats">${cats}</span></div>` }) })
          .on("click", () => map.setView([lat, lng], Math.min(map.getZoom() + 2, 7)))
          .addTo(markerLayer);
      } else {
        const it = group[0], color = CATS[catOf(it)].color;
        L.marker([it.latitude, it.longitude], { icon: L.divIcon({ className: "", iconSize: [18, 18],
          html: `<div class="wr-pin" style="width:18px;height:18px;color:${color}"><span class="ring"></span><span class="core" style="background:${color}"></span></div>` }) })
          .bindPopup(card(it), { maxWidth: 340 }).addTo(markerLayer);
      }
    }
    // sidebar: what changed in the last hour, else latest in window
    const hourAgo = Date.now() - 36e5;
    const recent = items.filter(i => new Date(i.published_at) > hourAgo);
    const list = (recent.length ? recent : items).slice(0, 30);
    $("wrSideTitle").textContent = recent.length || !state.loaded
      ? t("وش تغيّر آخر ساعة", "What changed in the last hour")
      : t("أحدث الأحداث على الخريطة", "Latest events on the map");
    $("wrSideSub").textContent = !state.loaded
      ? (state.loadFailed ? t("تعذر تحميل الأحداث الآن", "Events could not load right now")
                          : t("جارٍ تحميل الأحداث الحية…", "Loading live events…"))
      : t(`${items.length} حدثاً حياً على الخريطة`, `${items.length} live events on the map`);
    if (!state.loaded) {
      $("wrList").innerHTML = `<p class="sub">${state.loadFailed
        ? t("تعذر التحميل؛ سنعيد المحاولة تلقائياً.", "Loading failed; we will retry automatically.")
        : t("جارٍ تحميل الأحداث الحية…", "Loading live events…")}</p>`;
      return;
    }
    $("wrList").innerHTML = list.map(it => `
      <button class="wr-item" data-id="${it.id}">
        <span class="wr-meta"><span class="wr-dot" style="background:${CATS[catOf(it)].color}"></span>
        ${esc(t(CATS[catOf(it)].ar, CATS[catOf(it)].en))}
        ${it.is_breaking ? `<span class="wr-badge breaking">${t("عاجل", "Breaking")}</span>` : ""}
        <span>${stampOf(it, { hour: "2-digit", minute: "2-digit" })}</span></span>
        <h3>${esc(titleOf(it))}</h3>
        <span class="wr-meta">${esc(it.location_name || it.country || "")}</span>
      </button>`).join("") ||
      `<p class="sub">${t("لا أحداث في هذه الفترة.", "No events in this period.")}</p>`;
    document.querySelectorAll(".wr-item").forEach(btn => btn.onclick = () => {
      const it = state.items.find(i => i.id === btn.dataset.id);
      if (!it) return;
      document.body.dataset.view = "map";
      map.setView([it.latitude, it.longitude], Math.max(map.getZoom(), 5));
      L.popup({ maxWidth: 340 }).setLatLng([it.latitude, it.longitude]).setContent(card(it)).openOn(map);
    });
  }

  document.querySelectorAll("[data-layer]").forEach(btn => btn.onclick = () => {
    const key = btn.dataset.layer;
    state.layers.has(key) ? state.layers.delete(key) : state.layers.add(key);
    btn.setAttribute("aria-pressed", state.layers.has(key));
    render();
  });
  const todayStr = () => { const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  $("wrDay").value = todayStr();
  $("wrDay").max = todayStr();
  document.querySelectorAll("[data-window]").forEach(btn => btn.onclick = () => {
    state.window = btn.dataset.window; state.day = null; $("wrDay").value = todayStr();
    document.querySelectorAll("[data-window]").forEach(b => b.setAttribute("aria-pressed", b === btn));
    load();
  });
  $("wrDay").onchange = e => { state.day = e.target.value || null; load(); };
  $("wrLang").onclick = () => {
    lang = lang === "en" ? "ar" : "en";
    localStorage.setItem("wrldline:language", lang);
    location.reload();
  };
  document.querySelectorAll("[data-view-btn]").forEach(btn => btn.onclick = () => {
    document.body.dataset.view = btn.dataset.viewBtn;
    setTimeout(() => map.invalidateSize(), 60);
  });

  if (lang === "en") {
    document.documentElement.lang = "en"; document.documentElement.dir = "ltr";
    document.title = "Live War Room | WRLDLINE NEWS";
    $("wrTitle").textContent = "Live War Room";
    $("wrLang").textContent = "العربية";
    document.querySelectorAll("[data-en]").forEach(el => el.textContent = el.dataset.en);
  }
  load();
  setInterval(load, 60000);
})();

// Knowledge overlay toggle: map first, reference only on reader request
(function(){var b=document.getElementById('wrKnow');if(!b)return;
var wk=document.querySelector('.wr-layout>.wk');
if(wk&&!wk.querySelector('.wr-know-close')){var c=document.createElement('button');c.type='button';c.className='wr-btn wr-know-close';c.textContent='✕ إغلاق';c.addEventListener('click',function(){document.body.classList.remove('wr-know-open');b.setAttribute('aria-expanded','false');});wk.prepend(c);}
b.addEventListener('click',function(){var open=document.body.classList.toggle('wr-know-open');b.setAttribute('aria-expanded',open?'true':'false');});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){document.body.classList.remove('wr-know-open');b.setAttribute('aria-expanded','false');}});
})();
