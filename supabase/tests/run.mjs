// The database, rebuilt from the repo and checked: `npm run test:db`.
//
// Builds a Postgres in memory (PGlite: no Docker, no Supabase project, never the live database), loads
// supabase-stubs.sql (Supabase's roles, auth.uid(), storage), runs every migration in order, then plays two fake
// people (A and B) and a signed-out visitor against the rules: drafts private, papers public to read and written
// only by their author, comments/votes/follows only as yourself, one vote per person per post, totals counted in
// the database, rate limits. It also replays the migrations onto a database shaped like the hand-made live one
// (doubles, a too-broad policy, RLS off on drafts) and checks they're cleaned up, and runs everything twice to
// show the migrations are safe to re-run.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, "..", "migrations");
const migrations = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
// EXTRA_SQL: one more file, run after the migrations (SQL that isn't in the repo yet)
const extra = process.env.EXTRA_SQL ? [[process.env.EXTRA_SQL, readFileSync(process.env.EXTRA_SQL, "utf8")]] : [];
const steps = [...migrations.map((f) => [f, readFileSync(join(dir, f), "utf8")]), ...extra];
const stubs = readFileSync(join(here, "supabase-stubs.sql"), "utf8");

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const PAPER = "00000000-0000-4000-8000-0000000000f1";
const PAPER_B = "00000000-0000-4000-8000-0000000000f2";

let passed = 0;
const failed = [];
const check = (name, ok, detail = "") => {
  if (ok) passed++;
  else failed.push(`${name}${detail ? `: ${detail}` : ""}`);
};

async function build({ before = "", twice = false } = {}) {
  const db = new PGlite();
  await db.exec(stubs);
  await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@example.test'), ('${B}', 'b@example.test');`);
  if (before) await db.exec(before);
  for (let round = 0; round < (twice ? 2 : 1); round++) {
    for (const [f, sql] of steps) {
      try {
        await db.exec(sql);
      } catch (e) {
        throw new Error(`${f}${round ? " (second run)" : ""}: ${e.message}`);
      }
    }
  }
  return db;
}

// Run one statement as someone: "anon", "service" (the site itself), or a user id.
async function as(db, who, sql, params = []) {
  if (who === "anon" || who === "service") {
    await db.exec(`set role ${who === "anon" ? "anon" : "service_role"}; set request.jwt.claim.sub = ''; set request.jwt.claims = '';`);
  } else {
    const claims = JSON.stringify({ sub: who, role: "authenticated", email: who === A ? "a@example.test" : "b@example.test" });
    await db.exec(`set role authenticated; set request.jwt.claim.sub = '${who}'; set request.jwt.claims = '${claims}';`);
  }
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role; set request.jwt.claim.sub = ''; set request.jwt.claims = '';");
  }
}
const tryAs = (db, who, sql, params) =>
  as(db, who, sql, params).then(
    (r) => ({ ok: true, rows: r.rows, n: r.rows.length || r.affectedRows || 0 }),
    (e) => ({ ok: false, error: `${e.code ?? ""} ${e.message}` }),
  );
const allowed = async (name, p) => {
  const r = await p;
  check(name, r.ok, r.error);
  return r;
};
const refused = async (name, p, like = /row-level security|permission denied|violates|own folder/i) => {
  const r = await p;
  check(name, !r.ok && like.test(r.error), r.ok ? `allowed (${r.n} rows)` : r.error);
};
const touches = async (name, p, n) => {
  const r = await p;
  check(name, r.ok && r.n === n, r.ok ? `touched ${r.n}, wanted ${n}` : r.error);
};

const paper = (id, extra = "") =>
  `insert into publications (id, author_name, slug, title, field, pdf_path${extra ? ", author_id" : ""})
   values ('${id}', 'Someone', 'p-${id.slice(-4)}', 'A paper', 'mathematics', coalesce(auth.uid()::text, 'x') || '/${id}.pdf'${extra ? `, '${extra}'` : ""})`;

