// The test world's database: enough of Supabase to run the whole site against, in memory, on this machine only.
//
//   node qa/world/api.mjs            listens on http://127.0.0.1:54321 (WORLD_PORT)
//
// A real Postgres (PGlite) with this repo's own migrations and row-level security, behind the four parts of Supabase the
// site talks to: PostgREST (/rest/v1), Auth (/auth/v1), Storage (/storage/v1) and Realtime (/realtime/v1). Everything is
// gone when it stops. It never opens a connection to anywhere.
//
//   sign in     any address, with the code 123456 (a new address makes an account, as on the real site)
//   seed        WORLD_SEED=<folder> loads what qa/world/seed.ts made (people, papers and their PDFs, ideas…)
//   EXTRA_SQL=<file>    one more file of SQL, run after the migrations
//   POST /world/reset   back to the seed          GET /world/who   the seeded people
import { PGlite } from "@electric-sql/pglite";
import crypto from "node:crypto";
import http from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.WORLD_PORT ?? 54321);
const SEED = process.env.WORLD_SEED ?? "";
const CODE = "123456";
const SECRET = "the test world keeps no secrets";
export const PUBLIC_KEY = "world-public-key";
export const SERVICE_KEY = "world-service-key";
const sql = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "supabase");

// ---------- the database ----------
let db;
const files = new Map(); // "bucket/path" → { body, type }
let tables = new Set();
let functions = new Map(); // name → whether it answers with rows
const lit = (v) => (v === null || v === undefined ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const id = (name) => `"${String(name).replace(/"/g, '""')}"`;

async function build() {
  db = new PGlite();
  files.clear();
  await db.exec(readFileSync(join(sql, "tests", "supabase-stubs.sql"), "utf8"));
  await db.exec(`alter table auth.users alter column raw_user_meta_data set default '{}', add column created_at timestamptz not null default now();`);
  for (const f of readdirSync(join(sql, "migrations")).filter((x) => x.endsWith(".sql")).sort()) await db.exec(readFileSync(join(sql, "migrations", f), "utf8"));
  if (process.env.EXTRA_SQL) await db.exec(readFileSync(process.env.EXTRA_SQL, "utf8")); // (SQL that isn't in the repo yet)
  tables = new Set((await db.query(`select table_name from information_schema.tables where table_schema = 'public'`)).rows.map((r) => r.table_name));
  functions = new Map((await db.query(`select proname, proretset from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname = 'public'`)).rows.map((r) => [r.proname, r.proretset]));
  const fixtures = SEED && join(SEED, "fixtures.json");
  if (!fixtures || !existsSync(fixtures)) return;
  const { rows, stored } = JSON.parse(readFileSync(fixtures, "utf8"));
  await db.exec("set session_replication_role = replica"); // (the seed goes in as it is: no rate limits, no triggers)
  for (const [table, list] of Object.entries(rows)) {
    const name = table === "users" ? "auth.users" : `public.${id(table)}`;
    for (let i = 0; i < list.length; i += 50) {
      const part = list.slice(i, i + 50);
      const columns = [...new Set(part.flatMap(Object.keys))];
      await db.exec(`insert into ${name} (${columns.map(id)}) select ${columns.map(id)} from json_populate_recordset(null::${name}, ${lit(JSON.stringify(part))}::json)`);
    }
  }
  await db.exec("set session_replication_role = origin");
  await db.exec("select setval('publications_serial_no_seq', greatest((select coalesce(max(serial_no), 1) from publications), 1))");
  for (const f of stored) {
    files.set(`${f.bucket}/${f.path}`, { body: readFileSync(join(SEED, f.file)), type: f.type });
    await db.exec(`insert into storage.objects (bucket_id, name) values (${lit(f.bucket)}, ${lit(f.path)})`);
  }
}

// One statement as whoever asked: their role and claims for the length of a transaction, as Supabase's API does it.
async function as(who, query) {
  return db.transaction(async (tx) => {
    const claims = JSON.stringify(who.claims ?? { role: who.role });
    await tx.exec(`set local role ${who.role}; select set_config('request.jwt.claim.sub', ${lit(who.sub ?? "")}, true), set_config('request.jwt.claim.role', ${lit(who.role)}, true), set_config('request.jwt.claims', ${lit(claims)}, true);`);
    return tx.query(query);
  });
}

// ---------- signing in ----------
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
const sign = (text) => crypto.createHmac("sha256", SECRET).update(text).digest("base64url");
const refresh = new Map(); // refresh token → user id
function whoIs(req) {
  const key = (req.headers.authorization ?? "").replace(/^Bearer /i, "") || req.headers.apikey || "";
  if (key === SERVICE_KEY) return { role: "service_role" };
  const [head, body, seal] = key.split(".");
  if (!seal) return { role: "anon" };
  if (sign(`${head}.${body}`) !== seal) return { role: "anon", bad: true };
  const claims = JSON.parse(Buffer.from(body, "base64url").toString());
  if (claims.exp < Date.now() / 1000) return { role: "anon", bad: true };
  return { role: "authenticated", sub: claims.sub, claims };
}
const userRow = async (where) => (await db.query(`select id, email, raw_user_meta_data as meta, created_at from auth.users where ${where}`)).rows[0];
const userOf = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.created_at, phone: "", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: u.meta ?? {}, identities: [], factors: [], created_at: u.created_at, updated_at: u.created_at });
export function sessionOf(u) {
  const now = Math.floor(Date.now() / 1000);
  const text = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, aud: "authenticated", role: "authenticated", email: u.email, aal: "aal1", amr: [{ method: "otp", timestamp: now }], session_id: crypto.randomUUID(), iat: now, exp: now + 36_000, user_metadata: u.meta ?? {}, app_metadata: { provider: "email" } })}`;
  const refresh_token = crypto.randomBytes(9).toString("base64url");
  refresh.set(refresh_token, u.id);
  return { access_token: `${text}.${sign(text)}`, token_type: "bearer", expires_in: 36_000, expires_at: now + 36_000, refresh_token, user: userOf(u) };
}
async function auth(req, path, url, body, send) {
  const who = whoIs(req);
  const fail = (status, error_code, msg) => send(status, { code: status, error_code, msg });
  if (path === "otp") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email ?? "")) return fail(400, "validation_failed", "Unable to validate email address: invalid format");
    return send(200, {});
  }
  if (path === "verify") {
    if (body.token !== CODE) return fail(403, "otp_expired", "Token has expired or is invalid");
    const email = String(body.email).toLowerCase();
    let u = await userRow(`email = ${lit(email)}`);
    if (!u) {
      await db.exec(`insert into auth.users (id, email) values (${lit(crypto.randomUUID())}, ${lit(email)})`);
      u = await userRow(`email = ${lit(email)}`);
    }
    return send(200, sessionOf(u));
  }
  if (path === "token") {
    const u = refresh.has(body.refresh_token) && (await userRow(`id = ${lit(refresh.get(body.refresh_token))}`));
    return u ? send(200, sessionOf(u)) : fail(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
  }
  if (path === "user") {
    const u = who.sub && (await userRow(`id = ${lit(who.sub)}`));
    if (!u) return fail(403, "bad_jwt", "invalid JWT");
    if (req.method === "PUT" && body.data) {
      await db.exec(`update auth.users set raw_user_meta_data = raw_user_meta_data || ${lit(JSON.stringify(body.data))}::jsonb where id = ${lit(u.id)}`);
      return send(200, userOf(await userRow(`id = ${lit(u.id)}`)));
    }
    return send(200, userOf(u));
  }
  if (path === "logout") return send(204);
  if (path === "authorize") return send(302, undefined, { location: `${url.searchParams.get("redirect_to") ?? "/"}?error=access_denied` });
  if (path === ".well-known/jwks.json") return send(200, { keys: [] });
  const admin = /^admin\/users\/([0-9a-f-]{36})$/.exec(path);
  if (admin && who.role === "service_role") {
    const u = await userRow(`id = ${lit(admin[1])}`);
    if (!u) return fail(404, "user_not_found", "User not found");
    if (req.method === "DELETE") await db.exec(`delete from auth.users where id = ${lit(u.id)}`);
    return send(200, req.method === "DELETE" ? {} : userOf(u));
  }
  return fail(422, "not_in_the_test_world", "The test world doesn't do this part of signing in.");
}

// ---------- PostgREST ----------
// Splits at the commas that aren't inside quotes or brackets.
function split(text) {
  const out = [""];
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "\\" && quoted) out[out.length - 1] += c + text[++i];
    else {
      if (c === '"') quoted = !quoted;
      else if (!quoted && (c === "(" || c === "{")) depth++;
      else if (!quoted && (c === ")" || c === "}")) depth--;
      if (c === "," && !quoted && depth === 0) out.push("");
      else out[out.length - 1] += c;
    }
  }
  return out.filter((x) => x !== "");
}
const unquote = (v) => (/^".*"$/s.test(v) ? v.slice(1, -1).replace(/\\(.)/g, "$1") : v);
const OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike", cs: "@>", cd: "<@", ov: "&&" };
function condition(column, rule) {
  const not = rule.startsWith("not.");
  const [, op, raw] = /^(\w+)\.(.*)$/s.exec(not ? rule.slice(4) : rule) ?? [];
  const col = at(column);
  let said;
  if (op === "is") said = `${col} is ${/^(null|true|false|unknown)$/.test(raw) ? raw : "null"}`;
  else if (op === "in") {
    const list = split(raw.slice(1, -1)).map((v) => lit(unquote(v)));
    said = list.length ? `${col} in (${list})` : "false";
  } else if (op === "like" || op === "ilike") said = `${col} ${op} ${lit(unquote(raw).replace(/\*/g, "%"))}`;
  else if (OPS[op]) said = `${col} ${OPS[op]} ${lit(["cs", "cd", "ov"].includes(op) ? raw : unquote(raw))}`;
  else throw Object.assign(new Error(`unknown filter: ${column}=${rule}`), { code: "PGRST100" });
  return not ? `not (${said})` : said;
}
function group(kind, text) {
  const parts = split(text.replace(/^\(/, "").replace(/\)$/, "")).map((p) => {
    const nested = /^(not\.)?(and|or)(\(.*\))$/s.exec(p);
    if (nested) return `${nested[1] ? "not " : ""}${group(nested[2], nested[3])}`;
    const dot = p.indexOf(".");
    return condition(p.slice(0, dot), p.slice(dot + 1));
  });
  return `(${parts.join(kind === "or" ? " or " : " and ") || "true"})`;
}
const NOT_FILTERS = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);
function wheres(params) {
  const all = [];
  for (const [k, v] of params) {
    if (NOT_FILTERS.has(k)) continue;
    all.push(k === "or" || k === "and" ? group(k, v) : condition(k, v));
  }
  return all.length ? ` where ${all.join(" and ")}` : "";
}
// (a column, or a path into one: design->fields)
const at = (c) => (c.includes("->") ? c.replace(/^(\w+)/, '"$1"').replace(/(->>?)(\w+)/g, "$1'$2'") : id(c));
const columnsOf = (select) =>
  !select || select === "*"
    ? "*"
    : split(select)
        .map((c) => c.trim())
        .map((c) => {
          if (c === "*") return "*";
          if (c.includes("(")) throw Object.assign(new Error(`the test world doesn't embed: ${c}`), { code: "PGRST200" });
          const [, name, from] = /^(?:(\w+):)?(.+)$/.exec(c);
          return name ? `${at(from)} as ${id(name)}` : at(c);
        })
        .join(", ");
