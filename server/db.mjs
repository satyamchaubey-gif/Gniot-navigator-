// Storage. With DATABASE_URL set, data lives in Postgres (Supabase). Without it, in a file on this computer.
// Both offer q(sql).get/all/run, which return promises, and use the same SQL.
import { readFileSync } from 'node:fs';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, role TEXT NOT NULL,
    name TEXT NOT NULL, password TEXT NOT NULL, profile TEXT);
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL REFERENCES users(id),
    to_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL, place_id TEXT,
    created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS messages_pair ON messages(from_id, to_id);
  CREATE INDEX IF NOT EXISTS messages_to ON messages(to_id, from_id);
  CREATE TABLE IF NOT EXISTS notices (
    id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL,
    body TEXT NOT NULL, place_id TEXT, years TEXT NOT NULL, course TEXT, grp TEXT, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS acks (
    notice_id INTEGER NOT NULL REFERENCES notices(id), user_id INTEGER NOT NULL REFERENCES users(id),
    PRIMARY KEY (notice_id, user_id));
  CREATE TABLE IF NOT EXISTS calendar (
    id INTEGER PRIMARY KEY, from_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, body TEXT,
    place_id TEXT, starts INTEGER NOT NULL, years TEXT NOT NULL, reminded INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), topic TEXT NOT NULL, question TEXT NOT NULL,
    created INTEGER NOT NULL, answer TEXT, answered_by INTEGER REFERENCES users(id));
  CREATE TABLE IF NOT EXISTS subscriptions (
    address TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id));
  CREATE TABLE IF NOT EXISTS alerts (
    user_id INTEGER PRIMARY KEY REFERENCES users(id), title TEXT NOT NULL, body TEXT NOT NULL, tab TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS codes (
    email TEXT PRIMARY KEY, hash TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

async function openFile(file) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; ${SCHEMA}`);
  const statements = new Map();
  const q = sql => {
    if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
    const s = statements.get(sql);
    return { get: async (...p) => s.get(...p), all: async (...p) => s.all(...p), run: async (...p) => ({ changes: Number(s.run(...p).changes) }) };
  };
  return { q, kind: 'file', close: async () => db.close() };
}

function readUrl(value) {
  if (/\[YOUR-/i.test(value)) throw new Error('DATABASE_URL still has [YOUR-PASSWORD] in it. Put the database password there.');
  let url;
  try { url = new URL(value.trim()); } catch { throw new Error('DATABASE_URL is not a valid address. If the password has symbols, reset it to letters and numbers only.'); }
  if (!/^postgres(ql)?:$/.test(url.protocol)) throw new Error('DATABASE_URL must start with postgresql://');
  if (url.port === '6543') throw new Error('DATABASE_URL uses the Transaction pooler. In Supabase, copy the Session pooler one (port 5432).');
  return url;
}

async function openPostgres(value) {
  const url = readUrl(value);
  const { default: pg } = await import('pg');
  const supabase = /\.supabase\.(com|co)$/.test(url.hostname);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  url.search = ''; // the encryption settings below always win
  const pool = new pg.Pool({
    connectionString: url.href, max: 5, connectionTimeoutMillis: 15000, keepAlive: true,
    ssl: local ? false : supabase ? { ca: readFileSync(new URL('./supabase-ca.crt', import.meta.url), 'utf8') } : true,
    // A schema of its own, not "public": Supabase's web API can serve "public", and this data must stay private.
    onConnect: client => client.query('SET search_path TO gniot'),
    // Numbers here (ids, times, counts) are far below the point where JavaScript loses precision.
    types: { getTypeParser: (oid, format) => (oid === 20 ? Number : pg.types.getTypeParser(oid, format)) }
  });
  pool.on('error', e => console.error('Database connection lost, reconnecting:', e.message));

  const tables = [...SCHEMA.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map(m => m[1]);
  const client = await pool.connect();
  try {
    await client.query(`BEGIN; SELECT pg_advisory_xact_lock(72651); CREATE SCHEMA IF NOT EXISTS gniot;
      ${SCHEMA.replace(/\bid INTEGER PRIMARY KEY,/g, 'id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,').replace(/\bINTEGER\b/g, 'BIGINT')}
      ${tables.map(t => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`).join(' ')} COMMIT;`);
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; } finally { client.release(); }

  const translated = new Map();
  const q = sql => {
    if (!translated.has(sql)) { let n = 0; translated.set(sql, sql.replace(/\?(\d*)/g, (_, i) => `$${i || ++n}`)); }
    const run = params => pool.query(translated.get(sql), params);
    return { get: async (...p) => (await run(p)).rows[0], all: async (...p) => (await run(p)).rows, run: async (...p) => ({ changes: (await run(p)).rowCount }) };
  };
  return { q, kind: supabase ? 'supabase' : 'postgres', close: () => pool.end() };
}

export const openDatabase = file => (process.env.DATABASE_URL ? openPostgres(process.env.DATABASE_URL) : openFile(file));