// 1. A fresh database, built from the repo alone (twice over: every migration must be safe to re-run). --------
{
  const db = await build({ twice: true });
  check("rebuild: every migration applies to an empty database, twice", true);

  // Drafts
  await allowed("drafts: A saves a draft", tryAs(db, A, `insert into documents (id, source) values (gen_random_uuid(), 'hello')`));
  await touches("drafts: A sees their own draft", tryAs(db, A, `select * from documents`), 1);
  await touches("drafts: B sees none of A's", tryAs(db, B, `select * from documents`), 0);
  await touches("drafts: B can't change A's", tryAs(db, B, `update documents set source = 'mine now'`), 0);
  await touches("drafts: B can't delete A's", tryAs(db, B, `delete from documents`), 0);
  await refused("drafts: B can't save one as A", tryAs(db, B, `insert into documents (id, owner_id, source) values (gen_random_uuid(), '${A}', 'x')`));
  await refused("drafts: signed out sees nothing", tryAs(db, "anon", `select * from documents`));

  // Published papers
  await allowed("papers: A publishes", tryAs(db, A, paper(PAPER)));
  await allowed("papers: B publishes", tryAs(db, B, paper(PAPER_B)));
  await touches("papers: signed out reads them", tryAs(db, "anon", `select id from publications`), 2);
  await touches("papers: B can't change A's", tryAs(db, B, `update publications set title = 'mine' where id = '${PAPER}'`), 0);
  await touches("papers: B can't unpublish A's", tryAs(db, B, `delete from publications where id = '${PAPER}'`), 0);
  await refused("papers: B can't publish as A", tryAs(db, B, paper("00000000-0000-4000-8000-0000000000f3", A)));
  await refused("papers: signed out can't publish", tryAs(db, "anon", paper("00000000-0000-4000-8000-0000000000f4")));
  await touches("papers: A changes their own", tryAs(db, A, `update publications set title = 'Better' where id = '${PAPER}'`), 1);
  await touches("papers: A keeps their draft's fingerprint", tryAs(db, A, `update publications set draft_print = 'v1:abc' where id = '${PAPER}'`), 1);
  await touches("papers: B can't change A's fingerprint", tryAs(db, B, `update publications set draft_print = 'v1:x' where id = '${PAPER}'`), 0);
  await refused("papers: A can't give theirs to B", tryAs(db, A, `update publications set author_id = '${B}' where id = '${PAPER}'`));
  // Size limits (20261221000000_limits.sql)
  await refused("limits: a title over 500 characters", tryAs(db, A, `update publications set title = repeat('x', 501) where id = '${PAPER}'`));
  await refused("limits: LaTeX over 4M characters", tryAs(db, A, `update publications set source = repeat('x', 4000001) where id = '${PAPER}'`));
  await refused("limits: a slug that isn't one", tryAs(db, A, `update publications set slug = '../x' where id = '${PAPER}'`));
  await touches("limits: a real-sized paper is fine", tryAs(db, A, `update publications set source = repeat('x', 300000), abstract = repeat('y', 2000) where id = '${PAPER}'`), 1);
  await refused("limits: a draft over 4M characters", tryAs(db, A, `insert into documents (id, source) values (gen_random_uuid(), repeat('x', 4000001))`));

  // Profiles
  await allowed("profiles: A makes theirs", tryAs(db, A, `insert into profiles (id, display_name) values ('${A}', 'A')`));
  await touches("profiles: B can't change A's", tryAs(db, B, `update profiles set display_name = 'B was here' where id = '${A}'`), 0);
  await refused("profiles: B can't make one for A", tryAs(db, B, `insert into profiles (id, display_name) values ('${A}', 'fake')`));

  // Ideas
  await allowed("ideas: A posts", tryAs(db, A, `insert into ideas (author_name, field, body) values ('A', 'physics', 'what if?')`));
  await touches("ideas: B can't delete A's", tryAs(db, B, `delete from ideas`), 0);
  await refused("ideas: B can't post as A", tryAs(db, B, `insert into ideas (author_id, author_name, field, body) values ('${A}', 'A', 'physics', 'fake')`));
  await refused("ideas: signed out can't post", tryAs(db, "anon", `insert into ideas (author_name, field, body) values ('x', 'physics', 'x')`));

  // Comments
  const c = await allowed("comments: B comments on A's paper", tryAs(db, B, `insert into comments (kind, target_id, body) values ('paper', '${PAPER}', 'nice') returning id`));
  await refused("comments: B can't comment as A", tryAs(db, B, `insert into comments (kind, target_id, author_id, body) values ('paper', '${PAPER}', '${A}', 'fake')`));
  await refused("comments: signed out can't comment", tryAs(db, "anon", `insert into comments (kind, target_id, body) values ('paper', '${PAPER}', 'x')`));
  await allowed("comments: A comments on B's paper", tryAs(db, A, `insert into comments (kind, target_id, body) values ('paper', '${PAPER_B}', 'hm')`));
  const perPost = await tryAs(db, "anon", `select * from comment_counts(array['${PAPER}', '${PAPER_B}']::uuid[]) order by target_id`);
  check("comments: counted in the database, one row per post (signed out can ask)", perPost.ok && perPost.rows.length === 2 && perPost.rows.every((r) => r.n === 1 && r.kind === "paper"), JSON.stringify(perPost.rows ?? perPost.error));
  await touches("comments: B, the paper's author, removes A's comment on it", tryAs(db, B, `delete from comments where target_id = '${PAPER_B}'`), 1);
  await touches("comments: A (the paper's author) removes B's comment on it", tryAs(db, A, `delete from comments where id = '${c.rows?.[0]?.id}'`), 1);

  // Votes
  const vote = (who, id, v) =>
    tryAs(db, who, `insert into endorsements (user_id, kind, target_id, value) values ('${who}', 'paper', '${id}', ${v})
                    on conflict (user_id, kind, target_id) do update set value = excluded.value`);
  await allowed("votes: B upvotes A's paper", vote(B, PAPER, 1));
  await allowed("votes: B upvotes it again (a double click)", vote(B, PAPER, 1));
  await refused("votes: a second row for the same person and post is refused", tryAs(db, B, `insert into endorsements (user_id, kind, target_id, value) values ('${B}', 'paper', '${PAPER}', 1)`), /duplicate key|unique/i);
  await allowed("votes: A votes on their own paper too", vote(A, PAPER, -1));
  const totals = await tryAs(db, "anon", `select * from post_votes(array['${PAPER}']::uuid[])`);
  check("votes: totals are counted in the database (1 up, 1 down)", totals.ok && totals.rows[0]?.up === 1 && totals.rows[0]?.down === 1, JSON.stringify(totals.rows ?? totals.error));
  await touches("votes: A sees only their own vote row", tryAs(db, A, `select * from endorsements`), 1);
  await refused("votes: signed out can't read vote rows", tryAs(db, "anon", `select * from endorsements`));
  await refused("votes: B can't vote as A", tryAs(db, B, `insert into endorsements (user_id, kind, target_id, value) values ('${A}', 'paper', '${PAPER_B}', 1)`));
  await refused("votes: a vote is +1 or -1", vote(B, PAPER_B, 5), /check|violates/i);
  await touches("votes: A's notifications see B's upvote (not who)", tryAs(db, A, `select * from my_upvotes()`), 1);
  await touches("votes: B's notifications see none", tryAs(db, B, `select * from my_upvotes()`), 0);
  await refused("votes: signed out can't call my_upvotes", tryAs(db, "anon", `select * from my_upvotes()`));

  // Follows and read later
  await allowed("follows: B follows A", tryAs(db, B, `insert into follows (followee_id) values ('${A}')`));
  await refused("follows: twice is refused", tryAs(db, B, `insert into follows (followee_id) values ('${A}')`), /duplicate key|unique/i);
  await refused("follows: not yourself", tryAs(db, B, `insert into follows (followee_id) values ('${B}')`), /check/i);
  await refused("follows: B can't follow on A's behalf", tryAs(db, B, `insert into follows (follower_id, followee_id) values ('${A}', '${B}')`));
  await touches("follows: A can't undo B's follow", tryAs(db, A, `delete from follows`), 0);
  await allowed("read later: B keeps A's paper", tryAs(db, B, `insert into saves (kind, target_id) values ('paper', '${PAPER}')`));
  await refused("read later: twice is refused", tryAs(db, B, `insert into saves (kind, target_id) values ('paper', '${PAPER}')`), /duplicate key|unique/i);
  await touches("read later: A can't see B's list", tryAs(db, A, `select * from saves`), 0);

  // Reports
  await allowed("reports: B reports A's paper", tryAs(db, B, `insert into reports (kind, target_id, reason) values ('publication', '${PAPER}', 'spam')`));
  await refused("reports: twice is refused (the site treats it as done)", tryAs(db, B, `insert into reports (kind, target_id, reason) values ('publication', '${PAPER}', 'spam')`), /duplicate key|unique/i);
  await refused("reports: nobody reads them through the API", tryAs(db, B, `select * from reports`));

  // Storage
  const file = (bucket, path) => `insert into storage.objects (bucket_id, name) values ('${bucket}', '${path}')`;
  await allowed("storage: A uploads into their own folder", tryAs(db, A, file("figures", `${A}/doc/fig.png`)));
  await refused("storage: A can't upload into B's folder", tryAs(db, A, file("covers", `${B}/x.jpg`)));
  await touches("storage: B can't list A's private figures", tryAs(db, B, `select * from storage.objects where bucket_id = 'figures'`), 0);
  await touches("storage: B can't remove A's files", tryAs(db, B, `delete from storage.objects`), 0);
  const buckets = await db.query(`select id, public from storage.buckets order by id`);
  check("storage: four buckets, figures and papers private", JSON.stringify(buckets.rows) === JSON.stringify([
    { id: "avatars", public: true }, { id: "covers", public: true }, { id: "figures", public: false }, { id: "publications", public: false },
  ]), JSON.stringify(buckets.rows));

  // Rate limits
  let limited = null;
  for (let i = 1; i <= 21 && !limited; i++) {
    const r = await tryAs(db, B, `insert into comments (kind, target_id, body) values ('paper', '${PAPER}', 'comment ${i}')`);
    if (!r.ok) limited = { at: i, error: r.error };
  }
  // (B's count includes the comment A removed above: deleting one doesn't hand the allowance back.)
  const counted = await db.query(`select count(*)::int as n from rate_events where user_id = '${B}' and action = 'comment'`);
  check("rate limits: B's 21st comment in ten minutes is refused, in plain words", counted.rows[0].n === 20 && /Slow down/.test(limited?.error ?? ""), JSON.stringify({ limited, kept: counted.rows[0].n }));
  let republished = true;
  for (let i = 0; i < 25; i++) {
    const r = await tryAs(db, A, `insert into publications (id, author_name, slug, title, field, pdf_path) values ('${PAPER}', 'A', 'p-00f1', 'v${i}', 'mathematics', auth.uid()::text || '/x.pdf')
      on conflict (id) do update set title = excluded.title`);
    if (!r.ok) republished = r.error;
  }
  check("rate limits: republishing one paper 25 times isn't counted as 25 new papers", republished === true, String(republished));
  await refused("rate limits: nobody can call the limiter directly", tryAs(db, B, `select rate_limit('comment', 1, '1 minute', 'x')`));
  await refused("rate limits: nobody can read the counters", tryAs(db, B, `select * from rate_events`));
  const site = await db.query(`select count(*)::int as n from comments`);
  await db.exec(`set role service_role`);
  for (let i = 0; i < 25; i++) await db.query(`insert into comments (kind, target_id, author_id, body) values ('paper', '${PAPER}', '${B}', 'from the site')`);
  await db.exec(`reset role`);
  const after = await db.query(`select count(*)::int as n from comments`);
  check("rate limits: the site itself (service role) isn't limited", after.rows[0].n - site.rows[0].n === 25);
  await db.close();
}

