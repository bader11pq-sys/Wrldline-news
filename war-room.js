(() => {
  const SUPABASE_URL = "https://vmaxbnogmmfyrcucapnq.supabase.co";
  const ANON = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  // Section decides pin SIZE only (and stays in the card + filter chips);
  // colour is the severity index below, so red always means danger.
  const CATS = {
    politics:  { ar: "سياسة", en: "Politics", size: 22 },
    rights:    { ar: "حقوق وحريات", en: "Rights & freedoms", size: 20 },
    economy:   { ar: "اقتصاد", en: "Economy", size: 17 },
    tech:      { ar: "تقنية", en: "Tech", size: 14 },
    breaking:  { ar: "عاجل", en: "Breaking", size: 22 }
  };
  /*
   * Severity index (0-100), declared rule — also explained to readers in
   * "How to read signals". Computed only from fields the story carries:
   *   base by event_type (conflict/strike/violence 45, military 40,
   *     humanitarian 32, security/defence 30, detention/protest 26,
   *     policy/diplomacy/decision/report 12, economy/trade/financing 8…);
   *     if event_type is missing or low but the text itself reports
   *     strikes/drones/clashes/shooting, the base rises to 30;
   *   + casualties parsed from title/summary (deaths ≥100:+35, ≥20:+28,
   *     ≥5:+20, ≥1 or death reported:+12-14; wounded up to +18);
   *   + famine/displacement/refugees +18; torture/execution +10;
   *   + escalation signals (war, airstrike, missile, drone, clashes,
   *     attack, escalation, nuclear, blockade, threat) +5 each, cap +20;
   *   + breaking +15, exclusive +5, stored risk_level high/critical +10/+18.
   * Bands: ≥70 critical (red), ≥45 high (orange), ≥25 elevated (yellow),
   * below that calm (blue). It is an editorial signal from the text,
   * not a field assessment.
   * Time decay (declared): the displayed score is the original score
   * faded by age — full strength for the first hour after publication,
   * then halving every 6 hours (factor 0.5^((ageHours-1)/6)), so a
   * critical 80 reads 80 at 1h, 40 at 7h, 20 at 13h, ~6 at 24h and
   * the pin cools to calm within about a day. The original score stays
   * in the event card. Viewing a past day decays as of that day's end,
   * not as of today.
   */
  const DECAY_FULL_HOURS = 1, DECAY_HALF_LIFE_HOURS = 6;
  const decayFactor = ageHours => ageHours <= DECAY_FULL_HOURS ? 1
    : Math.pow(0.5, (ageHours - DECAY_FULL_HOURS) / DECAY_HALF_LIFE_HOURS);
  const SEVERITY = [
    { key: "critical", min: 70, ar: "خطورة قصوى", en: "Critical", color: "#e5484d" },
    { key: "high",     min: 45, ar: "خطورة عالية", en: "High", color: "#ff7847" },
    { key: "elevated", min: 25, ar: "خطورة متوسطة", en: "Elevated", color: "#e8b64c" },
    { key: "calm",     min: 0,  ar: "هادئ", en: "Calm", color: "#5b8def" }
  ];
  const EVENT_BASE = { conflict: 45, strike: 45, violence: 45, military: 40,
    humanitarian: 32, security: 30, defense: 30, defence: 30, detention: 26,
    protest: 26, exchange: 14, policy: 12, diplomacy: 12, decision: 12,
    report: 12, statement: 10, summit: 10, agreement: 10, court: 10,
    judicial: 10, markets: 10, economy: 8, trade: 8, financing: 8,
    regulation: 8, licence: 6, license: 6 };
  const ESCALATION = [/حرب|\bwar\b/i, /غار[ةه]|قصف|airstrike|bomb/i,
    /صاروخ|missile|rocket/i, /مسيّ?ر|drone/i, /اشتباك|clash|fighting/i,
    /هجوم|attack|اجتياح|invasion/i, /تصعيد|escalat/i, /نووي|nuclear/i,
    /حصار|blockade/i, /تهديد|يهدد|threat/i];
  function severityOf(it, atMs = Date.now()) {
    const text = [it.title, it.title_en, it.summary, it.latest_update,
      ...(Array.isArray(it.topics) ? it.topics : [])].join(" ").toLowerCase();
    let score = EVENT_BASE[String(it.event_type || "").toLowerCase()] ?? 10;
    if (score <= 12 && /غار[ةه]|قصف|مسيّ?ر|اشتباك|إطلاق النار|يُطلق عليهم النار|airstrike|drone|clash|shooting/i.test(text))
      score = 30;
    const num = re => { let m, best = 0;
      while ((m = re.exec(text))) best = Math.max(best, parseInt(m[1].replace(/,/g, ""), 10) || 0);
      return best; };
    const deaths = Math.max(
      num(/(\d[\d,]*)\s*(?:قتيل|قتلى|شهيد|killed|dead|deaths?)/g),
      num(/(?:قتلت|قتل|مقتل|killed)\s*(\d+)/g));
    const wounded = num(/(\d[\d,]*)\s*(?:جريح|مصاب|wounded|injured)/g);
    score += deaths >= 100 ? 35 : deaths >= 20 ? 28 : deaths >= 5 ? 20
      : deaths >= 1 ? 14 : /قتيل|قتلى|مقتل|يموت|وفاة|killed|deaths?/.test(text) ? 12 : 0;
    score += wounded >= 100 ? 18 : wounded >= 20 ? 14 : wounded >= 5 ? 10 : wounded >= 1 ? 6 : 0;
    if (/مجاعة|famine|نزوح|نازح|تهجير|displac|لاجئ/.test(text)) score += 18;
    if (/تعذيب|torture|إعدام|execution/.test(text)) score += 10;
    score += Math.min(20, 5 * ESCALATION.filter(re => re.test(text)).length);
    if (it.is_breaking) score += 15;
    if (it.is_exclusive) score += 5;
    const risk = String(it.risk_level || "").toLowerCase();
    if (risk === "critical") score += 18; else if (risk === "high") score += 10;
    const original = Math.min(100, score);
    const published = Date.parse(it.published_at || "");
    const ageHours = Number.isFinite(published)
      ? Math.max(0, (atMs - published) / 36e5) : 0;
    const factor = decayFactor(ageHours);
    score = Math.round(original * factor);
    const band = SEVERITY.find(b => score >= b.min);
    return { score, original, ageHours, factor, ...band };
  }
  const sizeOf = it => (CATS[it.category] || { size: 16 }).size;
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
    candidates: [], candidatesState: "waiting", candidatesLoading: false,
    popupOpen: false, renderPending: false };
  const $ = id => document.getElementById(id);

  // Default view: the Arab region and its surroundings (MENA + Europe).
  // Latitude bounds keep Antarctica off the map entirely.
  const REGION_BOUNDS = L.latLngBounds([13, -13], [48, 63]);
  const WORLD_BOUNDS = L.latLngBounds([-56, -168], [80, 180]);
  // Narrow screens: a tap on a cluster must open its story list, never
  // read as a double-tap zoom that moves the map away from the reader.
  // Pinch and the +/- buttons still zoom there.
  const narrowMap = () => window.matchMedia("(max-width: 860px)").matches;
  const map = L.map("warMap", {
    worldCopyJump: true, zoomControl: true, minZoom: 2,
    doubleClickZoom: !narrowMap(),
    maxBounds: L.latLngBounds([-60, -190], [85, 190]), maxBoundsViscosity: 1.0
  }).fitBounds(REGION_BOUNDS, { padding: [8, 8] });
  let wasNarrow = narrowMap();
  window.addEventListener("resize", () => {
    const narrow = narrowMap();
    if (narrow) map.doubleClickZoom.disable(); else map.doubleClickZoom.enable();
    // Crossing the breakpoint rebinds popups with the other size/padding;
    // render() itself waits while a popup is open.
    if (narrow !== wasNarrow) { wasNarrow = narrow; render(); }
  });
  // Popup sizing/padding by map width: on a narrow map the wide 96px
  // auto-pan padding forces a big pan to fit the card, and that pan's
  // moveend used to re-render markers and close the popup it just opened.
  const popupOpts = maxWidth => narrowMap()
    ? { maxWidth: Math.min(maxWidth, map.getSize().x - 24), className: "wr-popup",
        autoPanPaddingTopLeft: [8, 12], autoPanPaddingBottomRight: [8, 12] }
    : { maxWidth, className: "wr-popup",
        autoPanPaddingTopLeft: [12, 96], autoPanPaddingBottomRight: [12, 96] };
  // Selected framing reads gold at a glance; the map opens on Region.
  const setScope = name => {
    $("wrRegion").classList.toggle("is-active", name === "region");
    $("wrRegion").setAttribute("aria-pressed", name === "region");
    $("wrWorld").classList.toggle("is-active", name === "world");
    $("wrWorld").setAttribute("aria-pressed", name === "world");
  };
  $("wrRegion").onclick = () => { setScope("region"); map.fitBounds(REGION_BOUNDS, { padding: [8, 8] }); };
  $("wrWorld").onclick = () => { setScope("world"); map.fitBounds(WORLD_BOUNDS, { padding: [4, 4] }); };
  fetch("vendor/natural-earth-countries-110m-v5.1.2.geojson").then(r => r.json()).then(geo => {
    L.geoJSON(geo, { style: { color: "#2c4a7c", weight: .7, fillColor: "#12294d", fillOpacity: 1 } }).addTo(map);
    render();
  }).catch(() => render());
  const markerLayer = L.layerGroup().addTo(map);
  // render() clears and recreates every marker, and removing the marker
  // that owns an open popup closes that popup. So while a popup is open
  // (or auto-panning into view, which fires moveend) rendering waits
  // until the reader closes it — otherwise one tap on a narrow map
  // panned the map and the story list vanished before it could be read.
  map.on("autopanstart", () => { state.popupOpen = true; });
  map.on("popupopen", () => { state.popupOpen = true; document.body.classList.add("wr-popup-open"); });
  map.on("popupclose", () => {
    state.popupOpen = false;
    document.body.classList.remove("wr-popup-open");
    if (state.renderPending) { state.renderPending = false; render(); }
  });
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

  // Decay reference: now for live windows; a past day decays as of its end.
  const decayRef = () => state.day
    ? Math.min(Date.now(), Date.parse(state.day + "T00:00:00") + 864e5)
    : Date.now();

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

  const EVENT_TYPES = {
    earthquake: ["زلزال", "Earthquake"], airspace_drop: ["تراجع حركة الطيران", "Airspace drop"],
    oil_move: ["حركة أسعار النفط", "Oil price move"], missile: ["إطلاق صاروخي", "Missile launch"],
    airstrike: ["غارة جوية", "Airstrike"], explosion: ["انفجار", "Explosion"],
    naval: ["حادث ملاحي", "Naval incident"], tanker: ["حادث ناقلة", "Tanker incident"],
    protest: ["احتجاجات", "Protests"], election: ["انتخابات", "Election"],
    ceasefire: ["وقف إطلاق نار", "Ceasefire"], sanctions: ["عقوبات", "Sanctions"],
  };
  const eventLabel = (type) => EVENT_TYPES[type] ? t(EVENT_TYPES[type][0], EVENT_TYPES[type][1]) : "";
  // Raw signal titles arrive as "earthquake — 11 km NW of …": never show
  // the machine prefix to readers; replace it with the human label.
  function humanTitle(c) {
    let title = (lang === "en" ? c.title_en || c.title_ar : c.title_ar || c.title_en) || "";
    const m = title.match(/^([a-z][a-z0-9_]*)\s*[—–-]\s*(.+)$/i);
    if (m && EVENT_TYPES[m[1].toLowerCase()]) {
      const label = eventLabel(m[1].toLowerCase());
      title = lang === "en" ? `${label} — ${m[2]}` : `${label}: ${m[2]}`;
    }
    return title;
  }
  // Existing candidates may carry the old raw USGS place in title_ar
  // ("زلزال بقوة 4.9 قرب 64 km NE of Ossora, Russia"). Render Arabic only:
  // distance/direction in Arabic, country in Arabic, city dropped (the
  // precise place stays behind the source link). New rows are already
  // Arabic from signal_watch.py; this guards the stored ones.
  const PLACE_AR = {"russia": "روسيا", "iran": "إيران", "turkey": "تركيا", "türkiye": "تركيا", "philippines": "الفلبين", "indonesia": "إندونيسيا", "japan": "اليابان", "japan region": "اليابان", "mexico": "المكسيك", "peru": "بيرو", "chile": "تشيلي", "argentina": "الأرجنتين", "papua new guinea": "بابوا غينيا الجديدة", "fiji islands": "جزر فيجي", "the fiji islands": "جزر فيجي", "easter island": "جزيرة القيامة", "alaska": "ألاسكا", "hawaii": "هاواي", "california": "كاليفورنيا", "nevada": "نيفادا", "greece": "اليونان", "italy": "إيطاليا", "spain": "إسبانيا", "portugal": "البرتغال", "morocco": "المغرب", "algeria": "الجزائر", "egypt": "مصر", "saudi arabia": "السعودية", "yemen": "اليمن", "iraq": "العراق", "syria": "سوريا", "lebanon": "لبنان", "jordan": "الأردن", "afghanistan": "أفغانستان", "pakistan": "باكستان", "india": "الهند", "nepal": "نيبال", "china": "الصين", "taiwan": "تايوان", "new zealand": "نيوزيلندا", "australia": "أستراليا", "solomon islands": "جزر سليمان", "vanuatu": "فانواتو", "tonga": "تونغا", "samoa": "ساموا", "guam": "غوام", "puerto rico": "بورتوريكو", "dominican republic": "الدومينيكان", "haiti": "هايتي", "guatemala": "غواتيمالا", "nicaragua": "نيكاراغوا", "costa rica": "كوستاريكا", "panama": "بنما", "colombia": "كولومبيا", "ecuador": "الإكوادور", "bolivia": "بوليفيا", "venezuela": "فنزويلا", "iceland": "آيسلندا", "romania": "رومانيا", "bulgaria": "بلغاريا", "serbia": "صربيا", "croatia": "كرواتيا", "albania": "ألبانيا", "myanmar": "ميانمار", "thailand": "تايلاند", "vietnam": "فيتنام", "south korea": "كوريا الجنوبية", "north korea": "كوريا الشمالية", "mongolia": "منغوليا", "kazakhstan": "كازاخستان", "kyrgyzstan": "قرغيزستان", "tajikistan": "طاجيكستان", "uzbekistan": "أوزبكستان", "turkmenistan": "تركمانستان", "azerbaijan": "أذربيجان", "armenia": "أرمينيا", "georgia": "جورجيا", "ethiopia": "إثيوبيا", "kenya": "كينيا", "tanzania": "تنزانيا", "south africa": "جنوب أفريقيا", "madagascar": "مدغشقر", "canada": "كندا", "united states": "الولايات المتحدة"};
  const DIRECTION_AR = {"N": "شمال", "NNE": "شمال شمال شرق", "NE": "شمال شرق", "ENE": "شرق شمال شرق", "E": "شرق", "ESE": "شرق جنوب شرق", "SE": "جنوب شرق", "SSE": "جنوب جنوب شرق", "S": "جنوب", "SSW": "جنوب جنوب غرب", "SW": "جنوب غرب", "WSW": "غرب جنوب غرب", "W": "غرب", "WNW": "غرب شمال غرب", "NW": "شمال غرب", "NNW": "شمال شمال غرب", "north": "شمال", "northeast": "شمال شرق", "east": "شرق", "southeast": "جنوب شرق", "south": "جنوب", "southwest": "جنوب غرب", "west": "غرب", "northwest": "شمال غرب"};
  function arabicQuakeTitle(title) {
    const m = String(title || "").match(/^زلزال بقوة ([\d.]+) قرب (.+)$/);
    if (!m || !/[A-Za-z]/.test(m[2])) return title;
    const place = m[2].trim();
    const dist = place.match(/^(\d+)\s*km\s+([NSEW]{1,3})\s+of\s+.+?,\s*(.+)$/);
    if (dist) {
      const country = PLACE_AR[dist[3].trim().toLowerCase()];
      const where = country ? `في ${country}` : "في منطقة مرصودة";
      return `زلزال بقوة ${m[1]} ${where}، على بعد ${dist[1]} كم ${DIRECTION_AR[dist[2]] || ""} من مدينة قريبة`;
    }
    const rel = place.match(/^(north|south|east|west|northeast|southeast|southwest|northwest)(?:ern)?\s+of\s+(?:the\s+)?(.+)$/i);
    if (rel) {
      const country = PLACE_AR[rel[2].trim().toLowerCase()];
      if (country) return `زلزال بقوة ${m[1]} ${DIRECTION_AR[rel[1].toLowerCase()] || ""} ${country}`;
    }
    const tail = place.split(",").pop().trim().toLowerCase();
    const country = PLACE_AR[tail] || PLACE_AR[place.toLowerCase()];
    return `زلزال بقوة ${m[1]} ${country ? `في ${country}` : "في منطقة مرصودة"}`;
  }
  const plural = (n, one, two, few, many) => {
    if (lang === "en") return `${n} ${n === 1 ? one : many}`;
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return `${n} ${few}`;
    return `${n} ${many}`;
  };

  function candidateCard(c) {
    const title = lang === "ar" ? arabicQuakeTitle(humanTitle(c)) : humanTitle(c);
    const place = [lang === "ar" && !/[\u0600-\u06FF]/.test(c.place_name || "") ? "" : c.place_name, c.country_code].filter(Boolean).join(" · ");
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
        const rawArabic = /[\u0600-\u06FF]/.test(s.title || "");
        const label = lang === "ar" && !rawArabic ? "إشارة رصد" : (s.source_name || t("إشارة رصد", "Watch signal"));
        const source = url
          ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`
          : esc(label);
        const when = fmtTime(s.signal_at, { hour: "2-digit", minute: "2-digit" });
        const showTitle = s.title && (lang === "en" || rawArabic);
        return `<li>${source}${when ? ` <span class="wr-cand-when">${esc(when)}</span>` : ""}
          ${showTitle ? `<span class="wr-cand-title" dir="auto">${esc(s.title)}</span>` : ""}</li>`;
      }).join("");
      return `<div class="wr-cand-layer"><h4>${esc(name)} <b>${group.length}</b></h4><ul>${rows}</ul></div>`;
    }).join("");
    return `<article class="wr-cand" data-status="${esc(c.status || "watching")}">
      <div class="wr-cand-tags">
        <span class="wr-badge wr-cand-watch">${t("مرشح قيد الرصد — ليس خبراً مؤكداً", "Candidate under watch — not confirmed news")}</span>
        ${status ? `<span class="wr-badge wr-cand-status">${esc(t(status.ar, status.en))}</span>` : ""}
      </div>
      <h3 dir="auto">${esc(title)}</h3>
      <p class="wr-cand-meta">${esc(place)}${place && lastSeen ? " · " : ""}${lastSeen ? esc(t("آخر إشارة ", "Last signal ") + lastSeen) : ""}${firstSeen ? esc(t(" · أول رصد ", " · First seen ") + firstSeen) : ""}</p>
      <div class="wr-cand-score" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(score)}"
        aria-label="${t("درجة الرصد", "Watch score")}">
        <span class="wr-cand-score-fill" style="--score:${score}%"></span>
      </div>
      <p class="wr-cand-meta">${t("الدرجة", "Score")} <b>${Math.round(score)}</b> ·
        ${plural(Number(c.layer_count) || 0, t("طبقة واحدة", "layer"), "طبقتان", "طبقات", t("طبقة", "layers"))} ·
        ${plural(Number(c.signal_count) || 0, t("إشارة واحدة", "signal"), "إشارتان", "إشارات", t("إشارة", "signals"))} ·
        ${plural(Number(c.domain_count) || 0, t("نطاق واحد", "domain"), "نطاقان", "نطاقات", t("نطاقاً", "domains"))}${eventLabel(c.event_type) ? ` · ${esc(eventLabel(c.event_type))}` : ""}</p>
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
  const catOf = it => CATS[it.category] && it.category !== "breaking" ? it.category : "politics";
  const titleOf = it => lang === "en" && it.title_en ? it.title_en : it.title;
  const stampOf = (it, options) => {
    const at = Date.parse(it.published_at || "");
    return Number.isFinite(at)
      ? new Date(at).toLocaleString(lang === "en" ? "en" : "ar-SA-u-ca-gregory", options) : "";
  };

  function card(it) {
    const grade = window.WRLDLINE_VERIFICATION.grade(it, lang);
    const sev = severityOf(it, decayRef());
    const sevText = sev.score < sev.original
      ? `${t(sev.ar, sev.en)} ${sev.score} (${t("الأصلية", "original")} ${sev.original})`
      : `${t(sev.ar, sev.en)} ${sev.score}`;
    const upd = it.latest_update
      ? `<p><b>${t("آخر تطور: ", "Latest: ")}</b>${esc(it.latest_update)}</p>` : "";
    const dossier = it.dossier_slug
      ? `<a class="alt" href="dossier/${encodeURIComponent(it.dossier_slug)}.html">${t("ملف الحدث", "Event dossier")}</a>` : "";
    const live = it.live_event_slug
      ? `<a class="alt" href="live-event.html?slug=${encodeURIComponent(it.live_event_slug)}">${t("الحدث الحي", "Live event")}</a>` : "";
    const correction = it.correction_note
      ? `<p class="wr-correction"><b>${t("تصحيح منشور: ", "Published correction: ")}</b>${esc(it.correction_note)}</p>` : "";
    return `<div class="wr-card" dir="${lang === "en" ? "ltr" : "rtl"}">
      ${it.image_url ? `<img src="${esc(it.image_url)}" alt="">` : ""}
      <h3>${esc(titleOf(it))}</h3>
      <p>${esc(it.location_name || it.country || "")} · ${esc(t(CATS[catOf(it)].ar, CATS[catOf(it)].en))} ·
      <span class="wr-sev" style="color:${sev.color}">● ${esc(sevText)}</span> ·
      <span class="${grade.className}" data-verification-state="${grade.state}">${esc(grade.label)}</span> ·
      ${stampOf(it, { dateStyle: "short", timeStyle: "short" })}</p>
      ${upd}${correction}
      <div class="links"><a href="https://al-ghaib.us.ci/news/${it.id}">${t("اقرأ الخبر", "Read story")}</a>${dossier}${live}</div></div>`;
  }

  // Cluster click lists every story in the cluster, severity then time.
  function clusterCard(group, ref) {
    const rows = group
      .map(it => ({ it, sev: severityOf(it, ref) }))
      .sort((a, b) => b.sev.score - a.sev.score ||
        Date.parse(b.it.published_at || 0) - Date.parse(a.it.published_at || 0))
      .map(({ it, sev }) => `<li>
        <a href="https://al-ghaib.us.ci/news/${it.id}">${esc(titleOf(it))}</a>
        <span class="wr-cluster-meta">
          <span class="wr-dot" style="background:${sev.color};width:${Math.round(sizeOf(it) / 2)}px;height:${Math.round(sizeOf(it) / 2)}px"></span>
          ${esc(t(CATS[catOf(it)].ar, CATS[catOf(it)].en))} ·
          <span style="color:${sev.color}">${esc(t(sev.ar, sev.en))} ${sev.score}${sev.score < sev.original ? ` (${t("الأصلية", "original")} ${sev.original})` : ""}</span> ·
          ${stampOf(it, { dateStyle: "short", timeStyle: "short" })}
        </span></li>`).join("");
    const place = group[0].location_name || group[0].country || "";
    return `<div class="wr-card wr-cluster-card" dir="${lang === "en" ? "ltr" : "rtl"}">
      <h3>${esc(place)}${place ? " · " : ""}${group.length} ${t("أخبار هنا", "stories here")}</h3>
      <ul class="wr-cluster-list">${rows}</ul></div>`;
  }

  function render() {
    if (state.popupOpen) { state.renderPending = true; return; }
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
    const ref = decayRef();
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
        const sevs = group.map(it => severityOf(it, ref)).sort((a, b) => b.score - a.score);
        const dots = sevs.slice(0, 4).map(v => `<i style="background:${v.color}"></i>`).join("");
        L.marker([lat, lng], { icon: L.divIcon({ className: "", iconSize: [30, 30],
          html: `<div class="wr-cluster" title="${esc(t(sevs[0].ar, sevs[0].en))} ${sevs[0].score}" style="width:30px;height:30px;border-color:${sevs[0].color};color:${sevs[0].color}">${group.length}<span class="cats">${dots}</span></div>` }) })
          .bindPopup(clusterCard(group, ref), popupOpts(360))
          .addTo(markerLayer);
      } else {
        const it = group[0], sev = severityOf(it, ref), size = sizeOf(it);
        L.marker([it.latitude, it.longitude], { icon: L.divIcon({ className: "", iconSize: [size, size],
          html: `<div class="wr-pin" title="${esc(t(sev.ar, sev.en))} ${sev.score} · ${esc(t(CATS[catOf(it)].ar, CATS[catOf(it)].en))}" style="width:${size}px;height:${size}px;color:${sev.color}"><span class="ring"></span><span class="core" style="background:${sev.color}"></span></div>` }) })
          .bindPopup(card(it), popupOpts(340)).addTo(markerLayer);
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
    $("wrList").innerHTML = list.map(it => { const sev = severityOf(it, ref); return `
      <button class="wr-item" data-id="${it.id}">
        <span class="wr-meta"><span class="wr-dot" style="background:${sev.color};width:${Math.round(sizeOf(it) / 2)}px;height:${Math.round(sizeOf(it) / 2)}px"></span>
        ${esc(t(CATS[catOf(it)].ar, CATS[catOf(it)].en))} · <span style="color:${sev.color}">${esc(t(sev.ar, sev.en))} ${sev.score}</span>
        ${it.is_breaking ? `<span class="wr-badge breaking">${t("عاجل", "Breaking")}</span>` : ""}
        <span>${stampOf(it, { hour: "2-digit", minute: "2-digit" })}</span></span>
        <h3>${esc(titleOf(it))}</h3>
        ${it.correction_note ? `<span class="wr-meta wr-correction">${t("تم التصحيح", "Corrected")}</span>` : ""}
        <span class="wr-meta">${esc(it.location_name || it.country || "")}</span>
      </button>`; }).join("") ||
      `<p class="sub">${t("لا أحداث في هذه الفترة.", "No events in this period.")}</p>`;
    document.querySelectorAll(".wr-item").forEach(btn => btn.onclick = () => {
      const it = state.items.find(i => i.id === btn.dataset.id);
      if (!it) return;
      document.body.dataset.view = "map";
      map.setView([it.latitude, it.longitude], Math.max(map.getZoom(), 5));
      L.popup(popupOpts(340)).setLatLng([it.latitude, it.longitude]).setContent(card(it)).openOn(map);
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
  // Time window: gold fill marks the chosen period, like Map/Region.
  // Picking a specific day clears the window choice, so no period
  // chip reads selected while a single day is showing.
  const syncWindowBtns = () => document.querySelectorAll("[data-window]").forEach(b => {
    const active = !state.day && b.dataset.window === state.window;
    b.classList.toggle("is-active", active);
    b.setAttribute("aria-pressed", active);
  });
  document.querySelectorAll("[data-window]").forEach(btn => btn.onclick = () => {
    state.window = btn.dataset.window; state.day = null; $("wrDay").value = todayStr();
    syncWindowBtns();
    load();
  });
  syncWindowBtns();
  $("wrDay").onchange = e => { state.day = e.target.value || null; syncWindowBtns(); load(); };
  // Chip-row scroll hint (narrow): show the chevron only while more
  // section chips remain past the edge; hide it at the end of the
  // row and when everything fits. RTL scrollLeft runs negative, so
  // distance travelled is its absolute value in both directions.
  const chipsRow = document.querySelector(".wr-controls");
  const chipsMore = $("wrControlsMore");
  const syncChipsMore = () => {
    if (!chipsRow || !chipsMore) return;
    const remaining = chipsRow.scrollWidth - chipsRow.clientWidth - Math.abs(chipsRow.scrollLeft);
    chipsMore.classList.toggle("is-visible", remaining > 2);
  };
  if (chipsRow) {
    chipsRow.addEventListener("scroll", syncChipsMore, { passive: true });
    if (chipsMore) chipsMore.onclick = () => {
      const dir = document.documentElement.dir === "rtl" ? -1 : 1;
      chipsRow.scrollBy({ left: dir * Math.max(140, chipsRow.clientWidth * .6), behavior: "smooth" });
    };
    window.addEventListener("resize", syncChipsMore);
    if (window.ResizeObserver) new ResizeObserver(syncChipsMore).observe(chipsRow);
    // counts landing in the chips change the row's scroll width
    if (window.MutationObserver) new MutationObserver(syncChipsMore)
      .observe(chipsRow, { childList: true, characterData: true, subtree: true });
    syncChipsMore();
    setTimeout(syncChipsMore, 600);
  }
  $("wrLang").onclick = () => {
    lang = lang === "en" ? "ar" : "en";
    localStorage.setItem("wrldline:language", lang);
    location.reload();
  };
  // Mobile Map / Latest-changes tabs: gold fill marks the open view.
  const syncViewBtns = () => document.querySelectorAll("[data-view-btn]").forEach(b => {
    const active = b.dataset.viewBtn === document.body.dataset.view;
    b.classList.toggle("is-active", active);
    b.setAttribute("aria-pressed", active);
  });
  document.querySelectorAll("[data-view-btn]").forEach(btn => btn.onclick = () => {
    document.body.dataset.view = btn.dataset.viewBtn;
    syncViewBtns();
    setTimeout(() => map.invalidateSize(), 60);
  });
  syncViewBtns();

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
