/* The reader never initializes the writing surface without a server-confirmed admin. */
(() => {
  "use strict";
  const endpoint = "https://vmaxbnogmmfyrcucapnq.supabase.co";
  const key = "sb_publishable_D3c88u75_LcEN460Y3Jcpw__EfqUnBx";
  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
  const t = (ar, en) => document.documentElement.lang.startsWith("en") ? en : ar;
  const q = (selector, root = document) => root.querySelector(selector);
  const node = (tag, text, attrs = {}) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  };
  const button = (text, attrs = {}) => node("button", text, { type: "button", ...attrs });
  const option = (value, ar, en) => [value, ar, en];
  const sections = [
    ["politics","سياسة","Politics"],["rights","الحقوق والحريات","Rights & freedoms"],["economy","اقتصاد","Economy"],["security","أمن ودفاع","Security"],
    ["world","حول العالم","World"],["sports","رياضة","Sports"],["tech","تقنية","Technology"],
    ["culture","ثقافة","Culture"],["health","صحة","Health"],["science","علوم","Science"],
    ["environment","بيئة","Environment"],["society","مجتمع","Society"],["uncategorized","غير مصنّف","Uncategorized"]
  ];
  const imageTypes = ["image/jpeg","image/png","image/webp","image/gif","image/avif"];
  let client, permitted = false, userId, roleGeneration = 0, surface, storyButtonId, authRetryAt = 0, callback;
  let dialog, pendingEnglish = null, dirty = false, busy = false, selected, focusReturn, publishOriginal, reviewFocus = "", loadedTools;
  let channel;
  try { channel = new BroadcastChannel("wrldline:publication"); } catch {}

  function applyRole(allowed) {
    const changed = permitted !== (allowed === true);
    permitted = allowed === true;
    if (permitted && !q("#wlSiteEditorStyles")) {
      document.head.append(node("link", null, { id:"wlSiteEditorStyles", rel:"stylesheet", href:"/site-editor.css?v=20261129-simple-composer" }));
    }
    if (!permitted) {
      dialog?.close();
      dialog?.remove();
      dialog = null;
      focusReturn = null;
      pendingEnglish = null;
      dirty = busy = false;
      selected = loadedTools = null;
    }
    if (changed) syncButtons();
  }
  async function authorize(session) {
    const generation = ++roleGeneration;
    if (userId !== session?.user?.id) applyRole(false);
    userId = session?.user?.id;
    if (!userId || !["editor","admin"].includes(session.user.app_metadata?.role)) { applyRole(false); return; }
    authRetryAt = Date.now() + 30_000;
    try {
      const { data, error } = await client.rpc("site_editor", { p_action:"access" });
      if (generation === roleGeneration) applyRole(!error && data === true);
    } catch { if (generation === roleGeneration) applyRole(false); }
  }
  function attach(db, afterSave) {
    if (afterSave) callback = afterSave;
    if (!db || client) return;
    client = db;
    client.auth.onAuthStateChange((_event, session) => setTimeout(() => void authorize(session), 0));
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && userId && Date.now() > authRetryAt) {
        void client.auth.getSession().then(({data}) => authorize(data?.session)).catch(() => applyRole(false));
      }
    });
  }
  async function rpc(action, id, version, values) {
    const generation = roleGeneration, owner = userId;
    if (!permitted) throw { code:"42501" };
    const args = { p_action:action };
    if (id) args.p_id = id;
    if (version) args.p_version = version;
    if (values) args.p_values = values;
    const { data, error } = await client.rpc("site_editor", args);
    if (userId !== owner || !permitted) throw { code:"42501" };
    if (error) {
      // The article trust engine can also raise 42501 for an invalid human review.
      if (generation === roleGeneration && error.code === "42501" && (error.message === "Admin access required" || action === "load" || action === "queue")) applyRole(false);
      throw error;
    }
    return data;
  }
  function composerButton(action, ar, en, className, id = null) {
    const label = t(ar,en);
    const el = button(null, { class:`wl-edit-entry ${className || ""}`, "data-site-editor":action, "data-language-managed":"", "aria-label":label, "aria-haspopup":"dialog" });
    const icon = node("span", action === "compose" ? "+" : "✎", { "aria-hidden":"true" });
    el.append(icon, node("span",label));
    el.addEventListener("click", () => void open(id, el));
    return el;
  }
  function syncButtons() {
    document.querySelectorAll("[data-site-editor]").forEach(el => el.remove());
    if (!permitted) return;
    const compose = q("[data-site-editor-main]") || q(".public-news-header .wl-masthead");
    if (compose) compose.append(composerButton("compose","اكتب","Write","wl-edit-compose"));
    if (surface?.isConnected && uuid.test(storyButtonId || "")) {
      surface.prepend(composerButton("edit","تحرير","Edit story","wl-edit-story",storyButtonId));
    }
    syncRows();
  }
  function syncRows(root = document) {
    if (!permitted) return;
    root.querySelectorAll("[data-site-editor-row]").forEach(row => {
      const id=row.dataset.siteEditorRow;
      if (uuid.test(id || "") && !q('[data-site-editor="edit"]',row)) {
        (q(".story-meta",row) || row).append(composerButton("edit","تحرير","Edit story","wl-edit-story",id));
      }
    });
  }
  function setStory(id, host) {
    surface?.querySelector('[data-site-editor="edit"]')?.remove();
    storyButtonId = id;
    surface = host;
    if (permitted && surface?.isConnected && uuid.test(id || "")) surface.prepend(composerButton("edit","تحرير","Edit story","wl-edit-story",id));
  }
  async function bootstrapPublic() {
    if (client) return;
    // No extra SDK download for a visitor. Presence of storage is only a loading hint.
    try { if (!localStorage.getItem("sb-vmaxbnogmmfyrcucapnq-auth-token")) return; } catch { return; }
    try {
      if (!window.supabase?.createClient) await import("/vendor/supabase-2.119.0.js");
      attach(window.supabase?.createClient(endpoint, key, { auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:false } }));
    } catch { /* The public article remains readable without an account. */ }
  }

  function field(form, name, label, kind = "text", opts = {}) {
    const wrap = node("label", null, { class:`wl-edit-field${opts.wide ? " is-wide" : ""}` });
    const caption = node("span", label);
    const ctl = node(kind === "textarea" || kind === "select" ? kind : "input", null, { name });
    if (ctl.tagName === "INPUT") ctl.type = kind;
    if (opts.max) ctl.maxLength = opts.max;
    if (opts.required) ctl.required = true;
    if (opts.placeholder) ctl.placeholder = opts.placeholder;
    if (opts.value != null && kind !== "checkbox") ctl.value = opts.value;
    if (kind === "select") {
      for (const [value, ar, en] of opts.options) ctl.append(node("option",t(ar,en),{value}));
      if (opts.value != null && ![...ctl.options].some(o => o.value === opts.value)) ctl.append(node("option",opts.value,{ value:opts.value }));
      if (opts.value != null) ctl.value = opts.value;
    }
    if (kind === "checkbox") { ctl.checked = opts.value === true; wrap.classList.add("is-check"); wrap.append(ctl, caption); }
    else {
      if (kind !== "select" && kind !== "datetime-local") ctl.dir = kind === "url" ? "ltr" : "auto";
      wrap.append(caption, ctl);
    }
    if (opts.hint) wrap.append(node("small",opts.hint));
    form.append(wrap);
    return ctl;
  }
  function values(form) {
    return Object.fromEntries([...form.elements].filter(el => el.name).map(el => [
      el.name, el.type === "checkbox" ? el.checked : el.type === "datetime-local" ?
        (el.value ? new Date(el.value).toISOString() : null) :
        (el.tagName === "TEXTAREA" && ["summary"].includes(el.name) ? el.value : el.value.trim()) || null
    ]));
  }
  function say(message, type = "") {
    const target = dialog && q(".wl-edit-status",dialog);
    if (!target) return;
    target.textContent = message;
    target.dataset.state = type;
  }
  function explain(error) {
    if (error?.code === "40001") return t("تغيّر المحتوى في نافذة أخرى. نصّك ما زال هنا؛ انسخه قبل إعادة فتح الخبر لدمج التعديلات.","This story changed elsewhere. Your text is still here; copy it before reopening to merge changes.");
    if (error?.code === "23505") return t("هذا الرابط أو السجل مستخدم بالفعل. راجع القيمة وحاول مرة أخرى.","This link or entry already exists. Check it and retry.");
    if (error?.code === "P0002") return t("لم يعد هذا المحتوى متاحًا.","This content is no longer available.");
    if (error?.message === "Publication gate did not permit this story") return t("منعت سياسة النشر ظهور المادة. راجع العنوان والمصدر واللغة والقسم، أو احفظها كمسودة. نصك ما زال هنا.","The publication policy blocked this story. Check its headline, source, language, and section, or save it as a draft. Your text is still here.");
    if (error?.message === "Existing machine translation requires the review queue") return t("هذه ترجمة آلية موجودة؛ راجعها من قائمة الترجمات في لوحة التحرير.","This is an existing machine translation. Use the dashboard’s translation review queue.");
    if (/claim|evidence|translation|human.*review/i.test(error?.message || "") && /^(22|23|P0|42501)/.test(error?.code || "")) {
      return t("تعذّر اعتماد المراجعة. تحقق من الأدلة الداعمة، حالة الادعاءات وملاحظة المراجعة البشرية.","Review could not be recorded. Check supporting evidence, claim statuses and the human review note.");
    }
    return t("تعذّر إكمال العملية. راجع الحقول والاتصال وحاول مرة ثانية. لم نمسح النص.","Could not complete the action. Check the fields and your connection, then retry. Your text wasn’t cleared.");
  }
  function setBusy(value) {
    busy = value;
    const main = dialog && q(".wl-edit-panel",dialog);
    if (!main) return;
    main.inert = value;
    dialog.setAttribute("aria-busy",String(value));
  }
  function ask(text, yes, onCancel) {
    const box = q(".wl-edit-confirm",dialog);
    const previous = document.activeElement;
    box.replaceChildren(node("p",text));
    const ok = button(t("متابعة","Continue"),{class:"wl-edit-primary"});
    const cancel = button(t("إلغاء","Cancel"));
    function finish(accepted) {
      box.hidden = true;
      q(".wl-edit-panel",dialog).inert = false;
      if (accepted) yes(); else { previous?.focus(); onCancel?.(); }
    }
    ok.onclick = () => finish(true); cancel.onclick = () => finish(false);
    box.append(cancel,ok); box.hidden = false;
    q(".wl-edit-panel",dialog).inert = true;
    cancel.focus();
  }
  function leave() {
    if (busy) return;
    const confirmation = q(".wl-edit-confirm",dialog);
    if (!confirmation.hidden) { confirmation.querySelector("button")?.click(); return; }
    if (dirty) ask(t("عند الإغلاق ستفقد التعديلات غير المحفوظة. هل تريد المتابعة؟","Closing will discard unsaved changes. Continue?"),() => dialog.close());
    else dialog.close();
  }
  function makeDialog() {
    const d = node("dialog",null,{class:"wl-site-editor","aria-labelledby":"wlEditHeading","data-language-managed":""});
    const top = node("header",null,{class:"wl-edit-top"});
    const title = node("div");
    title.append(node("small",t("غرفة الأخبار · المدير","Newsroom · Admin"),{class:"wl-edit-kicker"}),node("h2",t("اكتب","Write"),{id:"wlEditHeading"}));
    const close = button("×",{class:"wl-edit-close","aria-label":t("إغلاق المحرر","Close editor")});
    close.onclick = leave; top.append(title,close);
    const confirm = node("div",null,{class:"wl-edit-confirm",role:"group","aria-label":t("تأكيد العملية","Confirm action")});
    confirm.hidden = true;
    d.append(top,confirm,node("div",null,{class:"wl-edit-status",role:"status","aria-live":"polite"}),node("section",null,{class:"wl-edit-panel"}));
    d.addEventListener("cancel", ev => { ev.preventDefault(); leave(); });
    d.addEventListener("close",() => {
      if (dialog !== d || d.open) return;
      d.remove(); dialog = null; selected = loadedTools = null; dirty = busy = false;
      if (focusReturn?.isConnected) focusReturn.focus();
      focusReturn = null;
    });
    document.body.append(d); return d;
  }
  async function open(id, trigger) {
    if (!permitted || dialog?.open || (id && !uuid.test(id))) return;
    focusReturn = trigger;
    dialog = makeDialog();
    dialog.showModal();
    if (id) await load(id);
    else renderWriter();
  }
  async function load(id) {
    const owner = dialog;
    say(t("جارٍ تحميل النص الكامل…","Loading full story…"));
    setBusy(true);
    try {
      const result = await rpc("load",id);
      if (owner !== dialog) return;
      const tools = await rpc("review_tools",id);
      if (owner !== dialog) return;
      selected = result; loadedTools = tools; dirty = false;
      renderWriter();
    } catch (error) { if (owner === dialog) say(explain(error),"error"); }
    finally { if (owner === dialog) setBusy(false); }
  }
  function renderWriter() {
    const editing = !!selected?.id, a = selected || {};
    const host = q(".wl-edit-panel",dialog);
    q("#wlEditHeading",dialog).textContent = editing ? t("تحرير المحتوى","Edit story") : t("اكتب خبرًا أو مقالًا","Write a story");
    say(""); host.replaceChildren();
    const form = node("form",null,{class:"wl-edit-form"});
    const quick = node("div",null,{class:"wl-edit-quick"});
    const articleMode = value => /^WRLDLINE(?: NEWS)?$/i.test(value || "");
    const type = field(quick,"format",t("طريقة الكتابة","Format"),"select",{
      options:[option("news","خبر","News"),option("editorial","مقال من ورلدلاين","WRLDLINE article")],
      value:articleMode(a.source_name) ? "editorial" : "news"
    });
    const source = field(quick,"source_name",t("اسم المصدر / الناشر","Source / publisher"),"text",{value:a.source_name || t("هيئة التحرير","Editorial desk"),max:200,required:true});
    type.onchange = () => {
      if (type.value === "editorial") source.value = "WRLDLINE NEWS";
      else if (articleMode(source.value)) source.value = t("هيئة التحرير","Editorial desk");
    };
    const title = field(quick,"title",t("العنوان","Headline"),"text",{value:a.title,max:300,required:true,wide:true,placeholder:t("اكتب عنوانًا واضحًا","Give your story a headline")});
    const body = field(quick,"summary",t("النص الكامل","Full text"),"textarea",{
      value:a.summary,max:1000000,required:true,wide:true,placeholder:t("اكتب أو الصق الخبر هنا…","Write or paste your story…")
    });
    body.rows = 8;

    const alert = node("div",null,{class:"wl-edit-breaking"});
    const breaking = field(alert,"is_breaking",t("خبر عاجل","Breaking news"),"checkbox",{value:a.is_breaking});
    const alertHint = node("small",t("بعد النشر: ٥ دقائق في الشريط الأحمر، و١٥ دقيقة في قسم العاجل، من وقت النشر.","After publication: 5 minutes in the red ticker and 15 minutes in Breaking News, timed from publication."),{id:"wlEditBreakingHint"});
    alert.append(alertHint);
    breaking.setAttribute("aria-describedby",alertHint.id);
    const flags = node("div",null,{class:"wl-edit-quick"});
    const exclusive=field(flags,"is_exclusive",t("أبرز كخبر حصري","Mark as exclusive"),"checkbox",{value:a.is_exclusive});
    const reason=field(flags,"exclusive_reason",t("ما دليل الحصرية؟","Basis for exclusivity"),"textarea",{value:a.exclusive_reason,max:1200,wide:true});

    const grid = node("div",null,{class:"wl-edit-grid"});
    field(grid,"category",t("القسم","Section"),"select",{options:sections,value:a.category || "uncategorized"});
    field(grid,"event_country",t("دولة الحدث","Event country"),"text",{value:a.event_country,max:80});

    // The picture comes from the writer's own device; it is uploaded only on publish.
    const media = node("div",null,{class:"wl-edit-media"});
    const picker = node("label",null,{class:"wl-edit-field"});
    const file = node("input",null,{type:"file",accept:imageTypes.join(",")});
    picker.append(node("span",t("صورة الخبر (من جهازك)","Story image (from your device)")),file);
    const thumb = node("img",null,{class:"wl-edit-media-preview",alt:t("معاينة الصورة","Image preview")});
    const removeImage = button(t("إزالة الصورة","Remove image"));
    media.append(picker,thumb,removeImage);
    let previewURL = "", removed = false;
    function showImage() {
      if (previewURL) URL.revokeObjectURL(previewURL);
      previewURL = "";
      const chosen = file.files[0];
      if (chosen) previewURL = URL.createObjectURL(chosen);
      const src = previewURL || (!removed && a.media_type !== "video" ? a.image_url : "");
      thumb.hidden = !src;
      if (src) thumb.src = src; else thumb.removeAttribute("src");
      removeImage.hidden = !(chosen || (!removed && a.image_url));
    }
    file.onchange = () => {
      const problem = file.files[0] && imageProblem(file.files[0]);
      if (problem) { file.value = ""; say(problem,"error"); } else say("");
      removed = false; dirty = true; showImage();
    };
    removeImage.onclick = () => {
      if (file.files[0]) file.value = ""; else removed = true;
      dirty = true; showImage();
    };

    // Optional English edition: readers see it only when their reading language is English.
    const edition = node("div",null,{class:"wl-edit-quick wl-edit-english"});
    const existing = editing ? loadedTools?.editions?.find(e => e.lang === "en") : null;
    const machine = !!existing && existing.translation_source !== "editorial";
    const englishOriginal = editing && String(a.source_language || a.lang || "").startsWith("en");
    const draftEnglish = pendingEnglish; pendingEnglish = null;
    const english = field(edition,"has_english",t("إضافة نسخة بالإنجليزي","Add an English version"),"checkbox",{value:!!draftEnglish || (!!existing && !machine)});
    const englishFields = node("div",null,{class:"wl-edit-quick"});
    const englishTitle = field(englishFields,"en_title",t("العنوان بالإنجليزي","English headline"),"text",{value:draftEnglish?.title ?? existing?.title,max:300});
    const englishBody = field(englishFields,"en_summary",t("النص بالإنجليزي","English text"),"textarea",{value:draftEnglish?.summary ?? existing?.summary,max:1000000,
      hint:t("تظهر فقط لمن اختار الإنجليزية لغةً للقراءة. بضغطك على النشر تعتمد هذا النص بعد مراجعتك.","Shown only to readers who chose English. Publishing records your approval of this text.")});
    englishTitle.dir = englishBody.dir = "ltr";
    englishBody.rows = 8;
    edition.append(englishFields);
    // A published edition stays on; an automated translation is reviewed in the dashboard.
    if (existing && !machine) english.disabled = true;
    edition.hidden = machine || englishOriginal;

    const footer = node("div",null,{class:"wl-edit-footer"});
    const save = button("",{type:"submit",class:"wl-edit-primary"});
    const wasLive = a.editorial_status === "published";
    if (a.id && wasLive) footer.append(node("a",t("عرض المنشور","View published"),{href:"/news/"+a.id}));
    footer.append(save);
    function switches() {
      reason.closest("label").hidden=!exclusive.checked; reason.disabled=!exclusive.checked; reason.required=exclusive.checked && !a.is_exclusive;
      const on = english.checked && !edition.hidden;
      englishFields.hidden = !on;
      for (const ctl of [englishTitle,englishBody]) { ctl.disabled = !on; ctl.required = on; }
      save.textContent = wasLive ? t("حفظ التعديلات","Save changes") : breaking.checked ? t("نشر خبر عاجل","Publish breaking news") : t("نشر الآن","Publish now");
      save.classList.toggle("wl-edit-publish-breaking", !wasLive && breaking.checked);
    }
    exclusive.onchange=switches; breaking.onchange=switches; english.onchange=switches;
    form.append(quick,alert,flags,grid,media,edition,footer);
    switches(); showImage();
    // Only the fields on this panel are sent; everything else is kept as stored.
    const fields = () => {
      const result = values(form);
      for (const name of ["format","has_english","en_title","en_summary"]) delete result[name];
      return result;
    };
    const initial = fields();
    form.addEventListener("input",() => { dirty = true; });
    form.onsubmit = ev => {
      ev.preventDefault();
      if (busy || !permitted) return;
      const translation = !edition.hidden && english.checked ? { title:englishTitle.value.trim(), summary:englishBody.value.trim() } : null;
      const arabic = /[؀-ۿ]/.test(title.value);
      if (translation && !editing && !arabic) { say(t("النسخة الإنجليزية تُضاف لخبر مكتوب بالعربي.","An English version can only be added to an Arabic story."),"error"); return; }
      if (translation && (!translation.title || !translation.summary)) { say(t("اكتب عنوان ونص النسخة الإنجليزية.","Enter the English headline and text."),"error"); return; }
      const payload = fields();
      if (editing) {
        for (const prop of Object.keys(payload)) if (payload[prop]===initial[prop]) delete payload[prop];
      } else payload.lang = payload.source_language = arabic ? "ar" : "en";
      payload.editorial_status = "published";
      if (removed && !file.files[0]) payload.image_url = payload.media_type = null;
      void saveWriter(payload,translation,file.files[0]);
    };
    host.append(form);
    queueMicrotask(() => { if (title.isConnected) title.focus({preventScroll:true}); });
  }
  function imageProblem(file) {
    if (!imageTypes.includes(file.type)) return t("صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.","Unsupported image format. Use JPG, PNG or WebP.");
    if (file.size > 20*1024*1024) return t("حجم الصورة يتجاوز 20 ميغابايت.","The image is larger than 20 MB.");
    return "";
  }
  async function uploadImage(file) {
    const ext = ({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif"})[file.type];
    const path = "articles/"+Date.now()+"-"+Math.random().toString(36).slice(2)+"."+ext;
    const bucket = client.storage.from("news-media");
    const result = await bucket.upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
    if (result.error) throw { stage:"upload" };
    return { path:result.data.path, url:bucket.getPublicUrl(result.data.path).data.publicUrl };
  }
  function publishEvent(article, previous) {
    if (article.editorial_status !== "published" && previous !== "published") return;
    channel?.postMessage({type:"published"});
    document.dispatchEvent(new Event("wrldline:publication"));
    callback?.(article,previous);
  }
  async function publishEnglish(article, translation) {
    const tools = await rpc("review_tools",article.id);
    const row = tools.editions.find(e => e.lang === "en");
    const result = await rpc("edition",article.id,article.version,{
      ...translation, lang:"en", id:row?.id, edition_version:row?.version, publish:true,
      note:"كتب المدير النسخة الإنجليزية واعتمد نشرها من لوحة الواجهة الرئيسية."
    });
    loadedTools = await rpc("review_tools",article.id);
    return result;
  }
  async function saveWriter(payload, translation, file) {
    const owner = dialog, previous = selected?.editorial_status;
    setBusy(true); say(t("جارٍ الحفظ…","Saving…"));
    let uploaded = null, saved = false;
    try {
      if (file) {
        uploaded = await uploadImage(file);
        payload.image_url = uploaded.url; payload.media_type = "image";
      }
      let value = await rpc("save",selected?.id,selected?.version,payload);
      saved = true;
      if (dialog !== owner) return;
      selected = value;
      let englishFailed = false;
      if (translation) {
        try { value = selected = await publishEnglish(value,translation); }
        catch { englishFailed = true; }
        if (dialog !== owner) return;
      }
      if (englishFailed) pendingEnglish = translation;
      dirty = englishFailed; renderWriter();
      if (englishFailed) say(t("نُشر الخبر، لكن النسخة الإنجليزية لم تُنشر. نصها ما زال هنا؛ اضغط حفظ التعديلات للمحاولة مرة ثانية.","The story was published, but the English version was not. Your text is still here; save again to retry."),"error");
      else say(value.audience_lane === "leisure" ? t("حُفظت المادة في الأرشيف الرياضي، دون ظهورها في الموجز الرئيسي أو صفحة خبر مستقلة.","Saved to the sports archive. This story does not appear in the main feed or on a standalone article page.") :
        previous === "published" ? t("حُفظت التعديلات على الموقع.","Changes saved.") : t("تم النشر على الموقع.","Published."),"success");
      publishEvent(value,previous);
    } catch(error) {
      // Remove an orphaned upload only when the database definitely rejected the story.
      if (uploaded && !saved && /^(22|23|P0|40|42)/.test(error?.code || "")) {
        try { await client.storage.from("news-media").remove([uploaded.path]); } catch {}
      }
      if (dialog === owner) say(error?.stage === "upload" ? t("تعذّر رفع الصورة، ولم يُنشر الخبر. نصك ما زال هنا.","The image upload failed and nothing was published. Your text is still here.") : explain(error),"error");
    }
    finally { if (dialog === owner) setBusy(false); }
  }
  window.WLSiteEditor = { attach, setStory, syncRows };
  if (q(".public-news-header")) {
    const article=q("[data-public-article]");
    if (article) setStory(article.dataset.articleId,q(".public-news-meta",article));
    callback=articleResult=>{
      if (article && article.dataset.articleId!==articleResult.id) return;
      const status=q(".wl-edit-status",dialog);
      if (status && !q("a",status)) status.append(" ",node("a", t("تحديث الصفحة","Reload page"),{ href:article && articleResult.editorial_status!=="published" ? "/news/" : location.href }));
    };
    void bootstrapPublic();
  }
  new MutationObserver(() => { if (permitted && !dialog?.open) syncButtons(); }).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
})();
