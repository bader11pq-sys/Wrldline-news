// Votes are written only by the service role, are never readable by a visitor, and
// the only aggregate view is the editor-only report.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { PGlite } = require("@electric-sql/pglite");

const read = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const UP = "supabase/migrations/20261226170000_article_feedback.sql";
const DOWN = "supabase/rollbacks/20261226170000_article_feedback.down.sql";
const A1 = "00000000-0000-4000-8000-000000000101";
const A2 = "00000000-0000-4000-8000-000000000102";

async function setup() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    grant usage on schema auth to anon,authenticated; grant execute on all functions in schema auth to anon,authenticated;
    grant usage on schema public to anon,authenticated;
    create table public.articles(id uuid primary key, title text, editorial_status text not null default 'published');
    alter table public.articles enable row level security;
    insert into public.articles(id,title,editorial_status) values
      ('${A1}','خبر أول','published'),('${A2}','خبر ثانٍ','published');`);
  await db.exec(read(UP));
  return db;
}

const asRole = async (db, role) => { await db.exec(`reset role; set role ${role}`); };
const asEditor = async (db, editor = true) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${editor ? "33333333-3333-4333-8333-333333333333" : ""}',false);
    select set_config('request.jwt.claims','${editor ? '{"app_metadata":{"role":"editor"}}' : "{}"}',false)`);
};

test("a visitor cannot read or write votes directly", async () => {
  const db = await setup();
  await asRole(db, "anon");
  await assert.rejects(db.exec(`select * from public.article_feedback`), /permission denied/);
  await assert.rejects(db.exec(`insert into public.article_feedback(article_id,vote) values ('${A1}','useful')`), /permission denied/);
});

test("the service role records a vote and the report aggregates it for editors only", async () => {
  const db = await setup();
  await asRole(db, "service_role");
  await db.exec(`insert into public.article_feedback(article_id,vote,locale) values
    ('${A1}','useful','ar'),('${A1}','useful','en'),('${A1}','not_useful','ar'),('${A2}','not_useful','ar')`);
  await asEditor(db);
  const report = (await db.query("select public.article_feedback_report(7) as r")).rows[0].r;
  assert.equal(report.totals.useful, 2);
  assert.equal(report.totals.not_useful, 2);
  assert.equal(report.totals.votes, 4);
  assert.equal(report.articles.length, 2);
  assert.equal(report.articles[0].article_id, A1);
  assert.equal(report.articles[0].useful, 2);
  assert.equal(report.articles[0].not_useful, 1);
  assert.equal(report.articles[0].title, "خبر أول");
});

test("the report refuses a visitor, a signed-in non-editor and a bad window", async () => {
  const db = await setup();
  await asEditor(db, false);
  await assert.rejects(db.query("select public.article_feedback_report(7)"), /Editorial role required/);
  await asEditor(db);
  await assert.rejects(db.query("select public.article_feedback_report(5)"), /Choose 1, 7, 30 or 90 days/);
  await asEditor(db, false);
  await assert.rejects(db.query("select public.article_feedback_report(30)"), /Editorial role required/);
});

test("only a known vote value and edition can be stored", async () => {
  const db = await setup();
  await asRole(db, "service_role");
  await assert.rejects(db.exec(`insert into public.article_feedback(article_id,vote) values ('${A1}','helpful')`), /check/);
  await assert.rejects(db.exec(`insert into public.article_feedback(article_id,vote,locale) values ('${A1}','useful','fr')`), /check/);
  await assert.rejects(db.exec(`insert into public.article_feedback(article_id,vote) values ('99999999-0000-4000-8000-000000000999','useful')`), /foreign key/);
});

test("the rollback removes the table and the report", async () => {
  const db = await setup();
  await db.exec(read(DOWN));
  await assert.rejects(db.query("select * from public.article_feedback"), /does not exist/);
  await assert.rejects(db.query("select public.article_feedback_report(7)"), /does not exist/);
});
