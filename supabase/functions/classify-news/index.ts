import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { TAXONOMY_VERSION } from "../_shared/taxonomy.ts";
import { resolveSupabaseServiceKey, isSupabaseServiceRequest, serviceClientOptions } from "../_shared/service-key.mjs";
import {
  classifyByRules,
  extractiveSummary,
  hasExplicitExclusiveWording,
  isFreshForLabel,
  RULES_VERSION,
} from "../_shared/rules-classifier.mjs";

// Provider-free classification (2026-12-16): AI providers were removed from the pipeline after exhausted free quotas silently stopped
// it. Classification is keyword rules + the source feed's own section, the
// summary is extractive from the source text, and no external call is made.
// The ai_* column names are legacy schema and are kept unchanged.

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("SITE_URL") || "https://al-ghaib.us.ci",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-wrldline-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Vary": "Origin",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

// Rules are free and instant, so the old 60-minute AI window (which expired
// the whole backlog during provider outages) is widened to 48 hours.
function isWithinWindow(article: any) {
  const ts = Date.parse(article.published_at || "");
  const age = Date.now() - ts;
  return Number.isFinite(ts) && age >= -300000 && age <= 48 * 60 * 60 * 1000;
}
function isTelegram(a: any) {
  return /t\.me|telegram\.me|telegram/i.test([a.url, a.source_url, a.source_name].filter(Boolean).join(" "));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || (() => { try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default; } catch { return null; } })();
  const serviceKey = resolveSupabaseServiceKey({
    SUPABASE_SECRET_KEY: Deno.env.get("SUPABASE_SECRET_KEY") || "",
    SUPABASE_SECRET_KEYS: Deno.env.get("SUPABASE_SECRET_KEYS") || "",
    SUPABASE_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
  });
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: "Supabase server configuration is incomplete." }, 500);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  // Background workers authenticate with the exact server-side service-role key.
  // Browser/editor requests still require a real user session with trusted app_metadata.
  const isTrustedWorker = isSupabaseServiceRequest(req.headers, serviceKey);
  if (!isTrustedWorker) {
    if (!token) return json({ error: "Authentication required." }, 401);
    const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: userError } = await authClient.auth.getUser(token);
    if (userError || !userData.user) return json({ error: "Invalid session." }, 401);
    const role = userData.user.app_metadata?.role;
    if (!["editor", "admin"].includes(role)) return json({ error: "Editorial access required." }, 403);
  }

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
  const ids = Array.isArray(body.article_ids) ? [...new Set(body.article_ids.filter((id: unknown) => typeof id === "string"))].slice(0, 10) : [];
  if (!ids.length) return json({ error: "Send 1 to 10 article_ids." }, 400);

  const db = createClient(supabaseUrl, serviceKey, serviceClientOptions(serviceKey));
  const { data: articles, error: fetchError } = await db.from("articles")
    .select("id,title,summary,category,source_name,source_url,url,published_at,received_at,event_country,classification_claimed_at,classification_attempts,ai_classification_status,classification_reason")
    .in("id", ids);
  if (fetchError) return json({ error: "Could not load articles." }, 500);

  const results: any[] = [];
  for (const article of articles || []) {
    if (article.classification_reason === "editorial_metadata" || !["pending", "processing", "failed", "needs_review"].includes(article.ai_classification_status)) {
      results.push({ id: article.id, status: "classification_preserved" }); continue;
    }
    const currentRow = (patch: Record<string, unknown>) => {
      let query = db.from("articles").update(patch).eq("id", article.id)
        .eq("ai_classification_status", article.ai_classification_status);
      query = article.classification_reason === null
        ? query.is("classification_reason", null) : query.eq("classification_reason", article.classification_reason);
      return article.classification_claimed_at === null
        ? query.is("classification_claimed_at", null) : query.eq("classification_claimed_at", article.classification_claimed_at);
    };
    if (!isWithinWindow(article)) {
      await currentRow({ ai_classification_status: "expired", classification_claimed_at: null, classification_last_error: "expired: outside the 48h classification window" });
      results.push({ id: article.id, status: "expired_ignored" }); continue;
    }
    if (isTelegram(article)) {
      await currentRow({ ai_classification_status: "skipped", classification_claimed_at: null, classification_last_error: "telegram_ticker_only" });
      results.push({ id: article.id, status: "telegram_ticker_only" });
      continue;
    }
    try {
      const ruled = classifyByRules({
        title: article.title || "",
        summary: article.summary || "",
        sourceCategory: article.category || "",
      });
      const summary = extractiveSummary(article.title || "", article.summary || "");
      const exclusive = hasExplicitExclusiveWording(article.title)
        && isFreshForLabel(article.published_at);
      const update = {
        category: ruled.category,
        topics: [ruled.category, ...ruled.secondary.filter((v: string) => v !== "world")],
        classification_confidence: ruled.confidence,
        classification_reason: ("rules:" + ruled.reason).slice(0, 300),
        classification_model_version: RULES_VERSION,
        taxonomy_version: TAXONOMY_VERSION,
        classification_claimed_at: null,
        classification_retry_after: null,
        classification_last_error: null,
        // Legacy ai_* columns: extractive summary only; no generated
        // reader-impact/watch-next/risk claims without a provider.
        ai_summary: summary,
        ai_reader_impact: "",
        ai_watch_next: "",
        ai_risk_level: "unknown",
        ai_risk_score: 0,
        ai_confidence: ruled.confidence,
        ai_latitude: null,
        ai_longitude: null,
        is_exclusive: exclusive,
        exclusive_type: exclusive ? "exclusive_scoop" : null,
        exclusive_reason: exclusive ? "explicit publisher wording in headline" : "",
        exclusive_confidence: exclusive ? 0.9 : 0,
        ai_classification_status: "classified",
        ai_classified_at: new Date().toISOString(),
      };
      const { error: updateError, data: updated } = await currentRow(update).select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) { results.push({ id: article.id, status: "concurrent_update_preserved" }); continue; }
      results.push({
        id: article.id, status: "classified", provider: RULES_VERSION,
        providers_used: [RULES_VERSION], category: ruled.category,
        topic: ruled.category, confidence: ruled.confidence,
        has_summary: Boolean(summary),
      });
    } catch (error) {
      const attempts = Number(article.classification_attempts || 1);
      const retryAfter = attempts >= 5 ? null : new Date(Date.now() + Math.min(3600, 60 * Math.pow(2, Math.min(attempts - 1, 6))) * 1000).toISOString();
      await currentRow({
        ai_classification_status: "failed",
        ai_classified_at: new Date().toISOString(),
        classification_claimed_at: null,
        classification_retry_after: retryAfter,
        classification_last_error: String(error).slice(0, 500),
      });
      results.push({ id: article.id, status: "failed", error: String(error).slice(0, 220) });
    }
  }
  return json({ processed: results.length, results });
});
