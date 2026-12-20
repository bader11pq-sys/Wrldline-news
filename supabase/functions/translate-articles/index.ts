import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Machine translation was removed from the pipeline on 2026-12-16 along with
// every other AI provider. Stories publish in their original language with a
// language label; editors may still add a human translation manually.
// This endpoint stays as an authenticated no-op so existing schedules and
// admin buttons receive an explicit answer instead of an error.

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("SITE_URL") || "https://al-ghaib.us.ci",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Vary": "Origin",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || (() => { try { return JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default; } catch { return null; } })();
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch { return null; } })();
  if (!url || !anon || !service) return json({ error: "Supabase server configuration is incomplete." }, 500);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (token !== service) {
    if (!token) return json({ error: "Authentication required." }, 401);
    const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await auth.auth.getUser(token);
    if (error || !data.user) return json({ error: "Invalid session." }, 401);
    if (!["admin", "editor"].includes(data.user.app_metadata?.role)) return json({ error: "Editorial access required." }, 403);
  }
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
  const ids: string[] = Array.isArray(body.article_ids)
    ? [...new Set((body.article_ids as unknown[]).filter((x): x is string => typeof x === "string"))].slice(0, 20)
    : [];
  return json({
    ok: true,
    disabled: true,
    code: "ORIGINAL_LANGUAGE_PUBLISHING",
    message: "Machine translation is retired. Stories publish in their original language; add a human translation manually if needed.",
    processed: ids.length,
    results: ids.map((id: string) => ({ id, status: "original_language", generated: false })),
  });
});