function tail(params, headers) {
  const order = params.get("order");
  const range = /^(\d+)-(\d*)$/.exec(headers.range ?? "");
  const limit = params.get("limit") ?? (range?.[2] ? Number(range[2]) - Number(range[1]) + 1 : 1000);
  const by = order ? ` order by ${split(order).map((o) => { const [c, ...how] = o.split("."); return `${id(c)} ${how.includes("desc") ? "desc" : "asc"}${how.includes("nullslast") ? " nulls last" : how.includes("nullsfirst") ? " nulls first" : ""}`; })}` : "";
  return `${by} limit ${Number(limit)} offset ${Number(params.get("offset") ?? range?.[1] ?? 0)}`;
}
const STATUS = { "42501": 403, "23505": 409, "23503": 409, "42P01": 404, PGRST205: 404, PGRST202: 404, "42883": 404 };

async function rest(req, path, url, body, send) {
  const who = whoIs(req);
  if (who.bad) return send(401, { code: "PGRST301", message: "JWT expired", details: null, hint: null });
  const params = url.searchParams;
  const prefer = String(req.headers.prefer ?? "");
  const one = String(req.headers.accept ?? "").includes("vnd.pgrst.object");
  const answer = (rows, total, status = 200) => {
    const from = Number(params.get("offset") ?? 0);
    const head = { "content-range": `${rows.length ? `${from}-${from + rows.length - 1}` : "*"}/${total ?? "*"}` };
    if (!one) return send(status, rows, head);
    return rows.length === 1 ? send(status, rows[0], head) : send(406, { code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: `The result contains ${rows.length} rows`, hint: null });
  };
  const list = async (query) => (await as(who, `select coalesce(json_agg(r), '[]') as rows from (${query}) r`)).rows[0].rows;
  const call = /^rpc\/(\w+)$/.exec(path);
  if (call) {
    if (!functions.has(call[1])) return send(404, { code: "PGRST202", message: `Could not find the function public.${call[1]} in the schema cache`, details: null, hint: null });
    const args = req.method === "GET" ? Object.fromEntries(params) : (body ?? {});
    const given = Object.entries(args).map(([k, v]) => `${id(k)} => ${Array.isArray(v) ? `array[${v.map(lit)}]${v.length ? "" : "::uuid[]"}${v.every((x) => /^[0-9a-f-]{36}$/.test(x)) && v.length ? "::uuid[]" : ""}` : v !== null && typeof v === "object" ? `${lit(JSON.stringify(v))}::jsonb` : lit(v)}`);
    if (functions.get(call[1])) return answer(await list(`select * from public.${id(call[1])}(${given})`));
    const { rows } = await as(who, `select to_json(public.${id(call[1])}(${given})) as said`);
    return send(200, rows[0].said);
  }
  if (!tables.has(path)) return send(404, { code: "PGRST205", message: `Could not find the table 'public.${path}' in the schema cache`, details: null, hint: null });
  const table = `public.${id(path)}`;
  const columns = columnsOf(params.get("select"));
  if (req.method === "GET" || req.method === "HEAD") {
    const total = /count=/.test(prefer) ? Number((await as(who, `select count(*) as n from ${table}${wheres(params)}`)).rows[0].n) : null;
    if (req.method === "HEAD") return send(200, undefined, { "content-range": `*/${total ?? "*"}` });
    return answer(await list(`select ${columns} from ${table}${wheres(params)}${tail(params, req.headers)}`), total);
  }
  const back = /return=representation/.test(prefer);
  // (what a write returns: its rows are only read back when asked for, as PostgREST does, so a table whose rows you may
  // write but not read still takes them)
  const write = async (query) => {
    if (!back) return void (await as(who, query));
    return (await as(who, `with w as (${query} returning *) select coalesce(json_agg(r), '[]') as rows from (select ${columns} from w) r`)).rows[0].rows;
  };
  if (req.method === "POST") {
    const rows = Array.isArray(body) ? body : [body ?? {}];
    const keys = [...new Set(rows.flatMap(Object.keys))];
    const from = keys.length ? `(${keys.map(id)}) select ${keys.map(id)} from json_populate_recordset(null::${table}, ${lit(JSON.stringify(rows))}::json)` : "default values";
    let conflict = "";
    if (/resolution=/.test(prefer)) {
      const on = params.get("on_conflict")?.split(",") ?? (await db.query(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey) where i.indrelid = '${table}'::regclass and i.indisprimary`)).rows.map((r) => r.attname);
      const rest = keys.filter((k) => !on.includes(k));
      conflict = ` on conflict (${on.map(id)}) do ${/merge-duplicates/.test(prefer) && rest.length ? `update set ${rest.map((k) => `${id(k)} = excluded.${id(k)}`)}` : "nothing"}`;
    }
    const made = await write(`insert into ${table} ${from}${conflict}`);
    return back ? answer(made, null, 201) : send(201);
  }
  if (req.method === "PATCH") {
    const keys = Object.keys(body ?? {});
    const made = await write(`update ${table} set ${keys.map((k) => `${id(k)} = (select ${id(k)} from json_populate_record(null::${table}, ${lit(JSON.stringify(body))}::json))`)}${wheres(params)}`);
    return back ? answer(made) : send(204);
  }
  if (req.method === "DELETE") {
    const gone = await write(`delete from ${table}${wheres(params)}`);
    return back ? answer(gone) : send(204);
  }
  return send(405, { message: "no such method" });
}

// ---------- files ----------
async function storage(req, path, body, raw, send) {
  const who = whoIs(req);
  const fail = (status, message) => send(status, { statusCode: String(status), error: message, message });
  const list = /^object\/list\/([^/]+)$/.exec(path);
  if (list) {
    const prefix = body.prefix ? `${body.prefix.replace(/\/$/, "")}/` : "";
    const { rows } = await as(who, `select id, name, created_at from storage.objects where bucket_id = ${lit(list[1])} and starts_with(name, ${lit(prefix)}) order by created_at`);
    const seen = new Map();
    for (const r of rows) {
      const [name, ...more] = r.name.slice(prefix.length).split("/");
      if (!seen.has(name)) seen.set(name, more.length ? { name, id: null, metadata: null } : { name, id: r.id, created_at: r.created_at, updated_at: r.created_at, metadata: { size: files.get(`${list[1]}/${r.name}`)?.body.length ?? 0, mimetype: files.get(`${list[1]}/${r.name}`)?.type } });
    }
    return send(200, [...seen.values()].slice(body.offset ?? 0, (body.offset ?? 0) + (body.limit ?? 100)));
  }
  const [, bucket, name] = /^object\/(?:public\/|authenticated\/)?([^/]+)(?:\/(.+))?$/.exec(path) ?? [];
  if (!bucket) return fail(404, "not found");
  const rules = (await db.query(`select * from storage.buckets where id = ${lit(bucket)}`)).rows[0];
  if (!rules) return fail(404, "Bucket not found");
  if (req.method === "GET" || req.method === "HEAD") {
    const file = files.get(`${bucket}/${name}`);
    const may = path.startsWith("object/public/") ? rules.public : (await as(who, `select 1 from storage.objects where bucket_id = ${lit(bucket)} and name = ${lit(name)}`)).rows.length;
    if (!file || !may) return fail(400, "Object not found");
    const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "") ?? [];
    if (from !== undefined && Number(from) < file.body.length) {
      const end = Math.min(to ? Number(to) : Infinity, file.body.length - 1);
      return send(206, file.body.subarray(Number(from), end + 1), { "content-type": file.type, "content-range": `bytes ${from}-${end}/${file.body.length}` });
    }
    return send(200, file.body, { "content-type": file.type, "cache-control": "max-age=60" });
  }
  if (req.method === "DELETE") {
    const names = name ? [name] : (body.prefixes ?? []);
    const { rows } = names.length ? await as(who, `delete from storage.objects where bucket_id = ${lit(bucket)} and name in (${names.map(lit)}) returning name`) : { rows: [] };
    rows.forEach((r) => files.delete(`${bucket}/${r.name}`));
    return send(200, rows.map((r) => ({ name: r.name, bucket_id: bucket })));
  }
  // an upload: a form with the file in it, or the file itself
  let file = { body: raw, type: req.headers["content-type"] ?? "application/octet-stream" };
  if (file.type.startsWith("multipart/form-data")) {
    const form = await new Response(raw, { headers: { "content-type": file.type } }).formData();
    const blob = [...form.values()].find((v) => typeof v !== "string");
    file = { body: Buffer.from(await blob.arrayBuffer()), type: blob.type || "application/octet-stream" };
  }
  if (rules.file_size_limit && file.body.length > Number(rules.file_size_limit)) return fail(413, "The object exceeded the maximum allowed size");
  if (rules.allowed_mime_types && !rules.allowed_mime_types.includes(file.type.split(";")[0])) return fail(415, `mime type ${file.type} is not supported`);
  const had = (await db.query(`select 1 from storage.objects where bucket_id = ${lit(bucket)} and name = ${lit(name)}`)).rows.length > 0;
  if (had && req.headers["x-upsert"] !== "true" && req.method !== "PUT") return fail(409, "The resource already exists");
  if (had) {
    const { rows } = await as(who, `update storage.objects set created_at = now(), metadata = ${lit(JSON.stringify({ size: file.body.length }))}::jsonb where bucket_id = ${lit(bucket)} and name = ${lit(name)} returning name`);
    if (!rows.length) return fail(403, "new row violates row-level security policy");
  } else await as(who, `insert into storage.objects (bucket_id, name, metadata) values (${lit(bucket)}, ${lit(name)}, ${lit(JSON.stringify({ size: file.body.length }))}::jsonb)`);
  files.set(`${bucket}/${name}`, file);
  return send(200, { Id: crypto.randomUUID(), Key: `${bucket}/${name}` });
}

// ---------- realtime: channels with broadcast and presence, over a hand-written websocket ----------
const channels = new Map(); // topic → Map(socket → { key, meta })
function realtime(req, socket) {
  const accept = crypto.createHash("sha1").update(`${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const arrays = new URL(req.url, "http://x").searchParams.get("vsn") === "2.0.0"; // (2.0.0: messages are arrays)
  const tell = (to, topic, event, payload, ref = null, join = null) => {
    if (to.destroyed) return;
    const text = Buffer.from(JSON.stringify(to.arrays ? [join, ref, topic, event, payload] : { topic, event, payload, ref, join_ref: join }));
    const head = text.length < 126 ? Buffer.from([0x81, text.length]) : text.length < 65536 ? Buffer.from([0x81, 126, text.length >> 8, text.length & 255]) : null;
    if (head) to.write(Buffer.concat([head, text]));
  };
  socket.arrays = arrays;
  const present = (topic) => {
    const state = {};
    for (const p of channels.get(topic)?.values() ?? []) if (p.meta) (state[p.key] ??= { metas: [] }).metas.push(p.meta);
    return state;
  };
  const leave = (topic) => {
    const room = channels.get(topic);
    const p = room?.get(socket);
    if (!p) return;
    room.delete(socket);
    if (p.meta) for (const other of room.keys()) tell(other, topic, "presence_diff", { joins: {}, leaves: { [p.key]: { metas: [p.meta] } } });
  };
  const hear = (text) => {
    const said = JSON.parse(text);
    const [join, ref, topic, event, payload] = Array.isArray(said) ? said : [said.join_ref, said.ref, said.topic, said.event, said.payload];
    const ok = (response = {}) => tell(socket, topic, "phx_reply", { status: "ok", response }, ref, join);
    if (event === "heartbeat") return ok();
    if (event === "phx_join") {
      if (!channels.has(topic)) channels.set(topic, new Map());
      channels.get(topic).set(socket, { key: payload?.config?.presence?.key || crypto.randomUUID(), self: !!payload?.config?.broadcast?.self, meta: null });
      ok({ postgres_changes: [] });
      return tell(socket, topic, "presence_state", present(topic));
    }
    if (event === "phx_leave") return leave(topic), ok();
    const me = channels.get(topic)?.get(socket);
    if (!me) return;
    if (event === "broadcast") {
      for (const [other, p] of channels.get(topic)) if (other !== socket || p.self) tell(other, topic, "broadcast", payload);
      return ok();
    }
    if (event === "presence") {
      const before = me.meta;
      me.meta = payload.event === "untrack" ? null : { ...payload.payload, phx_ref: crypto.randomUUID() };
      const at = (m) => (m ? { [me.key]: { metas: [m] } } : {});
      for (const other of channels.get(topic).keys()) tell(other, topic, "presence_diff", { joins: at(me.meta), leaves: at(before) });
      return ok();
    }
  };
  let left = Buffer.alloc(0);
  socket.on("data", (data) => {
    left = Buffer.concat([left, data]);
    while (left.length >= 6) {
      let size = left[1] & 127;
      let at = 2;
      if (size === 126) {
        size = left.readUInt16BE(2);
        at = 4;
      } else if (size === 127) {
        size = Number(left.readBigUInt64BE(2));
        at = 10;
      }
      if (left.length < at + 4 + size) return;
      const mask = left.subarray(at, at + 4);
      const op = left[0] & 15;
      const text = Buffer.from(left.subarray(at + 4, at + 4 + size).map((b, i) => b ^ mask[i % 4]));
      left = left.subarray(at + 4 + size);
      if (op === 8) return socket.end();
      if (op === 1)
        try {
          hear(text.toString());
        } catch {
          // not something it knows
        }
    }
  });
  socket.on("close", () => [...channels.keys()].forEach(leave));
  socket.on("error", () => socket.destroy());
}

// ---------- the server ----------
let ready = build();
const server = http.createServer(async (req, res) => {
  const open = { "access-control-allow-origin": "*", "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS", "access-control-expose-headers": "*", "access-control-max-age": "600" };
  const send = (status, body, more = {}) => {
    const bytes = body === undefined ? "" : Buffer.isBuffer(body) ? body : JSON.stringify(body);
    res.writeHead(status, { "content-type": "application/json", ...(status === 204 ? {} : { "content-length": Buffer.byteLength(bytes) }), ...open, ...more }).end(req.method === "HEAD" ? undefined : bytes);
  };
  if (req.method === "OPTIONS") return send(204);
  try {
    await ready;
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const parts = [];
    for await (const part of req) parts.push(part);
    const raw = Buffer.concat(parts);
    const body = /json/.test(req.headers["content-type"] ?? "") && raw.length ? JSON.parse(raw.toString()) : null;
    const [, part, path] = /^\/(rest|auth|storage)\/v1\/(.*)$/.exec(url.pathname) ?? [];
    if (part === "rest") return await rest(req, decodeURIComponent(path), url, body, send);
    if (part === "auth") return await auth(req, path, url, body ?? {}, send);
    if (part === "storage") return await storage(req, decodeURIComponent(path), body ?? {}, raw, send);
    if (url.pathname === "/world/reset" && req.method === "POST") {
      await (ready = build());
      return send(200, { ok: true });
    }
    if (url.pathname === "/world/who") return send(200, (await db.query("select u.id, u.email, p.display_name as name from auth.users u left join profiles p on p.id = u.id order by u.created_at")).rows);
    return send(404, { message: "the test world has nothing here" });
  } catch (e) {
    const code = e.code ?? "XX000";
    const status = code === "42501" && whoIs(req).role === "anon" ? 401 : (STATUS[code] ?? 400);
    if (process.env.WORLD_LOG || !e.code) console.error(req.method, req.url.slice(0, 300), code, e.message);
    if (!res.headersSent) send(status, { code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
  }
});
server.on("upgrade", (req, socket) => (req.url.startsWith("/realtime/v1/websocket") ? realtime(req, socket) : socket.destroy()));
await ready;
server.listen(PORT, "127.0.0.1", () => console.log(`the test world is at http://127.0.0.1:${PORT}`));