// 2. The live database's likely shape (made by hand, before these migrations), and what they do to it. -------
{
  const before = `
    create table publications (
      id uuid primary key default gen_random_uuid(), author_id uuid not null default auth.uid(), author_name text not null,
      document_id uuid, slug text not null unique, title text not null, abstract text default '', field text not null,
      source text, design jsonb, sections text[], excerpt text, featured_graph jsonb, pdf_path text not null, cover_path text,
      published_at timestamptz default now(), updated_at timestamptz default now());
    alter table publications enable row level security;
    create policy "Enable update for everyone" on publications for update using (true);
    create policy "Enable read access for all users" on publications for select using (true);
    create table ideas (id uuid primary key default gen_random_uuid(), author_id uuid not null default auth.uid(), author_name text not null,
      field text not null, body text not null, builds_on uuid, created_at timestamptz default now());
    create table documents (id uuid primary key, owner_id uuid not null default auth.uid(), source text, metadata jsonb, design jsonb,
      graphs jsonb, created_at timestamptz, updated_at timestamptz);
    create table endorsements (user_id uuid not null, kind text not null, target_id uuid not null, value smallint, created_at timestamptz default now());
    insert into endorsements (user_id, kind, target_id, value) values
      ('${B}', 'paper', '${PAPER}', 1), ('${B}', 'paper', '${PAPER}', 1), ('${B}', 'paper', '${PAPER}', null), ('${A}', 'paper', '${PAPER}', -1);
    create table reports (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid(), kind text not null,
      target_id uuid not null, reason text, created_at timestamptz default now());
    create table follows (follower_id uuid not null default auth.uid(), followee_id uuid not null, created_at timestamptz default now());
    insert into follows (follower_id, followee_id) values ('${B}', '${A}'), ('${B}', '${A}'), ('${A}', '${A}');
    insert into documents (id, owner_id, source) values (gen_random_uuid(), '${A}', 'secret draft');
  `;
  const db = await build({ before });
  check("live shape: the migrations apply over hand-made tables", true);
  await refused("live shape: a too-broad old policy is gone (B can't edit A's paper)", (async () => {
    await as(db, A, paper(PAPER));
    const r = await tryAs(db, B, `update publications set title = 'defaced' where id = '${PAPER}'`);
    return r.ok && r.n === 0 ? { ok: false, error: "permission denied (0 rows)" } : r;
  })());
  await touches("live shape: drafts that were readable by everyone are now private", tryAs(db, B, `select * from documents`), 0);
  const votes = await db.query(`select user_id, value from endorsements order by user_id`);
  check("live shape: doubled votes are folded into one per person, values made +1/-1", votes.rows.length === 2 && votes.rows.every((r) => r.value === 1 || r.value === -1), JSON.stringify(votes.rows));
  const follows = await db.query(`select * from follows`);
  check("live shape: doubled follows and self-follows are removed", follows.rows.length === 1, JSON.stringify(follows.rows));
  await allowed("live shape: reports' own column (user_id here) is found and used", tryAs(db, B, `insert into reports (kind, target_id, reason) values ('idea', '${PAPER}', 'x')`));
  await refused("live shape: B can't file a report as A", tryAs(db, B, `insert into reports (user_id, kind, target_id) values ('${A}', 'idea', '${PAPER_B}')`));
  await db.close();
}

