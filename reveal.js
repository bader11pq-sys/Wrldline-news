/* WRLDLINE private reveal.
 *
 * Owner-only by construction: the copy and the addressee both live in the
 * database behind row-level security (see the private_reveal migration), so
 * nothing personal is bundled here and a visitor without a row sees nothing.
 *
 * Acknowledgement happens only when the reader deliberately opens the seal.
 * Loading the page never marks the reveal as seen, so it stays available until
 * the addressee actually opens it.
 */
(function () {
  "use strict";

  const CSS = `
  .wlr-veil{position:fixed;inset:0;background:rgba(6,14,24,.72);display:flex;align-items:center;justify-content:center;padding:18px;z-index:2147483000}
  .wlr-card{width:min(520px,100%);background:#fffdf7;color:#12202e;border-radius:18px;padding:30px 26px 24px;text-align:center;position:relative;
    border:1px solid rgba(201,162,39,.35);box-shadow:0 24px 70px rgba(4,10,18,.45);
    font-family:"IBM Plex Sans Arabic","Noto Kufi Arabic","Segoe UI",system-ui,sans-serif}
  .wlr-close{position:absolute;top:10px;inset-inline-start:14px;border:0;background:transparent;font-size:22px;line-height:1;color:#68737f;cursor:pointer;padding:6px}
  .wlr-seal{width:104px;height:104px;margin:4px auto 14px;border-radius:50%;border:2px solid #c9a227;cursor:pointer;color:#c9a227;
    background:radial-gradient(circle at 34% 30%,#1b3049,#0a1624 70%);display:flex;align-items:center;justify-content:center;
    font-weight:800;font-size:13px;line-height:1.5;letter-spacing:0;
    box-shadow:0 0 0 6px rgba(201,162,39,.10), inset 0 0 22px rgba(201,162,39,.18)}
  .wlr-seal:focus-visible{outline:3px solid #c9a227;outline-offset:4px}
  .wlr-kicker{font-size:12px;color:#8a6f14;font-weight:700;margin-bottom:8px}
  .wlr-title{margin:0 0 10px;font-size:24px;color:#0a1624;font-weight:800}
  .wlr-note{margin:0 auto;max-width:38ch;font-size:15px;line-height:1.9;color:#26333f}
  .wlr-hidden{display:none}
  .wlr-actions{display:flex;gap:10px;justify-content:center;margin-top:18px;flex-wrap:wrap}
  .wlr-btn{border:0;border-radius:10px;padding:11px 18px;font-size:14px;font-weight:600;cursor:pointer;font-family:inherit}
  .wlr-primary{background:#0a1624;color:#fff}
  .wlr-ghost{background:transparent;color:#4a5866;border:1px solid rgba(10,22,36,.14)}
  @media (max-width:520px){.wlr-card{padding:26px 18px 20px}.wlr-note{font-size:14px}.wlr-title{font-size:21px}}
  `;

  const SESSION_KEY = "sb-vmaxbnogmmfyrcucapnq-auth-token";
  const RETRY_MS = 1500;

  /* The site's auth lives in script.js, inside its own closure: there is no
     global client to reuse, and creating a second one would put two GoTrue
     clients on the same storage key. So this reads the session the site has
     already persisted and speaks to the same REST backend the rest of the site
     uses. It never stores, refreshes or rewrites the session, never sends the
     token anywhere else, and never logs it. */
  function readSession() {
    try {
      const raw = window.localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const token = parsed && parsed.access_token;
      const user = parsed && parsed.user;
      if (!token || !user || !user.id) return null;
      return { token: token, userId: user.id, expiresAt: Number(parsed.expires_at || 0) };
    } catch (error) {
      return null;
    }
  }

  function apiHeaders(token) {
    return { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + token, Accept: "application/json" };
  }

  function apiGet(path, token) {
    return fetch(SUPABASE_URL + "/rest/v1/" + path, {
      headers: apiHeaders(token),
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(8000)
    });
  }

  const wait = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };

  /** Default provider: the signed-in person's own unrevealed row, if any. */
  async function databaseProvider() {
    if (typeof SUPABASE_URL === "undefined" || typeof SUPABASE_ANON_KEY === "undefined") return null;
    let session = readSession();
    if (!session) return null;
    /* An expired token is not a failure: the site's own client refreshes it in
       the background, so look once more shortly after before giving up. */
    if (session.expiresAt && session.expiresAt * 1000 <= Date.now()) {
      await wait(RETRY_MS);
      session = readSession();
      if (!session) return null;
      /* Still expired after the grace window: the site's own client has not
         refreshed it yet, so stay hidden rather than fire a doomed request. */
      if (session.expiresAt && session.expiresAt * 1000 <= Date.now()) return null;
    }
    let response = await apiGet("user_reveals?select=reveal_key&seen_at=is.null&limit=1", session.token);
    if (response.status === 401) {
      await wait(RETRY_MS);
      session = readSession();
      if (!session) return null;
      response = await apiGet("user_reveals?select=reveal_key&seen_at=is.null&limit=1", session.token);
    }
    if (!response.ok) return null;
    const rows = await response.json().catch(function () { return null; });
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || !row.reveal_key) return null;
    const key = row.reveal_key;
    const copyResponse = await apiGet("reveals?select=copy&reveal_key=eq." + encodeURIComponent(key) + "&active=is.true&limit=1", session.token);
    if (!copyResponse.ok) return null;
    const copyRows = await copyResponse.json().catch(function () { return null; });
    const copyRow = Array.isArray(copyRows) ? copyRows[0] : null;
    if (!copyRow || !copyRow.copy) return null;
    return {
      key: key,
      copy: copyRow.copy,
      acknowledge: function () {
        return fetch(SUPABASE_URL + "/rest/v1/user_reveals?reveal_key=eq." + encodeURIComponent(key) + "&seen_at=is.null", {
          method: "PATCH",
          headers: Object.assign(apiHeaders(session.token), { "Content-Type": "application/json", Prefer: "return=minimal" }),
          body: JSON.stringify({ seen_at: new Date().toISOString() }),
          credentials: "omit",
          cache: "no-store"
        });
      },
    };
  }

  function node(tag, cls, text) {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (text) element.textContent = text;
    return element;
  }

  function render(reveal, options) {
    const copy = reveal.copy || {};
    const style = node("style");
    style.textContent = CSS;
    document.head.appendChild(style);

    const veil = node("div", "wlr-veil");
    veil.setAttribute("data-wlr-veil", "");
    const card = node("div", "wlr-card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.setAttribute("aria-labelledby", "wlrTitle");

    const close = node("button", "wlr-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", copy.close || "إغلاق");

    const seal = node("button", "wlr-seal", copy.seal || "");
    seal.type = "button";
    seal.setAttribute("data-wlr-seal", "");
    seal.setAttribute("aria-label", copy.sealLabel || copy.seal || "");

    const kicker = node("div", "wlr-kicker", copy.kicker || "");
    const title = node("h2", "wlr-title", "");
    title.id = "wlrTitle";
    const note = node("p", "wlr-note", "");
    const body = node("div", "wlr-hidden");
    body.setAttribute("data-wlr-body", "");
    const bodyNote = node("p", "wlr-note", copy.note || "");
    const actions = node("div", "wlr-actions");
    const primary = node("button", "wlr-btn wlr-primary", copy.primary || "");
    primary.type = "button";
    primary.setAttribute("data-wlr-primary", "");
    const ghost = node("button", "wlr-btn wlr-ghost", copy.secondary || "");
    ghost.type = "button";
    actions.appendChild(primary);
    if (copy.secondary) actions.appendChild(ghost);
    body.appendChild(bodyNote);
    body.appendChild(actions);

    card.appendChild(close);
    card.appendChild(seal);
    card.appendChild(kicker);
    card.appendChild(title);
    card.appendChild(note);
    card.appendChild(body);
    veil.appendChild(card);
    document.body.appendChild(veil);

    let acknowledged = false;
    function acknowledge() {
      if (acknowledged) return;
      acknowledged = true;
      try {
        const result = reveal.acknowledge();
        if (result && typeof result.catch === "function") result.catch(function () {});
      } catch (error) {
        /* acknowledgement is best-effort; the reveal simply shows again */
      }
    }
    function dismiss() {
      document.removeEventListener("keydown", onKey, true);
      veil.remove();
    }
    function onKey(event) {
      if (event.key === "Escape") { event.preventDefault(); dismiss(); }
    }
    function open() {
      /* The deliberate act: the reader opens the seal, so this is the reveal. */
      acknowledge();
      title.textContent = copy.title || "";
      note.textContent = copy.lead || "";
      body.classList.remove("wlr-hidden");
      seal.classList.add("wlr-hidden");
      primary.focus();
    }

    seal.addEventListener("click", open);
    primary.addEventListener("click", function () { acknowledge(); dismiss(); });
    ghost.addEventListener("click", dismiss);
    close.addEventListener("click", dismiss);
    document.addEventListener("keydown", onKey, true);
    seal.focus();

    if (options && options.onRender) options.onRender(veil);
  }

  async function init(options) {
    const settings = options || {};
    const provider = settings.provider || databaseProvider;
    let reveal = null;
    try {
      reveal = await provider();
    } catch (error) {
      reveal = null;
    }
    if (!reveal) return null;
    render(reveal, settings);
    return reveal;
  }

  window.WRLDLINE_REVEAL = { init: init, databaseProvider: databaseProvider };

  /* Self-start on the page that includes this file. Tests and local harnesses
     set window.__WLR_DISABLE_AUTO to drive init() themselves. */
  if (!window.__WLR_DISABLE_AUTO) {
    const start = function () { void init(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})();
