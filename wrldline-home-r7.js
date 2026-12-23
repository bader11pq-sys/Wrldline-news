/* WRLDLINE home lead story. Follows the site theme; no breaking state is
   asserted here: the live badge stays hidden and the breaking strip stays off. */
(function(){
  var root=document.documentElement;
  function siteTheme(){ return root.getAttribute('data-theme')==='dark'?'dark':'light'; }
  var cityNames={'Asia/Riyadh':'الرياض','Asia/Dubai':'دبي','Asia/Qatar':'الدوحة','Asia/Kuwait':'الكويت','Asia/Bahrain':'المنامة','Asia/Muscat':'مسقط','Asia/Amman':'عمّان','Asia/Beirut':'بيروت','Asia/Baghdad':'بغداد','Asia/Damascus':'دمشق','Asia/Aden':'عدن','Asia/Aden2':'','Africa/Cairo':'القاهرة','Africa/Casablanca':'الدار البيضاء','Africa/Tunis':'تونس','Africa/Algiers':'الجزائر','Africa/Tripoli':'طرابلس','Africa/Khartoum':'الخرطوم','Europe/London':'لندن','Europe/Paris':'باريس','Europe/Berlin':'برلين','Europe/Istanbul':'إسطنبول','Europe/Madrid':'مدريد','Europe/Rome':'روما','Europe/Amsterdam':'أمستردام','America/New_York':'نيويورك','America/Chicago':'شيكاغو','America/Denver':'دنفر','America/Los_Angeles':'لوس أنجلوس','America/Toronto':'تورونتو','Asia/Karachi':'كراتشي','Asia/Kolkata':'كلكتا','Asia/Dhaka':'دكا','Asia/Jakarta':'جاكرتا','Asia/Kuala_Lumpur':'كوالالمبور','Asia/Singapore':'سنغافورة','Asia/Manila':'مانيلا','Asia/Tokyo':'طوكيو','Asia/Shanghai':'شنغهاي','Asia/Seoul':'سيول','Australia/Sydney':'سيدني','Australia/Melbourne':'ملبورن','Australia/Perth':'بيرث','Europe/Moscow':'موسكو','Africa/Nairobi':'نيروبي','Africa/Lagos':'لاغوس'};
  function zoneInfo(){
    try{
      var z=Intl.DateTimeFormat().resolvedOptions().timeZone||'';
      if(!z) return {name:'',zone:''};
      if(cityNames[z]) return {name:cityNames[z],zone:z};
      var seg=z.split('/').pop().replace(/_/g,' ');
      return {name:seg,zone:z};
    }catch(e){return {name:'',zone:''};}
  }
  function renderClock(el){
    try{
      var info=zoneInfo();
      var t=new Intl.DateTimeFormat('ar-u-nu-arab',{hour:'2-digit',minute:'2-digit',hour12:true}).format(new Date());
      var place=document.createElement('span'); place.textContent=info.name;
      var time=document.createElement('b'); time.textContent=t;
      el.replaceChildren(place,time);
      el.setAttribute('title','توقيت جهازك حسب المنطقة الزمنية: '+(info.zone||'غير معروفة'));
    }catch(e){}
  }
  function build(){
    var hero=document.querySelector('.wl-r6-hero'); if(!hero) return false;
    if(hero.dataset.built) return true;
    var card=hero.querySelector('.news-card'); if(!card) return false;
    hero.dataset.built='1';
    hero.setAttribute('data-wltheme',siteTheme());
    try{
      new MutationObserver(function(){ hero.setAttribute('data-wltheme',siteTheme()); })
        .observe(root,{attributes:true,attributeFilter:['data-theme']});
    }catch(e){}
    var bar=document.createElement('div'); bar.className='wl-live-bar';
    var title=document.createElement('div'); title.className='wl-live-title'; title.textContent='الخبر الرئيسي';
    var side=document.createElement('div'); side.className='wl-live-side';
    var badge=document.createElement('span'); badge.className='wl-live-badge'; badge.hidden=true; badge.textContent='مباشر';
    var clock=document.createElement('span'); clock.className='wl-clock';
    side.appendChild(badge); side.appendChild(clock);
    bar.appendChild(title); bar.appendChild(side);
    hero.insertBefore(bar, hero.firstChild);
    renderClock(clock);
    setInterval(function(){ renderClock(clock); }, 30000);
    var prog=document.createElement('div'); prog.className='wl-progress'; prog.setAttribute('aria-hidden','true');
    var fill=document.createElement('i'); prog.appendChild(fill);
    hero.insertBefore(prog, bar.nextSibling);
    function onScroll(){
      var h=document.documentElement.scrollHeight-window.innerHeight;
      var pct=h>0?Math.min(100,Math.max(0,(window.scrollY/h)*100)):0;
      fill.style.inlineSize=pct.toFixed(1)+'%';
    }
    window.addEventListener('scroll',onScroll,{passive:true}); onScroll();
    var content=card.querySelector('.card-content')||card;
    var glow=document.createElement('div'); glow.className='wl-glow'; glow.setAttribute('aria-hidden','true');
    content.insertBefore(glow, content.firstChild);
    var img=card.querySelector('img.card-image');
    if(img){
      var ph=document.createElement('div'); ph.className='wl-photo';
      img.parentNode.insertBefore(ph, img); ph.appendChild(img);
      var src=card.querySelector('.story-source-name a, .source-link, .story-source a');
      if(src){
        var cr=document.createElement('div'); cr.className='wl-credit';
        var lab=document.createElement('b'); lab.textContent='المصدر:';
        cr.appendChild(lab);
        cr.appendChild(document.createTextNode(' '+src.textContent.replace('↗','').trim()));
        ph.appendChild(cr);
      }
    }
    var cta=document.createElement('button'); cta.type='button'; cta.className='wl-cta'; cta.textContent='اقرأ الخبر كاملًا';
    var opener=card.querySelector('.reader-story-link');
    if(opener){ cta.setAttribute('data-open', opener.getAttribute('data-open')||''); }
    cta.addEventListener('click',function(){ if(opener) opener.click(); });
    content.appendChild(cta);
    return true;
  }
  var iv=setInterval(function(){ if(build()) clearInterval(iv); },250);
  build();
})();

/* desk controls panel: three labelled columns + an actions strip */
(function(){
  var box=document.querySelector('.wl-feed-controls'); if(!box||box.dataset.built) return;
  var labels=[['countryFilter','الدولة'],['formatFilter','الصيغة'],['sortFilter','الترتيب']];
  var cols=document.createElement('div'); cols.className='wl-cols';
  labels.forEach(function(p){
    var sel=document.getElementById(p[0]); if(!sel) return;
    var cell=document.createElement('label'); cell.className='wl-ctl';
    var k=document.createElement('span'); k.className='wl-ctl-k'; k.textContent=p[1];
    cell.appendChild(k); cell.appendChild(sel); cols.appendChild(cell);
  });
  var acts=document.createElement('div'); acts.className='wl-acts';
  var f=document.getElementById('followFeedButton'), r=document.getElementById('feedRefreshButton');
  if(f) acts.appendChild(f); if(r) acts.appendChild(r);
  box.innerHTML=''; box.appendChild(cols); box.appendChild(acts); box.dataset.built='1';
})();