// 3. Deleting an account: everything of A's goes (papers included), B's own things stay. -----------------------
{
  const db = await build();
  const IDEA_A = "00000000-0000-4000-8000-0000000000e1";
  const IDEA_B = "00000000-0000-4000-8000-0000000000e2";
  await as(db, A, paper(PAPER));
  await as(db, B, paper(PAPER_B));
  await as(db, A, `insert into ideas (id, author_name, field, body) values ('${IDEA_A}', 'A', 'physics', 'mine')`);
  await as(db, B, `insert into ideas (id, author_name, field, body, builds_on) values ('${IDEA_B}', 'B', 'physics', 'building on A', '${PAPER}')`);
  await as(db, A, `insert into documents (id, source) values (gen_random_uuid(), 'secret')`);
  await as(db, B, `insert into documents (id, source) values (gen_random_uuid(), 'B draft')`);
  await as(db, A, `insert into profiles (id, display_name) values ('${A}', 'A')`);
  await as(db, B, `insert into comments (kind, target_id, body) values ('paper', '${PAPER}', 'B on A''s paper')`);
  await as(db, B, `insert into comments (kind, target_id, body) values ('paper', '${PAPER_B}', 'B on B''s paper')`);
  await as(db, A, `insert into comments (kind, target_id, body) values ('paper', '${PAPER_B}', 'A on B''s paper')`);
  await as(db, B, `insert into endorsements (user_id, kind, target_id, value) values ('${B}', 'paper', '${PAPER}', 1)`);
  await as(db, A, `insert into endorsements (user_id, kind, target_id, value) values ('${A}', 'paper', '${PAPER_B}', 1)`);
  await as(db, B, `insert into saves (kind, target_id) values ('paper', '${PAPER}')`);
  await as(db, A, `insert into follows (followee_id) values ('${B}')`);
  await as(db, B, `insert into follows (followee_id) values ('${A}')`);
  await as(db, A, `insert into reports (kind, target_id) values ('idea', '${IDEA_B}')`);
  await as(db, B, `insert into margin_notes (publication_id, author_name, page, y, body) values ('${PAPER}', 'B', 1, 0.5, 'note on A')`);

  await refused("delete account: a signed-in person can't call it directly", tryAs(db, B, `select delete_account('${A}')`));
  await allowed("delete account: the site (service role) deletes A", tryAs(db, "service", `select delete_account('${A}')`));
  const count = async (sql) => (await db.query(sql)).rows[0].n;
  check("delete account: A's papers, ideas, drafts and profile are gone",
    (await count(`select count(*)::int n from publications where author_id = '${A}'`)) === 0 &&
    (await count(`select count(*)::int n from ideas where author_id = '${A}'`)) === 0 &&
    (await count(`select count(*)::int n from documents where owner_id = '${A}'`)) === 0 &&
    (await count(`select count(*)::int n from profiles where id = '${A}'`)) === 0);
  check("delete account: A's comments, votes, follows and reports are gone",
    (await count(`select count(*)::int n from comments where author_id = '${A}'`)) === 0 &&
    (await count(`select count(*)::int n from endorsements where user_id = '${A}'`)) === 0 &&
    (await count(`select count(*)::int n from follows where follower_id = '${A}' or followee_id = '${A}'`)) === 0 &&
    (await count(`select count(*)::int n from reports`)) === 0);
  check("delete account: what B left on A's paper goes with it (comment, vote, bookmark, margin note)",
    (await count(`select count(*)::int n from comments where target_id = '${PAPER}'`)) === 0 &&
    (await count(`select count(*)::int n from endorsements where target_id = '${PAPER}'`)) === 0 &&
    (await count(`select count(*)::int n from saves`)) === 0 &&
    (await count(`select count(*)::int n from margin_notes`)) === 0);
  check("delete account: B's own paper, comment, draft and idea stay (the idea no longer builds on A's paper)",
    (await count(`select count(*)::int n from publications where author_id = '${B}'`)) === 1 &&
    (await count(`select count(*)::int n from comments where author_id = '${B}'`)) === 1 &&
    (await count(`select count(*)::int n from documents where owner_id = '${B}'`)) === 1 &&
    (await count(`select count(*)::int n from ideas where id = '${IDEA_B}' and builds_on is null`)) === 1);
  await db.close();
}

