import { normalizeCategory, resolveSourceLanguage, normalizeScope, inferSourceScope, TAXONOMY_VERSION } from "../_shared/taxonomy.ts";
import { classifyByRules, extractiveSummary, RULES_VERSION } from "../_shared/rules-classifier.mjs";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "https://vmaxbnogmmfyrcucapnq.supabase.co";
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || Deno.env.get("SUPABASE_SECRET_KEY") || "";
const DB_HEADERS = { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY, "Content-Type": "application/json" };
const SOURCE_CATALOG_URL = "https://raw.githubusercontent.com/bader11pq-sys/Wrldline-news/main/source-catalog.json";
const URGENT = /\bBREAKING(?: NEWS)?\b|\bJUST IN\b|\bLIVE\b|عاجل|الآن|قبل قليل|تطور عاجل|نبأ عاجل|خبر عاجل/i;
const COUNTRY_BY_NAME = {"الجزيرة":"دولي","BBC عربي":"دولي","CNN عربية":"دولي","العربية":"دولي","الشرق الأوسط":"دولي","سكاي نيوز عربية":"دولي","فرانس 24 عربي":"دولي","DW عربية":"دولي","وكالة الأنباء السعودية واس":"السعودية","كونا":"الكويت","الخليج":"الإمارات","الاتحاد":"الإمارات","البيان":"الإمارات","الشرق":"قطر","اليوم السابع":"مصر","المصري اليوم":"مصر","الغد":"الأردن","رؤيا":"الأردن","المدن":"لبنان","معاً":"فلسطين","عربي21":"دولي","هسبريس":"المغرب","الشروق":"الجزائر","تونس الرقمية":"تونس","ليبيا أخبار":"ليبيا","آر تي عربي":"دولي","النهار اللبنانية":"لبنان","العربي الجديد":"دولي","وكالة الأناضول العربية":"دولي","القدس العربي":"فلسطين","موزاييك إف إم":"تونس","يورونيوز عربي":"دولي","الصباح المغربية":"المغرب","الحرة":"دولي","عالم التقنية":"السعودية","أخبار الأمم المتحدة":"دولي","اندبندنت عربية":"دولي","نون بوست":"دولي","البوابة العربية للأخبار التقنية":"السعودية","عاجل":"السعودية","الرياض":"السعودية","عكاظ":"السعودية","إل بي سي آي اللبنانية":"لبنان","المدينة":"السعودية","شفق نيوز عربي":"العراق","عنب بلدي":"سوريا","السومرية":"العراق","BBC Top Stories":"دولي","NPR World":"دولي","BBC World":"دولي","Al Jazeera English":"دولي","The Guardian":"دولي","DW News":"دولي","France 24":"دولي","NPR":"دولي","The New York Times":"دولي","Sky News":"دولي","Reuters (Google News)":"دولي","Associated Press (Google News)":"دولي","CNN (Google News)":"دولي","AFP":"دولي","EFE":"دولي","dpa":"دولي","Kyodo News":"دولي","Jiji Press":"دولي","Xinhua":"دولي","TASS":"دولي","UPI":"دولي","Yonhap News Agency":"دولي","NHK World":"دولي","CNA":"دولي","Bernama":"دولي","ANSA":"دولي","The Hindu":"دولي","The Times of India":"دولي","The Indian Express":"دولي","Hindustan Times":"دولي","Dawn":"دولي","South China Morning Post":"دولي","The Japan Times":"دولي","Nikkei Asia":"دولي","The Korea Herald":"دولي","The Straits Times":"دولي","The Sydney Morning Herald":"دولي","ABC News Australia":"دولي","CBC News":"دولي","The Globe and Mail":"دولي","Toronto Star":"دولي","Le Monde":"دولي","El País":"دولي","Der Spiegel":"دولي","POLITICO Europe":"دولي","The Independent":"دولي","The Telegraph":"دولي","The Wall Street Journal":"دولي","Financial Times":"دولي","The Economist":"دولي","Bloomberg":"دولي","Axios":"دولي","Newsweek":"دولي"};

