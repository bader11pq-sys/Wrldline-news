import { createClient } from "npm:@supabase/supabase-js@2";

// AI editorial generation was removed on 2026-12-16 with every other AI
// provider. This endpoint keeps its authentication and run-log contract so
// existing schedules receive an explicit "skipped" answer, but it no longer
// researches or generates drafts. Editorial pieces are written by editors.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "https://vmaxbnogmmfyrcucapnq.supabase.co";
const SITE = Deno.env.get("SITE_URL") || "https://al-ghaib.us.ci";
const CORS = { "Access-Control-Allow-Origin": SITE, "Access-Control-Allow-Headers": "content-type, x-wrldline-editorial-secret", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" };
const reply = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reply({ error: "POST required" }, 405);
  const supplied = req.headers.get("x-wrldline-editorial-secret") || "";
  if (supplied.length < 32) return reply({ error: "Unauthorized" }, 401);
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch { return null; } })();
  if (!service) return reply({ error: "Supabase service credential missing" }, 500);
  const db = createClient(SUPABASE_URL, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const auth = await db.from("editorial_runtime_auth").select("secret_hash").eq("singleton", true).maybeSingle();
  if (auth.error || !auth.data?.secret_hash) return reply({ error: "Editorial authentication not configured" }, 503);
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied));
  const hash = Array.from(new Uint8Array(raw)).map(x => x.toString(16).padStart(2, "0")).join("");
  if (hash.length !== auth.data.secret_hash.length) return reply({ error: "Unauthorized" }, 401);
  let mismatch = 0; for (let i = 0; i < hash.length; i++) mismatch |= hash.charCodeAt(i) ^ auth.data.secret_hash.charCodeAt(i);
  if (mismatch !== 0) return reply({ error: "Unauthorized" }, 401);
  let body: any = {}; try { body = await req.json(); } catch {}
  const mode = String(body.mode || "");
  if (!["hourly", "dossier", "watchlist", "context_monthly", "context_monitor", "mirror", "self_test"].includes(mode)) return reply({ error: "Unsupported mode" }, 400);
  const begun = await db.from("editorial_run_log").insert({ mode, status: "skipped" }).select("id").single();
  if (begun.error) return reply({ error: begun.error.message }, 500);
  return reply({
    ok: true,
    skipped: true,
    mode,
    reason: "ai_generation_removed",
    message: "AI editorial generation is retired. Drafts are written by editors; the news pipeline runs on RSS and rules.",
    run_id: begun.data.id,
  });
});