// 4. Settings, mutes, blocks, soft deletion, and the dashboard's numbers (…_settings.sql, …_paper_stats.sql). ---
{
  const db = await build();
  await as(db, A, paper(PAPER));
  await as(db, B, paper(PAPER_B));
  const IDEA = "00000000-0000-4000-8000-0000000000e9";
  await as(db, A, `insert into ideas (id, author_name, field, body) values ('${IDEA}', 'A', 'physics', 'mine')`);

  // Settings: your own only, with defaults; others see just the public few
  await allowed("settings: A saves theirs", tryAs(db, A, `insert into user_settings (who_can_comment, show_upvotes) values ('following', true)`));
  await touches("settings: B can't read A's", tryAs(db, B, `select * from user_settings`), 0);
  await touches("settings: B can't change A's", tryAs(db, B, `update user_settings set discoverable = false where user_id = '${A}'`), 0);
  await refused("settings: A can't move the digest's mark", tryAs(db, A, `update user_settings set emailed_until = now()`));
  await refused("settings: signed out reads nothing", tryAs(db, "anon", `select * from user_settings`));
  await allowed("settings: saving again is an upsert, without naming yourself", tryAs(db, A, `insert into user_settings (editor_wrap) values (false) on conflict (user_id) do update set editor_wrap = excluded.editor_wrap`));
  await refused("settings: nobody can hand their row to someone else", tryAs(db, A, `update user_settings set user_id = '${B}'`));
  const pub = await tryAs(db, "anon", `select * from public_prefs(array['${A}', '${B}']::uuid[]) order by user_id`);
  check("settings: anyone gets only the public ones, defaults for someone with none",
    pub.ok && pub.rows.length === 2 && pub.rows[0].who_can_comment === "following" && pub.rows[0].show_upvotes === true && pub.rows[1].who_can_comment === "everyone" && pub.rows[1].show_upvotes === false && !("default_author" in pub.rows[0]),
    JSON.stringify(pub.rows ?? pub.error));

  // Who can comment: A allows only people A follows
  await refused("comments: B can't comment on A's paper (A allows only people A follows)", tryAs(db, B, `insert into comments (kind, target_id, body) values ('paper', '${PAPER}', 'hi')`));
  await allowed("comments: A comments on their own paper", tryAs(db, A, `insert into comments (kind, target_id, body) values ('paper', '${PAPER}', 'note')`));
  await as(db, A, `insert into follows (followee_id) values ('${B}')`);
  await allowed("comments: once A follows B, B can", tryAs(db, B, `insert into comments (kind, target_id, body) values ('paper', '${PAPER}', 'hi')`));
  await as(db, A, `update user_settings set who_can_comment = 'nobody'`);
  await refused("comments: A turns comments off: B can't", tryAs(db, B, `insert into comments (kind, target_id, body) values ('idea', '${IDEA}', 'hi')`));
  await as(db, A, `update user_settings set who_can_comment = 'everyone'`);
  await allowed("comments: open again", tryAs(db, B, `insert into comments (kind, target_id, body) values ('idea', '${IDEA}', 'hi')`));

  // Blocks: private, and enforced on comments, replies, votes, follows and building on
  const mine = await as(db, A, `insert into comments (kind, target_id, body) values ('paper', '${PAPER_B}', 'A on B') returning id`);
  await allowed("blocks: A blocks B", tryAs(db, A, `insert into blocks (blocked_id) values ('${B}')`));
  await touches("blocks: B can't see who blocked them", tryAs(db, B, `select * from blocks`), 0);
  await refused("blocks: B can't block as A", tryAs(db, B, `insert into blocks (blocker_id, blocked_id) values ('${A}', '${B}')`));
  await refused("blocks: B can't comment on A's paper", tryAs(db, B, `insert into comments (kind, target_id, body) values ('paper', '${PAPER}', 'x')`));
  await refused("blocks: B can't reply under A's comment, even on B's own paper", tryAs(db, B, `insert into comments (kind, target_id, reply_to, body) values ('paper', '${PAPER_B}', '${mine.rows[0].id}', 'x')`));
  await refused("blocks: B can't vote on A's paper", tryAs(db, B, `insert into endorsements (user_id, kind, target_id, value) values ('${B}', 'paper', '${PAPER}', -1)`));
  await refused("blocks: B can't follow A", tryAs(db, B, `insert into follows (followee_id) values ('${A}')`));
  await refused("blocks: B can't build on A's paper", tryAs(db, B, `insert into ideas (author_name, field, body, builds_on) values ('B', 'physics', 'x', '${PAPER}')`));
  await allowed("blocks: B can still post on their own", tryAs(db, B, `insert into ideas (author_name, field, body) values ('B', 'physics', 'fine')`));
  await allowed("blocks: A can still vote on B's paper", tryAs(db, A, `insert into endorsements (user_id, kind, target_id, value) values ('${A}', 'paper', '${PAPER_B}', 1)`));
  await touches("blocks: A unblocks B", tryAs(db, A, `delete from blocks where blocked_id = '${B}'`), 1);
  await allowed("blocks: then B can follow A", tryAs(db, B, `insert into follows (followee_id, source_paper) values ('${A}', '${PAPER}')`));

  // Building on: the author can say no
  await as(db, A, `update user_settings set allow_build_on = false`);
  await refused("build on: A turned it off: B can't", tryAs(db, B, `insert into ideas (author_name, field, body, builds_on) values ('B', 'physics', 'x', '${PAPER}')`));
  await allowed("build on: A can on their own", tryAs(db, A, `insert into ideas (author_name, field, body, builds_on) values ('A', 'physics', 'x', '${PAPER}')`));

  // Mutes: private
  await allowed("mutes: A mutes a word", tryAs(db, A, `insert into mutes (word) values ('Blockchain')`));
  await refused("mutes: the same word twice is one", tryAs(db, A, `insert into mutes (word) values ('blockchain')`), /duplicate|unique/i);
  await refused("mutes: a word and an account at once is refused", tryAs(db, A, `insert into mutes (word, account_id) values ('x', '${B}')`), /check/i);
  await touches("mutes: B sees none of A's", tryAs(db, B, `select * from mutes`), 0);

  // Upvotes on a profile: only if chosen
  await as(db, B, `insert into endorsements (user_id, kind, target_id, value) values ('${B}', 'paper', '${PAPER}', 1)`);
  await touches("upvotes on a profile: B didn't choose to show them", tryAs(db, "anon", `select * from shown_upvotes('${B}')`), 0);
  await touches("upvotes on a profile: A did (A's vote on B's paper shows)", tryAs(db, "anon", `select * from shown_upvotes('${A}')`), 1);

  // Follows: where one came from is never readable, and can only name the followee's paper
  await refused("follows: nobody reads where a follow came from", tryAs(db, A, `select source_paper from follows`));
  await touches("follows: the rest stays public", tryAs(db, "anon", `select follower_id, followee_id from follows`), 2);
  await refused("follows: a follow can't claim a paper by someone else", tryAs(db, A, `delete from follows where follower_id = '${A}'; `).then(() => tryAs(db, A, `insert into follows (followee_id, source_paper) values ('${B}', '${PAPER}')`)), /row-level security/i);

  // The dashboard: events only by the site, numbers only for your own papers
  await refused("events: B can't write one", tryAs(db, B, `insert into paper_events (paper_id, kind) values ('${PAPER}', 'opened')`));
  await refused("events: signed out can't either", tryAs(db, "anon", `insert into paper_events (paper_id, kind) values ('${PAPER}', 'opened')`));
  const key = (n) => n.toString(16).padStart(64, "0");
  await allowed("events: the site writes them", tryAs(db, "service", `insert into paper_events (paper_id, kind, source, session_key) values
    ('${PAPER}', 'shown', null, '${key(1)}'), ('${PAPER}', 'shown', null, '${key(2)}'), ('${PAPER}', 'opened', 'discover', '${key(1)}'),
    ('${PAPER}', 'read', null, '${key(1)}'), ('${PAPER}', 'download', null, null), ('${PAPER}', 'download', null, null)`));
  await refused("events: one open per tab per paper", tryAs(db, "service", `insert into paper_events (paper_id, kind, session_key) values ('${PAPER}', 'opened', '${key(1)}')`), /duplicate|unique/i);
  await refused("events: nobody reads them directly", tryAs(db, A, `select * from paper_events`));
  const st = await tryAs(db, A, `select * from paper_stats()`);
  const r = st.rows?.[0] ?? {};
  check("stats: A gets their paper's funnel and counts",
    st.ok && st.rows.length === 1 && r.shown === 2 && r.opened === 1 && r.read === 1 && r.downloads === 2 && r.followed === 1 && r.up === 1 && r.comments === 2 && r.builds === 1,
    JSON.stringify(st.rows ?? st.error));
  await touches("stats: B gets only B's paper, none of A's", tryAs(db, B, `select * from paper_stats() where paper_id = '${PAPER}'`), 0);
  await touches("stats: B can't see where A's readers came from", tryAs(db, B, `select * from paper_sources('${PAPER}')`), 0);
  await touches("stats: A can", tryAs(db, A, `select * from paper_sources('${PAPER}')`), 1);
  await refused("stats: signed out can't ask", tryAs(db, "anon", `select * from paper_stats()`));

  // Soft deletion: hidden at once from everyone, nothing deleted
  await allowed("delete (soft): the site marks A", tryAs(db, "service", `insert into account_deletions (user_id) values ('${A}')`));
  await refused("delete (soft): nobody else can mark someone", tryAs(db, B, `insert into account_deletions (user_id) values ('${B}')`));
  await touches("delete (soft): A's paper is hidden from everyone", tryAs(db, "anon", `select id from publications where author_id = '${A}'`), 0);
  await touches("delete (soft): A's ideas are hidden", tryAs(db, B, `select id from ideas where author_id = '${A}'`), 0);
  await touches("delete (soft): A's comments are hidden", tryAs(db, B, `select id from comments where author_id = '${A}'`), 0);
  await touches("delete (soft): B's paper still shows", tryAs(db, "anon", `select id from publications where author_id = '${B}'`), 1);
  check("delete (soft): A's rows are all still there", (await db.query(`select count(*)::int n from publications where author_id = '${A}'`)).rows[0].n === 1);
  const hidden = await tryAs(db, "anon", `select * from hidden_authors()`);
  check("delete (soft): discover leaves A out", hidden.ok && hidden.rows.length === 1, JSON.stringify(hidden.rows ?? hidden.error));

  // Unpublishing without deleting
  await touches("unpublish: B takes their paper down", tryAs(db, B, `update publications set unpublished_at = now() where id = '${PAPER_B}'`), 1);
  await touches("unpublish: hidden from everyone else", tryAs(db, "anon", `select id from publications where id = '${PAPER_B}'`), 0);
  await touches("unpublish: B still sees it", tryAs(db, B, `select id from publications where id = '${PAPER_B}'`), 1);
  await touches("unpublish: B publishes it again", tryAs(db, B, `update publications set unpublished_at = null where id = '${PAPER_B}'`), 1);
  await touches("unpublish: back for everyone", tryAs(db, "anon", `select id from publications where id = '${PAPER_B}'`), 1);  await db.close();
}

