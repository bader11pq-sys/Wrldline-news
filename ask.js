/* WRLDLINE Ask (#9): insert-only reader questions + public answered view.
   Client checks (honeypot, timing, cooldown) are spam friction only; the
   real boundary is RLS: anon can insert status='new' and can never select
   the base table, so contact_email is never readable. Answered questions
   come from ten_reader_questions_public, which has no email column. */
(() => {
  "use strict";
  const API = "https://vmaxbnogmmfyrcucapnq.supabase.co/rest/v1";
  const KEY = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  const MIN_FILL_MS = 3000;          // minimum time before a human can submit
  const COOLDOWN_MS = 60 * 1000;     // local cooldown between submissions
  const COOLDOWN_KEY = "wrldline-ask-last-submit";
  const startedAt = Date.now();
  const params = new URLSearchParams(location.search);
  const lang = params.get("lang") === "en" ? "en" : "ar";

  const T = {
    ar: {
      dir: "rtl", title: "اسأل وردلاين — WRLDLINE NEWS", live: "حدث حي",
      eyebrow: "اسأل وردلاين · ASK WRLDLINE", h1: "عندك سؤال عن خبر؟ اسألنا",
      lead: "أرسل سؤالك عن خبر أو ملف نغطيه. المحررون يراجعون الأسئلة ويختارون منها ما يصلح لشرح أسبوعي موثق بالمصادر. سؤالك لن يُنشر تلقائياً، وبريدك — إن كتبته — لا يظهر للقراء أبداً.",
      formTitle: "أرسل سؤالك", questionLabel: "سؤالك",
      questionPlaceholder: "مثال: وش يعني هذا القرار فعلياً، ومن المتأثر به؟",
      questionHint: "من 10 إلى 500 حرف. سؤال واحد واضح أفضل من ثلاثة أسئلة في سطر واحد، وبدون روابط كثيرة.",
      topicLabel: "الموضوع", topicPolitics: "سياسة", topicEconomy: "اقتصاد",
      topicRights: "حقوق وحريات", topicSociety: "مجتمع", topicScience: "علوم",
      topicCulture: "ثقافة", topicOther: "أخرى / عام",
      emailLabel: "بريدك الإلكتروني (اختياري)",
      emailHint: "فقط لتنبيهك إن أجبنا عن سؤالك. لا يُنشر ولا يظهر في صفحة الأسئلة المجاب عنها.",
      submit: "إرسال السؤال", sending: "جارٍ الإرسال…",
      howTitle: "كيف يعمل الشرح الأسبوعي؟",
      how1: "يصل سؤالك إلى المحررين فقط، ولا يظهر في الموقع عند الإرسال.",
      how2: "نراجع الأسئلة أسبوعياً ونختار ما يتكرر أو ما يفتح باب فهم أوسع لملف نغطيه.",
      how3: "نبحث عن الإجابة في مصادر موثقة، ونكتب شرحاً بلغة واضحة: وش صار، وليش يهم، ووش بعد.",
      how4: "تُنشر الإجابة هنا مع السؤال — بدون بريدك وبدون اسمك — ضمن الشرح الأسبوعي.",
      how5: "أسئلة التصحيح أو المعلومة الموثقة عن خبر منشور نتعامل معها أسرع من الشرح الأسبوعي.",
      howNote: "لا نعد بالإجابة عن كل سؤال، لكن كل سؤال يُقرأ. الأسئلة المسيئة أو الدعائية تُرفض ولا تُنشر.",
      answeredTitle: "أسئلة أجبنا عنها", loading: "جارٍ التحميل…",
      emptyAnswered: "لا توجد إجابات منشورة بعد",
      emptyAnsweredBody: "هذه الصفحة جديدة. أول شرح أسبوعي سيظهر هنا بعد مراجعة أسئلة القراء واختيار ما نجيب عنه — كن أول من يسأل.",
      errorAnswered: "تعذّر تحميل الإجابات",
      errorAnsweredBody: "حدث خطأ أثناء جلب الأسئلة المجاب عنها. حدّث الصفحة بعد قليل.",
      success: "سؤالك وصل. شكراً — سيراجعه المحررون، ولن يُنشر تلقائياً. إن اخترناه للشرح الأسبوعي ستظهر الإجابة هنا بدون بريدك.",
      errLength: "اكتب سؤالاً بين 10 و500 حرف.",
      errLinks: "روابط كثيرة في سؤال واحد. اكتب السؤال بكلماتك واترك رابطاً واحداً كحد أقصى إن لزم.",
      errEmail: "صيغة البريد الإلكتروني غير صحيحة، أو اتركه فارغاً.",
      errFast: "لحظة واحدة — أكمل كتابة سؤالك ثم أرسله.",
      errCooldown: "أرسلت سؤالاً قبل قليل. انتظر دقيقة قبل إرسال سؤال آخر.",
      errSend: "تعذّر إرسال سؤالك الآن. جرّب مرة أخرى بعد قليل؛ سؤالك لم يصلنا بعد.",
      answeredOn: "أُجيب عنه في"
    },
    en: {
      dir: "ltr", title: "Ask WRLDLINE — WRLDLINE NEWS", live: "Live event",
      eyebrow: "ASK WRLDLINE · اسأل وردلاين", h1: "A question about the news? Ask us",
      lead: "Send a question about a story or file we cover. Editors review questions and pick some for a weekly, sourced explainer. Your question is never published automatically, and your email — if you add one — is never shown to readers.",
      formTitle: "Send your question", questionLabel: "Your question",
      questionPlaceholder: "Example: what does this decision actually mean, and who is affected?",
      questionHint: "10 to 500 characters. One clear question beats three in one line, and please go easy on links.",
      topicLabel: "Topic", topicPolitics: "Politics", topicEconomy: "Economy",
      topicRights: "Rights & freedoms", topicSociety: "Society", topicScience: "Science",
      topicCulture: "Culture", topicOther: "Other / general",
      emailLabel: "Your email (optional)",
      emailHint: "Only to let you know if we answer. It is never published and never appears with answered questions.",
      submit: "Send question", sending: "Sending…",
      howTitle: "How does the weekly explainer work?",
      how1: "Your question goes to the editors only; it does not appear on the site when sent.",
      how2: "We review questions weekly and pick recurring ones, or ones that open up a file we cover.",
      how3: "We research the answer in documented sources and write it plainly: what happened, why it matters, what next.",
      how4: "The answer is published here with the question — no email, no name — in the weekly explainer.",
      how5: "Corrections or documented information about a published story are handled faster than the weekly explainer.",
      howNote: "We cannot promise to answer every question, but every question is read. Abusive or promotional questions are rejected, not published.",
      answeredTitle: "Questions we have answered", loading: "Loading…",
      emptyAnswered: "No published answers yet",
      emptyAnsweredBody: "This page is new. The first weekly explainer will appear here after editors review reader questions — be the first to ask.",
      errorAnswered: "Could not load answers",
      errorAnsweredBody: "Something went wrong while fetching answered questions. Refresh shortly.",
      success: "Your question arrived. Thank you — editors will review it, and it will not be published automatically. If we pick it for the weekly explainer, the answer will appear here without your email.",
      errLength: "Write a question between 10 and 500 characters.",
      errLinks: "Too many links in one question. Ask in your own words, with at most one link if needed.",
      errEmail: "That email does not look valid, or leave it empty.",
      errFast: "One moment — finish writing your question, then send it.",
      errCooldown: "You sent a question a moment ago. Wait a minute before sending another.",
      errSend: "Your question could not be sent right now. Try again shortly; it has not reached us yet.",
      answeredOn: "Answered on"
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

  function applyChrome() {
    document.documentElement.lang = lang;
    document.documentElement.dir = t.dir;
    document.title = t.title;
    document.querySelectorAll("[data-t]").forEach((n) => {
      const v = t[n.dataset.t];
      if (v) n.textContent = v;
    });
    $("#askQuestion").placeholder = t.questionPlaceholder;
    const toggle = $("#askLangToggle");
    toggle.href = lang === "ar" ? "ask.html?lang=en" : "ask.html";
    toggle.textContent = lang === "ar" ? "English" : "العربية";
    toggle.lang = lang === "ar" ? "en" : "ar";
  }

  function showStatus(message, ok) {
    const box = $("#askStatus");
    box.textContent = message;
    box.className = "ask-status " + (ok ? "ask-status-ok" : "ask-status-err");
  }

  function countLinks(text) {
    return (text.match(/https?:\/\/|www\./gi) || []).length;
  }

  async function onSubmit(event) {
    event.preventDefault();
    const question = $("#askQuestion").value.trim();
    const email = $("#askEmail").value.trim();
    const honeypot = $("#askWebsite").value;

    // Honeypot filled: a bot. Drop silently without sending or storing
    // anything; the field itself is never included in the payload.
    if (honeypot) { showStatus(t.success, true); return; }
    if (Date.now() - startedAt < MIN_FILL_MS) { showStatus(t.errFast, false); return; }
    if (question.length < 10 || question.length > 500) { showStatus(t.errLength, false); return; }
    if (countLinks(question) > 1) { showStatus(t.errLinks, false); return; }
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { showStatus(t.errEmail, false); return; }
    try {
      const last = Number(localStorage.getItem(COOLDOWN_KEY) || 0);
      if (Date.now() - last < COOLDOWN_MS) { showStatus(t.errCooldown, false); return; }
    } catch { /* storage unavailable: cooldown is best-effort friction */ }

    const submit = $("#askSubmit");
    submit.disabled = true;
    submit.textContent = t.sending;
    try {
      const r = await fetch(API + "/ten_reader_questions", {
        method: "POST",
        headers: {
          apikey: KEY,
          "Content-Type": "application/json",
          Prefer: "return=minimal"
        },
        body: JSON.stringify({
          question,
          topic: $("#askTopic").value,
          lang,
          contact_email: email || null,
          status: "new"
        }),
        signal: AbortSignal.timeout(12000)
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      try { localStorage.setItem(COOLDOWN_KEY, String(Date.now())); } catch { /* ignore */ }
      $("#askForm").reset();
      $("#askCount").textContent = "0 / 500";
      showStatus(t.success, true);
    } catch (e) {
      console.warn("WRLDLINE ask submit:", e);
      showStatus(t.errSend, false);
    } finally {
      submit.disabled = false;
      submit.textContent = t.submit;
    }
  }

  function stateBox(title, body) {
    const box = el("div", null, "ask-state");
    box.appendChild(el("strong", title));
    if (body) box.appendChild(el("span", body));
    return box;
  }

  async function loadAnswered() {
    const root = $("#askAnswered");
    try {
      const q = new URLSearchParams({
        select: "id,question,topic,lang,answer_ar,answer_en,answered_at",
        order: "answered_at.desc", limit: "30"
      });
      const r = await fetch(API + "/ten_reader_questions_public?" + q.toString(), {
        headers: { apikey: KEY, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(12000)
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const rows = await r.json();
      root.replaceChildren();
      if (!Array.isArray(rows) || !rows.length) {
        root.appendChild(stateBox(t.emptyAnswered, t.emptyAnsweredBody));
        return;
      }
      rows.forEach((row) => {
        const item = el("article", null, "ask-qa");
        if (row.topic) item.appendChild(el("span", row.topic, "ask-chip"));
        item.appendChild(el("h3", row.question));
        const answer = (lang === "en" && row.answer_en) || row.answer_ar || row.answer_en || "";
        if (answer) item.appendChild(el("p", answer, "ask-answer"));
        const when = new Date(row.answered_at);
        if (!Number.isNaN(when.getTime())) {
          item.appendChild(el("div",
            t.answeredOn + " " + when.toLocaleDateString(
              lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory", { dateStyle: "medium" }),
            "ask-time"));
        }
        root.appendChild(item);
      });
    } catch (e) {
      console.warn("WRLDLINE ask answered:", e);
      root.replaceChildren(stateBox(t.errorAnswered, t.errorAnsweredBody));
    }
  }

  function init() {
    applyChrome();
    $("#askForm").addEventListener("submit", onSubmit);
    $("#askQuestion").addEventListener("input", (e) => {
      $("#askCount").textContent = e.target.value.trim().length + " / 500";
    });
    loadAnswered();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