function decode(value = "", preserveLines = false) {
 let text=String(value).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
  .replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16)))
  .replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&apos;|&#39;/g,"'")
  .replace(/&lt;/g,"<").replace(/&gt;/g,">")
  .replace(/&(?:rlm|lrm);/gi,"").replace(/&nbsp;/gi," ")
  .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,"").replace(/\s*n2we&\s*$/i,"");
 if(preserveLines) return text.replace(/<br\s*\/?\s*>/gi,"\n").replace(/<\/(?:div|p|li)>/gi,"\n").replace(/<[^>]*>/g," ").replace(/[\t\f\v ]+/g," ").replace(/ *\n */g,"\n").replace(/\n{2,}/g,"\n").trim();
 return text.replace(/<br\s*\/?\s*>/gi," ").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
}
function tag(block: string,names: string[]) {
 for (const name of names) {
  const re=new RegExp("<"+name+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+name+">","i");
  const m=block.match(re); if(m) return decode(m[1]);
 }
 return "";
}
function xmlEntries(xml: string) {
 const rss=xml.match(/<item\b[\s\S]*?<\/item>/gi)||[];
 const atom=xml.match(/<entry\b[\s\S]*?<\/entry>/gi)||[];
 return rss.length?rss:atom;
}
function entryLink(block: string) {
 const href=(block.match(/<link\b[^>]*href=["']([^"']+)["']/i)||[])[1];
 if(href) return decode(href);
 const link=tag(block,["link"]);
 if(/^https?:\/\//i.test(link)) return link;
 return tag(block,["guid","id"]);
}
function entryImage(block: string) {
 const m=block.match(/<(?:enclosure|media:content|media:thumbnail)[^>]*(?:url|href)=["']([^"']+)["']/i)||block.match(/<img[^>]+src=["']([^"']+)["']/i);
 return m?decode(m[1]):null;
}
function parsedDate(value: string | null | undefined) {
 if(!value) return null;
 const d=new Date(value);
 return Number.isNaN(d.getTime())?null:d.toISOString();
}
async function requestText(url: string,timeout=7000) {
 const headers={"User-Agent":"Mozilla/5.0 (compatible; WRLDLINE-News/3.0; +https://al-ghaib.us.ci)","Accept":"application/rss+xml, application/atom+xml, application/xml, text/xml, */*"};
 for(let attempt=0;attempt<3;attempt++) {
  const r=await fetch(url,{headers,signal:AbortSignal.timeout(timeout)});
  if(r.ok) return await r.text();
  const retryable=[408,425,429,500,502,503,504].includes(r.status);
  if(!retryable||attempt===2) throw new Error("HTTP "+r.status);
  const retryAfter=r.headers.get("retry-after");
  let delay=600*(attempt+1);
  if(retryAfter) {
   const seconds=Number(retryAfter);
   if(Number.isFinite(seconds)) delay=Math.min(8000,Math.max(500,seconds*1000));
   else {
    const retryAt=Date.parse(retryAfter);
    if(!Number.isNaN(retryAt)) delay=Math.min(8000,Math.max(500,retryAt-Date.now()));
   }
  }
  await new Promise(resolve=>setTimeout(resolve,delay));
 }
 throw new Error("Request failed after retries");
}
function isFeedDocument(xml: string) {
 const value=String(xml||"").replace(/^\uFEFF/,"").trimStart().replace(/^<\?xml[^>]*\?>\s*/i,"").trimStart();
 return /^<(?:rss|feed|rdf:RDF)\b/i.test(value);
}
function googleFallback(feed: any) {
 try {
  const u=new URL(feed.url);
  if(u.hostname.includes("news.google.com")) return null;
  const rawDomain=u.hostname.replace(/^www\./,""); const domain=rawDomain==="alsharq.net"?"al-sharq.com":rawDomain;
  const english=feed.lang==="en";
  const q="site:"+domain+" when:1d";
  return "https://news.google.com/rss/search?q="+encodeURIComponent(q)+"&hl="+(english?"en-US&gl=US&ceid=US:en":"ar&gl=SA&ceid=SA:ar");
 } catch { return null; }
}
function isPublisherNoise(title: string) {
 const value=String(title||"").trim().toLowerCase();
 return /^(?:kuna news agency\\s*-\\s*كونا|- trt world|nam news network \\(nnn\\) - the non aligned movement - bernama|the non aligned movement - bernama|- japan wire by kyodo news|- جريدة الوطن السعودية|bernama mrem \\(eng\\) - bernama mrem|\\| afp\\.com - afp\\.com|latest news - xinhua|جريدة الغد المطبوعة - جريدة الغد|- efe - agencia de noticias|آخر الأخبار العاجلة في العراق وكوردستان والعالم(?:\\s*[-–—|]\\s*شفق نيوز)?|نوفمبر\\s+20\\d{2}(?:\\s*[-–—|]\\s*شفق نيوز)?|أرقام\\s*:\\s*.*(?:الاخبار|الأخبار).*(?:تاسي|سوق الأسهم)|مباشر\\s*[—–-]\\s*الأخبار المالية والأسواق والرؤى الاستثمارية)$/i.test(value);
}
function parseGeneral(xml: string,feed: any) {
 return xmlEntries(xml).slice(0,25).map((block: string)=>{
  const title=tag(block,["title"]),url=entryLink(block);
  if(!title||isPublisherNoise(title)||!/^https?:\/\//i.test(url)) return null;
  const summary=tag(block,["description","summary","content:encoded","content"]);
  const date=tag(block,["pubDate","published","updated","dc:date"]);
  const publishedAt=parsedDate(date);
  if(!publishedAt) return null;
  const language=resolveSourceLanguage(feed.lang,title+" "+summary);
  // Provider-free pipeline: keyword rules + source section classify the
  // story at ingest, and the summary is extractive from the RSS text.
  // A headline repeated as its own summary is rejected (empty summary,
  // held for review) instead of being published as-is.
  const ruled=classifyByRules({title,summary,sourceCategory:normalizeCategory(feed.category)});
  const cleanSummary=extractiveSummary(title,summary);
  const sourceScope=normalizeScope(feed.source_scope||inferSourceScope(feed));
  return {url,title:title.slice(0,500),summary:cleanSummary,image_url:entryImage(block),category:ruled.category,topics:[ruled.category,...ruled.secondary.filter((v:string)=>v!=="world")],feed_id:feed.id||null,country:null,event_country:null,source_scope:sourceScope,source_language:language.language,language_detection:language.detection,source_name:feed.name,source_url:feed.url,lang:language.language,verification:"unconfirmed",published_at:publishedAt,ai_classification_status:"classified",ai_classified_at:new Date().toISOString(),classification_confidence:ruled.confidence,classification_model_version:RULES_VERSION,editorial_status:cleanSummary?"published":"review",classification_reason:("rules:"+ruled.reason).slice(0,300),taxonomy_version:TAXONOMY_VERSION};
 }).filter(Boolean);
}
async function dbRequest(path: string,init: RequestInit & {headers?: Record<string,string>} = {}) {
 return await fetch(SUPABASE_URL+"/rest/v1/"+path,{...init,headers:{...DB_HEADERS,...(init.headers||{})}});
}
async function updateRun(id: string | number,patch: Record<string,unknown>) {
 if(!id) return;
 await dbRequest("news_ingestion_runs?id=eq."+id,{method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify({...patch,finished_at:new Date().toISOString()})});
}
async function beginRun(pipeline: string) {
 const r=await dbRequest("news_ingestion_runs",{method:"POST",headers:{"Prefer":"return=representation"},body:JSON.stringify({pipeline,trigger_source:"supabase_cron"})});
 if(!r.ok) throw new Error("Run log insert failed: "+r.status+" "+(await r.text()).slice(0,180));
 const rows=await r.json(); return rows?.[0]?.id;
}
async function processGeneralFeed(feed: any) {
 let lastError="No parseable entries";
 const candidates=[feed.url,googleFallback(feed)].filter(Boolean);
 for(let i=0;i<candidates.length;i++) {
  try {
   const xml=await requestText(candidates[i],7000);
   const entries=xmlEntries(xml);
   const parsedRows=parseGeneral(xml,feed);
   const rows=[...new Map(parsedRows.map((row:any)=>[row.url,row])).values()];
   if(!rows.length) {
    if(entries.length===0&&isFeedDocument(xml)) return {ok:true,name:feed.name,parsed:0,usedFallback:i>0,no_new_items:true};
    throw new Error("Feed returned no parseable RSS/Atom entries");
   }
   const saved=await dbRequest("articles?on_conflict=url",{method:"POST",headers:{"Prefer":"resolution=ignore-duplicates,return=minimal"},body:JSON.stringify(rows)});
   if(!saved.ok) throw new Error("Database HTTP "+saved.status+" "+(await saved.text()).slice(0,160));
   return {ok:true,name:feed.name,parsed:rows.length,usedFallback:i>0};
  } catch(e: any) { lastError=String(e?.message||e).slice(0,200); }
 }
 return {ok:false,name:feed.name,parsed:0,error:lastError};
}
async function setFeedHealth(feed: any,result: any) {
 const query="feeds?url=eq."+encodeURIComponent(feed.url);
 const patch={last_fetched:result.ok?new Date().toISOString():null,last_error:result.ok?null:result.error,active:true,category:normalizeCategory(feed.category),lang:feed.lang||"en",source_scope:normalizeScope(feed.source_scope||inferSourceScope(feed))};
 const r=await dbRequest(query,{method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify(patch)});
 return r.ok;
}
async function ensureSourceCatalog() {
 const response=await fetch(SOURCE_CATALOG_URL,{signal:AbortSignal.timeout(15000)});
 if(!response.ok) throw new Error("Source catalog HTTP "+response.status);
 const catalog=await response.json();
 if(!Array.isArray(catalog)||catalog.length!==80) throw new Error("Source catalog must contain exactly 80 sources");
 const urls=catalog.map((feed:any)=>String(feed?.url||""));
 if(urls.some((url:string)=>!(url.startsWith("https://")||url.startsWith("http://")) )||new Set(urls).size!==80) throw new Error("Source catalog contains invalid or duplicate URLs");
 const breakingSources=catalog.filter((feed:any)=>feed?.breaking===true);
 if(breakingSources.length!==24||breakingSources.some((feed:any)=>!String(feed?.breaking_domain||"").trim())) throw new Error("Source catalog must define exactly 24 breaking-monitor sources with publisher domains");
 const rows=catalog.map((feed:any)=>({
  name:String(feed.name||feed.url).slice(0,180),
  url:String(feed.url),
  lang:feed.lang==="ar"?"ar":"en",
  category:normalizeCategory(feed.category),
  country:feed.country||null,
  active:true,
  pipeline:"general",
  source_scope:normalizeScope(feed.source_scope||inferSourceScope(feed)),
  source_kind:"publisher_feed"
 }));
 for(let offset=0;offset<rows.length;offset+=40) {
  const saved=await dbRequest("feeds?on_conflict=url",{
   method:"POST",
   headers:{"Prefer":"resolution=merge-duplicates,return=minimal"},
   body:JSON.stringify(rows.slice(offset,offset+40))
  });
  if(!saved.ok) throw new Error("Source catalog write HTTP "+saved.status+" "+(await saved.text()).slice(0,180));
 }
 return {configured_sources:80,breaking_monitors:breakingSources.length};
}
async function runGeneral() {
 const catalog=await ensureSourceCatalog();
 const r=await dbRequest("feeds?select=id,name,url,lang,category,source_scope,active&pipeline=eq.general&active=eq.true&order=name.asc&limit=81");
 if(!r.ok) throw new Error("Could not load feeds: "+r.status+" "+(await r.text()).slice(0,160));
 const feeds=await r.json();
 const uniqueUrls=new Set(feeds.map((feed:any)=>feed.url));
 if(feeds.length!==80||uniqueUrls.size!==80) throw new Error("RSS registry must have exactly 80 active unique sources; found "+feeds.length);
 const runId=await beginRun("general");
 let next=0; const results=new Array(feeds.length);
 async function worker() {
  while(next<feeds.length) {
   const i=next++; const result=await processGeneralFeed(feeds[i]); results[i]=result;
   await setFeedHealth(feeds[i],result).catch(()=>false);
  }
 }
 await Promise.all(Array.from({length:12},worker));
 const summary={
  pipeline:"general",
  configured_sources:catalog.configured_sources,
  breaking_monitors:catalog.breaking_monitors,
  feeds:feeds.length,
  successful:results.filter(x=>x?.ok).length,
  failed:results.filter(x=>!x?.ok).length,
  parsed_items:results.reduce((n,x)=>n+(x?.parsed||0),0),
  fallbacks:results.filter(x=>x?.usedFallback).length
 };
 await updateRun(runId,{source_count:summary.feeds,successful_sources:summary.successful,failed_sources:summary.failed,parsed_items:summary.parsed_items,error_summary:results.filter(x=>!x?.ok).slice(0,12).map(x=>String(x?.name||"unknown")+": "+String(x?.error||"failed")).join(" | ")||null});
 return summary;
}

async function runBreaking() {
 const runId=await beginRun("breaking");
 // Truth in labelling: a story older than 24 hours is never "breaking".
 const staleCutoff=new Date(Date.now()-24*60*60*1000).toISOString();
 await dbRequest("articles?is_breaking=eq.true&published_at=lt."+encodeURIComponent(staleCutoff),{method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify({is_breaking:false})}).catch(()=>null);
 const cutoff=new Date(Date.now()-2*60*60*1000).toISOString();
 const response=await dbRequest("articles?select=id,title,source_name,published_at,is_breaking&editorial_status=eq.published&published_at=gte."+encodeURIComponent(cutoff)+"&or=(is_breaking.eq.false,is_breaking.is.null)&order=published_at.desc&limit=2000");
 if(!response.ok) throw new Error("Breaking scan failed: "+response.status+" "+(await response.text()).slice(0,180));
 const rows=await response.json();
 const matches=rows.filter((article:any)=>{
  const published=Date.parse(article.published_at||"");
  const age=Date.now()-published;
  return typeof article.title==="string"&&URGENT.test(article.title)&&Number.isFinite(published)&&age>=-300000&&age<=2*60*60*1000;
 }).slice(0,500);
 for(let offset=0;offset<matches.length;offset+=100) {
  const ids=matches.slice(offset,offset+100).map((article:any)=>article.id).filter(Boolean);
  if(!ids.length) continue;
  const saved=await dbRequest("articles?id=in.("+ids.join(",")+")",{method:"PATCH",headers:{"Prefer":"return=minimal"},body:JSON.stringify({is_breaking:true})});
  if(!saved.ok) throw new Error("Could not flag urgent articles: "+saved.status+" "+(await saved.text()).slice(0,180));
 }
 const sources=new Set(matches.map((article:any)=>String(article.source_name||"").trim()).filter(Boolean));
 await updateRun(runId,{source_count:sources.size,successful_sources:sources.size,failed_sources:0,parsed_items:matches.length,error_summary:null});
 return {pipeline:"breaking",scanned:rows.length,flagged:matches.length,sources:sources.size};
}


// Stories publish in their original language with a language label.
// Machine translation providers were removed from the pipeline on
// 2026-12-16; editors may still add a human translation manually.
// The mode stays as a harmless no-op so existing cron schedules that
// still call it do not error.
async function runTranslation() {
 return {pipeline:"translation",skipped:"original_language_publishing",scanned:0,selected:0,translated:0,generated:0,awaiting_human_review:0,rejected_ignored:0,translation_changed:0,already_translated:0,failed:0,deferred:0};
}

Deno.serve(async (req) => {
 if(req.method!=="POST") return Response.json({error:"POST required"},{status:405});
 if(!SERVICE_KEY) return Response.json({error:"Missing service key"},{status:500});
 const authCheck=await dbRequest("rpc/verify_wrldline_cron_secret",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_secret:req.headers.get("x-wrldline-cron-secret")||""})});
 if(!authCheck.ok || (await authCheck.json())!==true) return Response.json({error:"Unauthorized"},{status:401});
 let mode="unknown";
 try {
  const body=await req.json(); mode=body?.mode;
  // No-write probe: the Vault-backed cron verifier above has already authorized this caller.
  // Return before ingestion, feed health updates, run logging, or other database writes.
  if(mode==="auth-check") return Response.json({ok:true,mode:"auth-check"});
  const result=mode==="general"?await runGeneral():mode==="breaking"?await runBreaking():mode==="translation"?await runTranslation():null;
  if(!result) return Response.json({error:"mode must be auth-check, general, breaking, or translation"},{status:400});
  console.log("WRLDLINE_CRON_SUMMARY "+JSON.stringify(result));
  return Response.json({ok:true,...result});
 } catch(e: any) {
  console.error("WRLDLINE_CRON_ERROR",mode,String(e?.stack||e));
  return Response.json({ok:false,mode,error:String(e?.message||e)},{status:500});
 }
});