// ---------- names are signed by the database (20261226000000_signed_names.sql) ----------
{
  const db = await build();
  const P = "33333333-3333-4333-8333-333333333333";
  const file = readFileSync(join(dir, "20261226000000_signed_names.sql"), "utf8");
  const name = async (table, col = "author_name") => (await db.query(`select ${col} n from ${table} order by created_at desc limit 1`)).rows[0]?.n;
  await db.exec(`insert into publications (id, author_id, author_name, document_id, slug, title, field, source, pdf_path) values ('${P}', '${A}', 'A', gen_random_uuid(), 'a-paper', 'T', 'Other', 's', 'p')`);
  await allowed("names: an idea can be posted", tryAs(db, B, `insert into ideas (author_name, field, body) values ('Terence Tao', 'Other', 'mine')`));
  check("names: not under somebody else's name; nor the email's", (await name("ideas")) === "Anonymous", await name("ideas"));
  await db.exec(`insert into profiles (id, display_name) values ('${B}', 'Bea') on conflict (id) do update set display_name = 'Bea'`);
  await allowed("names: a margin note", tryAs(db, B, `insert into margin_notes (publication_id, author_name, page, y, body) values ('${P}', 'b', 1, 0.5, 'hm')`));
  check("names: a note carries the profile's name", (await name("margin_notes")) === "Bea", await name("margin_notes"));
  await allowed("names: a report", tryAs(db, B, `insert into referee_reports (publication_id, referee_name, verdict, summary) values ('${P}', 'b', 'minor', '${"It claims a thing and shows it. ".repeat(4)}')`));
  check("names: a report carries the profile's name", (await name("referee_reports", "referee_name")) === "Bea", await name("referee_reports", "referee_name"));
  await tryAs(db, B, `update referee_reports set referee_name = 'Emmy Noether'`);
  check("names: a report's name can't be changed after", (await name("referee_reports", "referee_name")) === "Bea");
  await refused("names: nobody can ask the database for somebody's name", tryAs(db, B, `select public_name('${A}')`));
  // rows signed before it was run: only the ones carrying the front of the email are signed again
  await db.exec(`drop trigger signed_by_author on ideas; drop trigger signed_by_referee on referee_reports; alter table referee_reports disable trigger referee_reports_guard;
    update ideas set author_name = 'b'; update referee_reports set referee_name = 'b'; alter table referee_reports enable trigger referee_reports_guard;
    insert into ideas (author_id, author_name, field, body, created_at) values ('${A}', 'Ada L.', 'Other', 'signed by hand', now() + interval '1 hour');`);
  await db.exec(file);
  check("names: old ideas lose the email's front half", (await db.query(`select author_name n from ideas where author_id = '${B}'`)).rows[0].n === "Bea");
  check("names: old reports too", (await name("referee_reports", "referee_name")) === "Bea", await name("referee_reports", "referee_name"));
  check("names: a name that wasn't the email's stays", (await name("ideas")) === "Ada L.", await name("ideas"));
  await db.close();
}

// ---------- a block covers reports and margin notes (20261226000100_blocks_everywhere.sql) ----------
{
  const db = await build({ twice: true });
  const P = "33333333-3333-4333-8333-333333333333";
  const words = "It claims a thing and shows it. ".repeat(4);
  await db.exec(`insert into publications (id, author_id, author_name, document_id, slug, title, field, source, pdf_path) values ('${P}', '${A}', 'A', gen_random_uuid(), 'a-paper', 'T', 'Other', 's', 'p')`);
  const note = (who) => tryAs(db, who, `insert into margin_notes (publication_id, author_name, page, y, body) values ('${P}', 'x', 1, 0.5, 'hm')`);
  await allowed("blocks: B can write in A's margins", note(B));
  await allowed("blocks: B can referee A's paper", tryAs(db, B, `insert into referee_reports (publication_id, referee_name, verdict, summary) values ('${P}', 'x', 'minor', '${words}')`));
  await allowed("blocks: A blocks B", tryAs(db, A, `insert into blocks (blocked_id) values ('${B}')`));
  await refused("blocks: then B can't write in A's margins", note(B));
  await refused("blocks: nor change the report into something worse", tryAs(db, B, `update referee_reports set verdict = 'reject'`));
  await touches("blocks: A can still answer it", tryAs(db, A, `update referee_reports set reply = 'thank you'`), 1);
  await allowed("blocks: A can write in their own margins", note(A));
  await touches("blocks: B can withdraw it", tryAs(db, B, `delete from referee_reports`), 1);
  await refused("blocks: but not file another", tryAs(db, B, `insert into referee_reports (publication_id, referee_name, verdict, summary) values ('${P}', 'x', 'reject', '${words}')`));
  await db.close();
}

