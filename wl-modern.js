/* WRLDLINE modern access layer: quick section chips + mobile tab bar + all-sections sheet */
(function(){
 'use strict';
 if(window.__wlModern)return;window.__wlModern=true;
 const t=(ar,e)=>document.documentElement.lang==='en'?e:ar;
 const path=location.pathname.replace(/\/index\.html$/,'/');
 const isHome=document.body.classList.contains('wl-home')||path==='/'||path==='';
 const ico={
  home:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  live:'<circle cx="12" cy="12" r="3"/><path d="M6.3 6.3a8 8 0 000 11.4M17.7 6.3a8 8 0 010 11.4"/>',
  grid:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  map:'<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6Z"/><path d="M9 4v14M15 6v14"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
  scale:'<path d="M12 3v18M5 7h14M7 7l-3 6a3 3 0 0 0 6 0L7 7Zm10 0-3 6a3 3 0 0 0 6 0l-3-6Z"/><path d="M8 21h8"/>',
  book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 0 4 23V5.5Z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/>',
  play:'<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M10.5 9.5l4 2.5-4 2.5z"/>',
  layers:'<path d="M12 3l9 5-9 5-9-5 9-5Z"/><path d="M3 13l9 5 9-5"/>',
  mirror:'<path d="M12 3v18"/><path d="M12 5L5 8v8l7 3M12 5l7 3v8l-7 3"/>',
  bolt:'<path d="M13 2L4 14h6l-1 8 9-12h-6l1-8Z"/>',
  promise:'<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
  spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5 5-2Z"/>',
  pin:'<path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z"/><circle cx="12" cy="10" r="2.6"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3Z"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-8M21 20H3"/>'
 };
 const svg=k=>'<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ico[k]+'</svg>';
 /* The complete hierarchy comes from site-sections.js. This file keeps no
  * section list of its own; pages that load the tab bar without the registry
  * fetch it on first use, and fall back to the sections directory page. */
 const href=h=>/^(\/|#|https?:)/.test(h)?h:'/'+h;
 const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 let registryPromise=null;
 const loadRegistry=()=>{
  if(window.WRLDLINE_SITE_SECTIONS)return Promise.resolve(window.WRLDLINE_SITE_SECTIONS);
  if(!registryPromise)registryPromise=new Promise((resolve,reject)=>{
   const sc=document.createElement('script');sc.src='/site-sections.js?v=20261221-files1';
   sc.onload=()=>window.WRLDLINE_SITE_SECTIONS?resolve(window.WRLDLINE_SITE_SECTIONS):reject(new Error('registry missing'));
   sc.onerror=reject;document.head.appendChild(sc);
  });
  return registryPromise;
 };

 /* Sections bottom sheet (Badr, 2026-12-17): the centre button opens the
  * platform features first — War Room, Shorts, briefing, dossiers, mirror,
  * encyclopedia and the rest as icon cards — then the news desks with their
  * branches below. Everything is painted from the registry only. */
 let sheet=null,sectionsBtn=null;
 const renderSheet=registry=>{
  const en=document.documentElement.lang==='en';
  const label=item=>esc(en?item.en:item.ar);
  const note=item=>esc(en?(item.enNote||item.enIntro||''):(item.arNote||item.arIntro||''));
  /* One sheet, one destination. A branch that already has its own card in this
   * same sheet is dropped from the parent's sub-list, so /countries.html or
   * /dossier/watchlist.html stop appearing three times in one screen. The
   * destination is never lost: its own card carries it. */
  const cardHrefs=new Set([
   ...registry.PLATFORM_FEATURES.map(f=>href(registry.item(f.key).href)),
   ...registry.NEWS_SECTIONS.map(s=>href(s.href))
  ]);
  /* Feature children are registry keys; desk children are already entries.
   * The first time a destination is painted wins; every later repeat in the
   * same sheet is dropped, so no destination is listed twice on one screen. */
  const emitted=new Set(cardHrefs);
  const branches=children=>(children||[])
   .map(child=>typeof child==="string"?registry.item(child):child)
   .filter(child=>{
     if(!child||!child.href) return false;
     const h=href(child.href);
     if(emitted.has(h)) return false;
     emitted.add(h); return true;
   });
  const features=registry.PLATFORM_FEATURES.map(feature=>{
   const item=registry.item(feature.key);
   const subs=branches(feature.children)
    .map(child=>'<li><a href="'+esc(href(child.href))+'">'+label(child)+'</a></li>').join('');
   return '<article class="wlm-feat'+((feature.children||[]).length>=4?' wlm-feat--wide':'')+'"'+(feature.tone?' style="--feat-tone:'+esc(feature.tone)+'"':'')+'>'
    +'<a class="wlm-feat-main" href="'+esc(href(item.href))+'">'
    +'<span class="wlm-feat-ico" aria-hidden="true">'+svg(feature.icon)+'</span>'
    +'<span class="wlm-feat-text"><strong>'+label(item)+'</strong><small>'+note(item)+'</small></span></a>'
    +(subs?'<ul class="wlm-sec-sub">'+subs+'</ul>':'')+'</article>';
  }).join('');
  const desks=registry.NEWS_SECTIONS.map(section=>{
   const subs=branches(section.children).map(child=>'<li><a href="'+esc(href(child.href))+'">'+label(child)+'</a></li>').join('');
   return '<article class="wlm-sec"><a class="wlm-sec-main" href="'+esc(href(section.href))+'"><strong>'+label(section)+'</strong><small>'+note(section)+'</small></a>'
    +(subs?'<ul class="wlm-sec-sub">'+subs+'</ul>':'')+'</article>';
  }).join('');
  sheet.setAttribute('aria-label',t('كل الأقسام والميزات','All sections & features'));
  sheet.innerHTML='<div class="wlm-sheet-panel" role="document">'
   +'<div class="wlm-sheet-head"><h2>'+t('الأقسام','Sections')+'</h2>'
   +'<button class="wlm-close" type="button" data-wlm-close aria-label="'+t('إغلاق الأقسام','Close sections')+'">×</button></div>'
   +'<p class="wlm-group wlm-group--first">'+t('ميزات المنصة','Platform features')+'</p>'
   +'<div class="wlm-feat-grid">'+features+'</div>'
   +'<p class="wlm-group">'+t('الأقسام الإخبارية وفروعها','News sections & branches')+'</p>'
   +'<div class="wlm-sec-grid">'+desks+'</div>'
   +'<a class="wlm-directory" href="/sections.html">'+t('دليل الأقسام الكامل','Open the full sections directory')+'</a>'
   +'</div>';
 };
 const closeSheet=()=>{
  if(!sheet||!sheet.open)return;
  if(typeof sheet.close==='function')sheet.close();else sheet.removeAttribute('open');
 };
 const openSheet=async(trigger)=>{
  if(trigger instanceof Element)sectionsBtn=trigger;
  let registry;
  try{registry=await loadRegistry();}
  catch{location.href='/sections.html';return;}
  if(!sheet){
   sheet=document.createElement('dialog');sheet.id='wlmSectionsSheet';sheet.className='wlm-sheet';sheet.dataset.languageManaged='';
   sheet.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('[data-wlm-close],a'))closeSheet();});
   sheet.addEventListener('close',()=>{
    document.body.classList.remove('wlm-sheet-open');
    if(sectionsBtn){sectionsBtn.setAttribute('aria-expanded','false');sectionsBtn.focus({preventScroll:true});}
   });
   document.body.appendChild(sheet);
  }
  renderSheet(registry);
  if(typeof sheet.showModal==='function'){if(!sheet.open)sheet.showModal();}
  else sheet.setAttribute('open','');
  document.body.classList.add('wlm-sheet-open');
  if(sectionsBtn)sectionsBtn.setAttribute('aria-expanded','true');
  sheet.querySelector('[data-wlm-close]')?.focus({preventScroll:true});
 };
 document.addEventListener('wrldline:language',()=>{if(sheet&&sheet.open&&window.WRLDLINE_SITE_SECTIONS)renderSheet(window.WRLDLINE_SITE_SECTIONS);});
 /* One source for the sections panel everywhere: the tab-bar centre button
  * and the floating home-nav menu on pages without a tab bar both open this
  * same sheet (platform features, then news desks). Sheet-only mode lets
  * home-nav load this file without painting a second bottom bar. */
 window.WLModern={openSections:openSheet,closeSections:closeSheet};
 if(window.__wlModernSheetOnly)return;

 // 1) Section chips (mobile): mirror the primary nav so sections are one tap away
 const header=document.querySelector('header.wl-header,header');
 const primary=[...document.querySelectorAll('.wl-nav-scroll a')];
 if(header&&primary.length){
  const bar=document.createElement('nav');bar.className='wlm-chips';bar.dataset.languageManaged='';bar.setAttribute('aria-label',t('تنقل سريع بين الأقسام','Quick sections'));
  const inner=document.createElement('div');inner.className='wlm-chips-in';
  const labelOf=a=>a.querySelector(`:scope > span[lang="${document.documentElement.lang}"]`)?.textContent.trim() ?? a.textContent.trim();
  primary.forEach(a=>{
   const c=document.createElement('a');c.className='wlm-chip';c.href=a.getAttribute('href');
   if(a.hreflang)c.hreflang=a.hreflang;
   if(a.classList.contains('wl-nav-link--live')){c.classList.add('wlm-chip--live');c.innerHTML='<i aria-hidden="true"></i>';c.append(labelOf(a));}
   else c.textContent=labelOf(a);
   if(a.dataset.category){
    c.dataset.readerCategory=a.dataset.category;
    c.addEventListener('click',e=>{
     if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||!document.body.classList.contains('wl-home'))return;
     e.preventDefault();a.click();
    });
   }
   inner.appendChild(c);
  });
  const all=null; // five doors only; the full directory lives in the drawer
  bar.appendChild(inner);header.after(bar);
  const syncChips=()=>{
   bar.setAttribute('aria-label',t('تنقل سريع بين الأقسام','Quick sections'));
   primary.forEach((a,i)=>{
    const chip=inner.children[i];const label=labelOf(a);
    if(chip.lastChild?.nodeType===Node.TEXT_NODE)chip.lastChild.nodeValue=label;
    const current=a.getAttribute('aria-current');
    chip.classList.toggle('is-active',!!current);
    if(current)chip.setAttribute('aria-current',current);else chip.removeAttribute('aria-current');
   });
   if(all)all.textContent=t('كل الأقسام','All sections');
  };
  syncChips();document.addEventListener('wrldline:category',syncChips);document.addEventListener('wrldline:language',syncChips);
 }

 // 2) Mobile bottom tab bar. The centre slot is Sections (approved
 // 2026-12-17): it opens the sheet above with every platform feature first,
 // then every news desk and branch, so Shorts and the rest are never buried.
 // Wide screens keep the five-door primary bar untouched.
 const tab=document.createElement('nav');tab.className='wlm-tabbar';tab.dataset.languageManaged='';
 /* Clean routes and file routes are the same page: /map, /map/ and
  * /map.html must all select War Room. Match the exact final segment so
  * /news-map.html (coverage map) never selects it by suffix. */
 const page=(path.replace(/\/+$/,'').split('/').pop()||'').replace(/\.html$/,'');
 const inSection=/\/section\//.test(path)&&!/section\/rights/.test(path);
 const items=[
  {k:'home',l:['الرئيسية','Home'],h:'/',active:isHome},
  {k:'map',l:['غرفة الحرب','War Room'],h:'/map.html',active:page==='map'},
  {k:'grid',l:['الأقسام','Sections'],btn:openSheet,cls:'wlm-tab--sections',dialog:'wlmSectionsSheet',active:inSection||page==='sections'},
  {k:'scale',l:['الحقوق','Rights'],h:'/section/rights',active:/section\/rights/.test(path)||page==='rights'},
  {k:'book',l:['الموسوعة','Encyclopedia'],h:'/history.html',active:/^history(?:-|$)/.test(page)}
 ];
 items.forEach(i=>{
  const el=document.createElement(i.btn?'button':'a');el.className='wlm-tab'+(i.cls?' '+i.cls:'')+(i.active?' is-active':'');
  if(i.btn){el.type='button';el.addEventListener('click',i.btn);}else el.href=i.h;
  if(i.dialog){el.setAttribute('aria-haspopup','dialog');el.setAttribute('aria-controls',i.dialog);el.setAttribute('aria-expanded','false');sectionsBtn=el;}
  if(i.active&&!i.btn)el.setAttribute('aria-current','page');
  el.innerHTML=svg(i.k)+'<span>'+t(...i.l)+'</span>';tab.appendChild(el);
 });
 document.body.appendChild(tab);document.body.classList.add('wlm-has-tabbar');
 const syncTab=()=>{
  tab.setAttribute('aria-label',t('التنقل الرئيسي','Main navigation'));
  items.forEach((item,i)=>{tab.children[i].querySelector('span').textContent=t(...item.l);});
 };
 tab.setAttribute('aria-label',t('التنقل الرئيسي','Main navigation'));
 document.addEventListener('wrldline:language',syncTab);
})();