// ---------- editing, ideas on ideas, reporting notes, whose draft (20261226000200_editing_and_threads.sql) ----------
{
  const db = await build({ twice: true });
  const P = "33333333-3333-4333-8333-333333333333";
  const DRAFT = "44444444-4444-4444-8444-444444444444";
  const words = "It claims a thing and shows it. ".repeat(4);
  const one = async (sql) => (await db.query(sql)).rows[0];
  await db.exec(`insert into publications (id, author_id, author_name, document_id, slug, title, field, source, pdf_path) values ('${P}', '${A}', 'A', gen_random_uuid(), 'a-paper', 'T', 'Other', 's', 'p')`);

  // editing
  const c = (await allowed("edit: B comments", tryAs(db, B, `insert into comments (kind, target_id, body) values ('paper', '${P}', 'first') returning id`))).rows[0].id;
  await touches("edit: B changes the words", tryAs(db, B, `update comments set body = 'second', target_id = gen_random_uuid(), created_at = now() - interval '1 year' where id = '${c}'`), 1);
  const now = await one(`select body, target_id, edited_at, created_at > now() - interval '1 hour' as fresh from comments where id = '${c}'`);
  check("edit: only the words changed, and it says so", now.body === "second" && now.target_id === P && now.fresh && now.edited_at !== null, JSON.stringify(now));
  await touches("edit: A can't put words in B's mouth", tryAs(db, A, `update comments set body = 'I was wrong' where id = '${c}'`), 0);
  await refused("edit: signed out can't", tryAs(db, "anon", `update comments set body = 'x'`));
  await refused("edit: a comment can't be emptied", tryAs(db, B, `update comments set body = '' where id = '${c}'`));
  const idea = (await allowed("edit: A posts an idea", tryAs(db, A, `insert into ideas (author_name, field, body) values ('A', 'Other', 'what if') returning id`))).rows[0].id;
  await touches("edit: A changes it", tryAs(db, A, `update ideas set body = 'what if not', field = 'Physics' where id = '${idea}'`), 1);
  const i1 = await one(`select body, field, edited_at from ideas where id = '${idea}'`);
  check("edit: the idea's words, nothing else", i1.body === "what if not" && i1.field === "Other" && i1.edited_at !== null, JSON.stringify(i1));
  await touches("edit: B can't change A's idea", tryAs(db, B, `update ideas set body = 'mine'`), 0);

  // reports: until they're answered
  await allowed("edit: B files a report", tryAs(db, B, `insert into referee_reports (publication_id, referee_name, verdict, summary) values ('${P}', 'x', 'minor', '${words}')`));
  await touches("edit: B changes the verdict", tryAs(db, B, `update referee_reports set verdict = 'accept'`), 1);
  await touches("edit: A answers", tryAs(db, A, `update referee_reports set reply = 'thank you'`), 1);
  await refused("edit: an answered report stays", tryAs(db, B, `update referee_reports set verdict = 'reject'`), /answered/);
  await touches("edit: A can still change the answer", tryAs(db, A, `update referee_reports set reply = 'thank you, really'`), 1);

  // ideas on ideas
  const on = (who, id, text = "and then") => tryAs(db, who, `insert into ideas (author_name, field, body) values ('x', 'Other', $1) returning id`, [`${text}\n\\buildson{${id}}`]);
  const child = (await allowed("threads: B builds on A's idea", on(B, idea))).rows?.[0]?.id;
  await touches("threads: B can edit it", tryAs(db, B, `update ideas set body = $1 where id = '${child}'`, [`and so\n\\buildson{${idea}}`]), 1);
  await refused("threads: but not hang it somewhere else", tryAs(db, B, `update ideas set body = $1 where id = '${child}'`, [`and so\n\\buildson{${child}}`]), /builds on/);
  await allowed("threads: A blocks B", tryAs(db, A, `insert into blocks (blocked_id) values ('${B}')`));
  await refused("threads: then B can't build on A's idea", on(B, idea));
  const free = (await allowed("threads: B can still post", tryAs(db, B, `insert into ideas (author_name, field, body) values ('x', 'Other', 'alone') returning id`))).rows?.[0]?.id;
  await refused("threads: nor by adding the line afterwards", tryAs(db, B, `update ideas set body = $1 where id = '${free}'`, [`alone\n\\buildson{${idea}}`]), /builds on/);
  await refused("threads: nor change a comment on A's paper", tryAs(db, B, `update comments set body = 'worse' where id = '${c}'`));
  await allowed("threads: A can build on their own", on(A, idea));
  await allowed("threads: A unblocks B", tryAs(db, A, `delete from blocks`));
  await allowed("threads: A stops anyone building on their work", tryAs(db, A, `insert into user_settings (user_id, allow_build_on) values ('${A}', false) on conflict (user_id) do update set allow_build_on = false`));
  await refused("threads: which covers ideas", on(B, idea));

  // reporting
  for (const kind of ["margin note", "referee report", "comment"]) await allowed(`reports: a ${kind}`, tryAs(db, B, `insert into reports (kind, target_id) values ('${kind}', gen_random_uuid())`));
  await refused("reports: not something else", tryAs(db, B, `insert into reports (kind, target_id) values ('weather', gen_random_uuid())`), /violates|check/i);

  // whose draft
  await allowed("drafts: A has one", tryAs(db, A, `insert into documents (id, source) values ('${DRAFT}', 'mine')`));
  const row = (who, doc, slug) => tryAs(db, who, `insert into publications (id, author_name, document_id, slug, title, field, pdf_path) values (gen_random_uuid(), 'x', '${doc}', '${slug}', 'T', 'Other', auth.uid()::text || '/y.pdf')`);
  await refused("drafts: B can't publish a row that claims it", row(B, DRAFT, "claimed"), /isn't yours/);
  await allowed("drafts: A can publish it", row(A, DRAFT, "real"));
  await allowed("drafts: B can publish their own, saved or not", row(B, "55555555-5555-4555-8555-555555555555", "bs-own"));
  await refused("drafts: nor claim it afterwards", tryAs(db, B, `update publications set document_id = '${DRAFT}' where slug = 'bs-own'`), /isn't yours/);
  await touches("drafts: A can still change their paper", tryAs(db, A, `update publications set title = 'Better' where slug = 'real'`), 1);
  await db.close();
}

// ---------- a thing is dated when it arrives (20261226000300_real_dates.sql) ----------
{
  const db = await build({ twice: true });
  const P = "33333333-3333-4333-8333-333333333333";
  const day = async (table, col = "created_at") => (await db.query(`select abs(extract(epoch from now() - ${col})) < 60 as today, extract(year from ${col}) as year from ${table} limit 1`)).rows[0];
  await allowed("dates: A publishes, dated 2099", tryAs(db, A, `insert into publications (id, author_name, document_id, slug, title, field, pdf_path, published_at) values ('${P}', 'A', gen_random_uuid(), 'a-paper', 'T', 'Other', auth.uid()::text || '/y.pdf', '2099-01-01')`));
  check("dates: the paper is from today", (await day("publications", "published_at")).today === true);
  await touches("dates: A changes the title and the date", tryAs(db, A, `update publications set title = 'Better', published_at = '2001-01-01'`), 1);
  check("dates: only the title changed", (await day("publications", "published_at")).today === true && (await db.query("select title from publications")).rows[0].title === "Better");
  await allowed("dates: an idea dated 2099", tryAs(db, B, `insert into ideas (author_name, field, body, created_at) values ('B', 'Other', 'from the future', '2099-01-01')`));
  await allowed("dates: a comment dated 2001", tryAs(db, B, `insert into comments (kind, target_id, body, created_at) values ('paper', '${P}', 'first', '2001-01-01')`));
  await allowed("dates: a margin note dated 2001", tryAs(db, B, `insert into margin_notes (publication_id, author_name, page, y, body, created_at) values ('${P}', 'B', 1, 0.5, 'hm', '2001-01-01')`));
  await allowed("dates: a report dated 2001", tryAs(db, B, `insert into referee_reports (publication_id, referee_name, verdict, summary, created_at) values ('${P}', 'B', 'minor', '${"It claims a thing and shows it. ".repeat(4)}', '2001-01-01')`));
  for (const table of ["ideas", "comments", "margin_notes", "referee_reports"]) check(`dates: ${table} are from today`, (await day(table)).today === true);
  await db.exec(`update ideas set created_at = '2020-05-05'`);
  check("dates: you can still set one by hand", Number((await day("ideas")).year) === 2020);
  await db.close();
}

// ---------- papers' files are private, and go with the paper (20261228000100_private_pdfs.sql) ----------
{
  // (with a rule somebody once made by hand that lets anyone read everything: it mustn't matter)
  const db = await build({ twice: true, before: `create policy "old: anyone reads" on storage.objects for select using (true)` });
  const pdfs = (who, like = "%") => tryAs(db, who, `select name from storage.objects where bucket_id = 'publications' and name like '${like}'`);
  await as(db, A, paper(PAPER));
  for (const name of [`${PAPER}.pdf`, `${PAPER}.v2.pdf`, `${PAPER}.sync.json`, `${PAPER_B}.pdf`, "notes.pdf"]) await as(db, A, `insert into storage.objects (bucket_id, name) values ('publications', '${A}/${name}')`);
  await touches("files: signed out, a paper's three open and nothing else in its writer's folder", pdfs("anon"), 3);
  await touches("files: the same for B", pdfs(B), 3);
  await touches("files: A sees all of A's own", pdfs(A), 5);
  await as(db, B, paper(PAPER_B));
  await touches("files: B's paper doesn't open a file of the same name in A's folder", pdfs(B, `%${PAPER_B}.pdf`), 0);
  await as(db, A, `update publications set unpublished_at = now()`);
  await touches("files: unpublished, none open signed out", pdfs("anon"), 0);
  await touches("files: nor for B", pdfs(B), 0);
  await touches("files: A still has them", pdfs(A), 5);
  await as(db, A, `update publications set unpublished_at = null`);
  await touches("files: published again, they're back", pdfs("anon"), 3);
  await as(db, "service", `insert into account_deletions (user_id) values ('${A}')`);
  await touches("files: A deletes the account, none open", pdfs("anon"), 0);
  await db.close();
}

// ---------- erasing for good (20261228000000_erase_accounts.sql) ----------
{
  const db = await build({ twice: true });
  const left = async (table, where) => (await db.query(`select count(*)::int n from ${table} where ${where}`)).rows[0].n;
  await as(db, A, paper(PAPER));
  await as(db, B, paper(PAPER_B));
  await db.exec(`insert into paper_events (paper_id, kind) values ('${PAPER}', 'opened'), ('${PAPER_B}', 'opened')`);
  const NOT_DUE = /isn't due/;
  const erase = (who, uid) => tryAs(db, who, `select erase_account('${uid}')`);
  await refused("erase: signed out can't", erase("anon", A));
  await refused("erase: B can't erase A", erase(B, A));
  await refused("erase: nor the site, someone who never asked", erase("service", A), NOT_DUE);
  await db.exec(`insert into account_deletions (user_id, requested_at) values ('${A}', now() - interval '13 days')`);
  await refused("erase: not before the 14 days are up", erase("service", A), NOT_DUE);
  await db.exec(`update account_deletions set requested_at = 'infinity'`);
  await refused("erase: never an account that was stopped, not deleted", erase("service", A), NOT_DUE);
  check("erase: refused, nothing is gone", (await left("publications", `author_id = '${A}'`)) === 1);
  await db.exec(`update account_deletions set requested_at = now() - interval '15 days'`);
  await allowed("erase: once they're up, the site can", erase("service", A));
  await allowed("erase: and again, if the day before didn't finish", erase("service", A));
  check("erase: A's paper and its counts are gone", (await left("publications", `author_id = '${A}'`)) + (await left("paper_events", `paper_id = '${PAPER}'`)) === 0);
  check("erase: B's are untouched", (await left("publications", `author_id = '${B}'`)) === 1 && (await left("paper_events", `paper_id = '${PAPER_B}'`)) === 1);
  await db.close();
}

console.log(`database checks: ${passed} passed, ${failed.length} failed`);
for (const f of failed) console.log(`  ✗ ${f}`);
process.exit(failed.length ? 1 : 0);
