// GNIOT Navigator server: accounts, profiles, messages and notices.
// Uses only Node built-ins (Node 22.13+). Also serves the built app from dist/.
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomInt, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync, createReadStream, statSync } from 'node:fs';
import { dirname, join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mailMode, sendCode } from './mail.mjs';
import { createPush, isPushAddress } from './push.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || join(here, 'data');
const DIST = join(here, '..', 'dist');
const PORT = Number(process.env.PORT) || 8787;
mkdirSync(DATA, { recursive: true });

// Only people with an email address at this domain can join.
const EMAIL_DOMAIN = 'gniot.net.in';
// For testing: ALLOW_ANY_EMAIL=1 lets addresses outside the college join. Remove it before launch.
const ANY_EMAIL = process.env.ALLOW_ANY_EMAIL === '1';

// Teachers need this code to register, so students cannot sign up as teachers.
const codeFile = join(DATA, 'teacher-code.txt');
if (!process.env.TEACHER_CODE && !existsSync(codeFile)) {
  writeFileSync(codeFile, `GNIOT-${randomInt(100000, 1000000)}`, { mode: 0o600 });
}
const TEACHER_CODE = (process.env.TEACHER_CODE || readFileSync(codeFile, 'utf8')).trim();

const db = new DatabaseSync(join(DATA, 'gniot.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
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
`);
const statements = new Map();
const q = sql => {
  if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
  return statements.get(sql);
};

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

// ---------- input checks ----------
const text = (value, label, max) => {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) fail(400, `${label} is required.`);
  if (s.length > max) fail(400, `${label} must be ${max} characters or fewer.`);
  return s;
};
const optional = (value, max) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null);
const yearList = value => {
  const years = [...new Set(Array.isArray(value) ? value : [])].filter(y => [1, 2, 3, 4].includes(y)).sort();
  if (!years.length) fail(400, 'Choose at least one year.');
  return years;
};
const GROUPS = ['Physics', 'Chemistry'];

// First-year classes are split into Physics and Chemistry groups; later years are not.
function readProfile(role, body) {
  if (role === 'teacher') {
    const years = yearList(body.years);
    const groups = years.includes(1) ? GROUPS.filter(g => Array.isArray(body.groups) && body.groups.includes(g)) : [];
    if (years.includes(1) && !groups.length) fail(400, 'Choose which first-year group you teach.');
    return { years, groups, placeId: text(body.placeId, 'Building', 80), room: text(body.room, 'Room', 40), subject: text(body.subject, 'Subject', 80) };
  }
  if (![1, 2, 3, 4].includes(body.year)) fail(400, 'Choose your year.');
  if (body.year === 1 && !GROUPS.includes(body.group)) fail(400, 'Choose your first-year group.');
  return { year: body.year, course: text(body.course, 'Course', 60), group: body.year === 1 ? body.group : null };
}

// ---------- accounts ----------
const scryptAsync = promisify(scrypt);
async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await scryptAsync(password, salt, 32)).toString('hex')}`;
}
async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(await scryptAsync(password, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}
const DUMMY_HASH = await hashPassword('no such account');
const sha = s => createHash('sha256').update(s).digest('hex');
const SESSION_MS = 30 * 24 * 3600 * 1000;

const failures = new Map();
// Each device gets 8 tries. The caller address can be faked behind a proxy, so there is
// also a higher limit across all devices, which one person cannot easily use to lock others out.
const tryKeys = (req, what) => [[`${what}|${req.headers['x-forwarded-for'] || req.socket.remoteAddress}`, 8], [what, 60]];
function guard(keys) {
  for (const [key, max] of keys) {
    const f = failures.get(key);
    if (f && f.until < Date.now()) failures.delete(key);
    else if (f && f.count >= max) fail(429, 'Too many wrong tries. Wait 15 minutes and try again.');
  }
}
function countFailure(keys) {
  if (failures.size > 10000) for (const [key, f] of failures) if (f.until < Date.now()) failures.delete(key);
  for (const [key] of keys) failures.set(key, { count: (failures.get(key)?.count || 0) + 1, until: Date.now() + 15 * 60 * 1000 });
}

// ---------- email codes ----------
const MINUTE = 60 * 1000;
function readEmail(value) {
  const email = text(value, 'Email', 80).toLowerCase();
  const [name, domain, ...rest] = email.split('@');
  const known = domain === EMAIL_DOMAIN || (ANY_EMAIL && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain ?? ''));
  if (rest.length || !known || !/^[a-z0-9]+([._+-][a-z0-9]+)*$/.test(name)) fail(400, ANY_EMAIL ? 'Enter a valid email address.' : `Use your college email, ending in @${EMAIL_DOMAIN}.`);
  return email;
}
const readPassword = value => (typeof value === 'string' && value.length >= 8 && value.length <= 200 ? value : fail(400, 'Password must be at least 8 characters.'));
const hashEmailCode = (email, code) => sha(`${email}:${String(code || '').replace(/\s/g, '')}`);

/** A code works once, for 10 minutes, and allows 5 wrong tries. */
function useCode(email, code) {
  const row = q('SELECT * FROM codes WHERE email = ?').get(email);
  if (!row || row.sent < Date.now() - 10 * MINUTE || row.tries >= 5) fail(403, 'This code has expired. Ask for a new one.');
  if (row.hash !== hashEmailCode(email, code)) {
    q('UPDATE codes SET tries = tries + 1 WHERE email = ?').run(email);
    fail(403, 'That code is not right. Check the latest email.');
  }
  q('DELETE FROM codes WHERE email = ?').run(email);
}

const present = (u, viewer) => ({
  id: u.id, role: u.role, name: u.name, profile: JSON.parse(u.profile || 'null'),
  ...(viewer.id === u.id || viewer.role === 'teacher' ? { email: u.email } : {})
});
function startSession(req, res, user) {
  const token = randomBytes(32).toString('base64url');
  q('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  q('INSERT INTO sessions VALUES (?, ?, ?)').run(sha(token), user.id, Date.now() + SESSION_MS);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `gniot=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`);
}
const readToken = req => /(?:^|;\s*)gniot=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
function currentUser(req) {
  const token = readToken(req);
  return token && q('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?').get(sha(token), Date.now());
}

// ---------- live updates ----------
const streams = new Map();
function notify(userIds, event) {
  for (const id of userIds) for (const res of streams.get(id) || []) res.write(`data: ${JSON.stringify(event)}\n\n`);
}
setInterval(() => { for (const set of streams.values()) for (const res of set) res.write(':\n\n'); }, 25000).unref();

const push = createPush(join(DATA, 'push-key.json'), process.env.RENDER_EXTERNAL_URL || 'mailto:app@example.com');
/** Stores what to show, then wakes each person's devices in the background. */
function alertPeople(userIds, title, body, tab) {
  for (const id of userIds) {
    const devices = q('SELECT address FROM subscriptions WHERE user_id = ?').all(id);
    if (!devices.length) continue;
    q('INSERT OR REPLACE INTO alerts VALUES (?, ?, ?, ?)').run(id, title, body.length > 140 ? `${body.slice(0, 139)}…` : body, tab);
    for (const { address } of devices) {
      push.wake(address).then(alive => { if (!alive) q('DELETE FROM subscriptions WHERE address = ?').run(address); }, e => console.error('Push failed:', e.message));
    }
  }
}

// ---------- who can reach whom ----------
// Students can message teachers. Teachers can message anyone.
const canTalk = (a, b) => a.id !== b.id && (a.role === 'teacher' || b.role === 'teacher');
const readyUsers = () => q('SELECT * FROM users WHERE profile IS NOT NULL').all();
function inAudience(notice, user) {
  if (user.role !== 'student' || !user.profile) return false;
  const p = JSON.parse(user.profile);
  return JSON.parse(notice.years).includes(p.year)
    && (!notice.course || notice.course.toLowerCase() === p.course.toLowerCase())
    && (p.year !== 1 || !notice.grp || notice.grp === p.group);
}

const HOUR = 3600 * 1000;
const forYears = (event, user) => user.role === 'teacher' || JSON.parse(event.years).includes(JSON.parse(user.profile).year);
const showTime = ms => new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function remindAboutEvents() {
  for (const e of q('SELECT * FROM calendar WHERE reminded = 0 AND starts > ? AND starts <= ?').all(Date.now(), Date.now() + HOUR)) {
    q('UPDATE calendar SET reminded = 1 WHERE id = ?').run(e.id);
    alertPeople(readyUsers().filter(u => forYears(e, u)).map(u => u.id), `Starting soon: ${e.title}`, showTime(e.starts), 'guide');
  }
}
setInterval(remindAboutEvents, 60 * 1000).unref();

const TOPICS = ['Hostel', 'Fees', 'Exams', 'Library', 'IT and Wi-Fi', 'Transport', 'Other'];

const routes = {
  'GET /api/calendar': ({ user }) => q('SELECT c.*, u.name FROM calendar c JOIN users u ON u.id = c.from_id WHERE starts > ? ORDER BY starts LIMIT 200').all(Date.now() - 6 * HOUR)
    .filter(e => forYears(e, user))
    .map(e => ({ id: e.id, title: e.title, body: e.body, placeId: e.place_id, starts: e.starts, years: JSON.parse(e.years), fromName: e.name, mine: e.from_id === user.id })),
  'POST /api/calendar': ({ user, body }) => {
    if (user.role !== 'teacher') fail(403, 'Only teachers can add events.');
    const title = text(body.title, 'Title', 100), years = yearList(body.years);
    if (!Number.isInteger(body.starts) || body.starts < Date.now() || body.starts > Date.now() + 730 * 24 * HOUR) fail(400, 'Choose a date and time in the future.');
    const event = { years: JSON.stringify(years) };
    q('INSERT INTO calendar (from_id, title, body, place_id, starts, years, reminded) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(user.id, title, optional(body.body, 1000), optional(body.placeId, 80), body.starts, event.years, body.starts < Date.now() + HOUR ? 1 : 0);
    const people = readyUsers().filter(u => forYears(event, u)).map(u => u.id);
    notify(people, { type: 'calendar' });
    alertPeople(people.filter(id => id !== user.id), `New event: ${title}`, showTime(body.starts), 'guide');
    return {};
  },
  'POST /api/calendar/:id/remove': ({ user, id }) => {
    if (!q('DELETE FROM calendar WHERE id = ? AND from_id = ?').run(id, user.id).changes) fail(404, 'Event not found.');
    notify(streams.keys(), { type: 'calendar' });
    return {};
  },
  // Students see their own questions. Teachers act as the help desk and see all of them.
  'GET /api/help': ({ user }) => q(`SELECT t.*, u.name, a.name AS answerer FROM tickets t JOIN users u ON u.id = t.user_id
      LEFT JOIN users a ON a.id = t.answered_by WHERE ?1 = 'teacher' OR t.user_id = ?2 ORDER BY t.answer IS NOT NULL, t.id DESC LIMIT 200`).all(user.role, user.id)
    .map(t => ({ id: t.id, topic: t.topic, question: t.question, created: t.created, answer: t.answer, answeredBy: t.answerer, fromName: t.name, mine: t.user_id === user.id })),
  'POST /api/help': ({ user, body }) => {
    if (!TOPICS.includes(body.topic)) fail(400, 'Choose a topic.');
    q('INSERT INTO tickets (user_id, topic, question, created) VALUES (?, ?, ?, ?)').run(user.id, body.topic, text(body.question, 'Question', 1000), Date.now());
    notify([user.id, ...readyUsers().filter(u => u.role === 'teacher').map(u => u.id)], { type: 'help' });
    return {};
  },
  'POST /api/help/:id/answer': ({ user, id, body }) => {
    if (user.role !== 'teacher') fail(403, 'Only teachers can answer.');
    const ticket = q('SELECT * FROM tickets WHERE id = ?').get(id);
    if (!ticket) fail(404, 'Question not found.');
    const answer = text(body.answer, 'Answer', 2000);
    // The first answer stays, so two teachers cannot overwrite each other.
    if (!q('UPDATE tickets SET answer = ?, answered_by = ? WHERE id = ? AND answer IS NULL').run(answer, user.id, id).changes) fail(409, 'Someone has already answered this.');
    notify([ticket.user_id, ...readyUsers().filter(u => u.role === 'teacher').map(u => u.id)], { type: 'help' });
    if (ticket.user_id !== user.id) alertPeople([ticket.user_id], 'The help desk answered you', answer, 'guide');
    return {};
  },
  'GET /api/push/key': () => ({ key: push.publicKey }),
  'POST /api/push': ({ user, body }) => {
    if (!isPushAddress(body.address)) fail(400, 'This browser’s notifications are not supported.');
    q('INSERT OR REPLACE INTO subscriptions VALUES (?, ?)').run(body.address, user.id);
    q('DELETE FROM subscriptions WHERE user_id = ?1 AND rowid NOT IN (SELECT rowid FROM subscriptions WHERE user_id = ?1 ORDER BY rowid DESC LIMIT 10)').run(user.id);
    return {};
  },
  'POST /api/push/remove': ({ user, body }) => { q('DELETE FROM subscriptions WHERE address = ? AND user_id = ?').run(String(body.address), user.id); return {}; },
  'GET /api/alert': ({ user }) => q('SELECT title, body, tab FROM alerts WHERE user_id = ?').get(user.id) ?? null,
  // Never says whether an account exists; the owner of the address finds out after entering the code.
  'POST /api/code': async ({ req, body }) => {
    const email = readEmail(body.email);
    if (mailMode === 'off') fail(503, 'Email is not set up on the server yet.');
    const last = q('SELECT sent FROM codes WHERE email = ?').get(email);
    if (last && last.sent > Date.now() - MINUTE) fail(429, 'A code was just sent. Wait a minute before asking for another.');
    // 30 per network: a campus shares one address, but nobody should use up the daily emails.
    const sends = [...tryKeys(req, `send:${email}`), [`send|${req.headers['x-forwarded-for'] || req.socket.remoteAddress}`, 30]];
    guard(sends);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    q('INSERT OR REPLACE INTO codes (email, hash, sent) VALUES (?, ?, ?)').run(email, hashEmailCode(email, code), Date.now());
    countFailure(sends);
    try { await sendCode(email, code); } catch (error) {
      console.error(error);
      q('DELETE FROM codes WHERE email = ?').run(email);
      fail(502, 'The email could not be sent. Try again in a few minutes.');
    }
    return {};
  },
  'POST /api/register': async ({ req, res, body }) => {
    const email = readEmail(body.email);
    const name = text(body.name, 'Name', 60);
    const plain = readPassword(body.password);
    if (!['teacher', 'student'].includes(body.role)) fail(400, 'Choose teacher or student.');
    if (body.role === 'teacher') {
      const key = tryKeys(req, 'code');
      guard(key);
      if (sha(String(body.teacherCode || '').trim().toUpperCase()) !== sha(TEACHER_CODE.toUpperCase())) {
        countFailure(key);
        fail(403, 'That staff code is not right. Ask the college office for it.');
      }
    }
    useCode(email, body.code);
    const password = await hashPassword(plain);
    if (q('SELECT 1 FROM users WHERE email = ?').get(email)) fail(409, 'This email already has an account. Log in, or use “Forgot password”.');
    const { lastInsertRowid } = q('INSERT INTO users (email, role, name, password) VALUES (?, ?, ?, ?)').run(email, body.role, name, password);
    const user = q('SELECT * FROM users WHERE id = ?').get(lastInsertRowid);
    startSession(req, res, user);
    return present(user, user);
  },
  'POST /api/reset': async ({ req, res, body }) => {
    const email = readEmail(body.email);
    const plain = readPassword(body.password);
    useCode(email, body.code);
    const user = q('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) fail(404, 'There is no account for this email yet. Create one.');
    q('UPDATE users SET password = ? WHERE id = ?').run(await hashPassword(plain), user.id);
    q('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    startSession(req, res, user);
    return present(user, user);
  },
  'POST /api/login': async ({ req, res, body }) => {
    const email = readEmail(body.email);
    const key = tryKeys(req, `login:${email}`);
    guard(key);
    const user = q('SELECT * FROM users WHERE email = ?').get(email);
    const ok = await checkPassword(String(body.password || '').slice(0, 200), user?.password || DUMMY_HASH);
    if (!user || !ok) { countFailure(key); fail(401, 'Email or password is wrong.'); }
    for (const [k] of key) failures.delete(k);
    startSession(req, res, user);
    return present(user, user);
  },
  'POST /api/logout': ({ req, res, user, body }) => {
    // A shared phone must not keep getting the last person's notifications.
    if (user && body.address) q('DELETE FROM subscriptions WHERE address = ? AND user_id = ?').run(String(body.address), user.id);
    q('DELETE FROM sessions WHERE token = ?').run(sha(readToken(req) || ''));
    res.setHeader('Set-Cookie', 'gniot=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    return {};
  },
  'GET /api/health': () => { q('SELECT 1').get(); return { ok: true, anyEmail: ANY_EMAIL }; },
  'GET /api/me': ({ user }) => (user ? present(user, user) : null),
  'PUT /api/profile': ({ user, body }) => {
    q('UPDATE users SET profile = ? WHERE id = ?').run(JSON.stringify(readProfile(user.role, body)), user.id);
    notify(streams.keys(), { type: 'people' });
    return present(q('SELECT * FROM users WHERE id = ?').get(user.id), user);
  },
  'GET /api/people': ({ user }) => {
    const last = new Map(q(`SELECT CASE WHEN from_id = ?1 THEN to_id ELSE from_id END AS other, body, created, MAX(id)
      FROM messages WHERE from_id = ?1 OR to_id = ?1 GROUP BY other`).all(user.id).map(m => [m.other, m]));
    const unread = new Map(q('SELECT from_id, COUNT(*) AS n FROM messages WHERE to_id = ? AND seen = 0 GROUP BY from_id').all(user.id).map(r => [r.from_id, r.n]));
    return readyUsers().filter(u => canTalk(user, u)).map(u => ({
      ...present(u, user), unread: unread.get(u.id) || 0,
      last: last.has(u.id) ? { body: last.get(u.id).body, created: last.get(u.id).created } : null
    }));
  },
  'GET /api/chats/:id': ({ user, other }) => {
    q('UPDATE messages SET seen = 1 WHERE to_id = ? AND from_id = ? AND seen = 0').run(user.id, other.id);
    return q(`SELECT * FROM (SELECT id, from_id AS fromId, body, place_id AS placeId, created FROM messages
      WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1) ORDER BY id DESC LIMIT 300) ORDER BY id`).all(user.id, other.id);
  },
  'POST /api/chats/:id': ({ user, other, body }) => {
    q('INSERT INTO messages (from_id, to_id, body, place_id, created) VALUES (?, ?, ?, ?, ?)')
      .run(user.id, other.id, text(body.body, 'Message', 2000), optional(body.placeId, 80), Date.now());
    notify([user.id, other.id], { type: 'message', from: user.id, to: other.id });
    alertPeople([other.id], user.name, text(body.body, 'Message', 2000), 'connect');
    return {};
  },
  'GET /api/notices': ({ user }) => {
    const everyone = readyUsers();
    const rows = q('SELECT n.*, u.name, u.profile FROM notices n JOIN users u ON u.id = n.from_id ORDER BY n.id DESC LIMIT 500').all()
      .filter(n => n.from_id === user.id || inAudience(n, user)).slice(0, 100);
    return rows.map(n => {
      const done = new Set(q('SELECT user_id FROM acks WHERE notice_id = ?').all(n.id).map(a => a.user_id));
      const mine = n.from_id === user.id;
      return {
        id: n.id, fromId: n.from_id, fromName: n.name, subject: JSON.parse(n.profile || 'null')?.subject, kind: n.kind, body: n.body,
        placeId: n.place_id, years: JSON.parse(n.years), course: n.course, group: n.grp, created: n.created, done: done.has(user.id),
        ...(mine ? { audience: everyone.filter(u => inAudience(n, u)).map(u => ({ id: u.id, name: u.name, done: done.has(u.id) })) } : {})
      };
    });
  },
  'POST /api/notices': ({ user, body }) => {
    if (user.role !== 'teacher') fail(403, 'Only teachers can post notices.');
    const years = yearList(body.years);
    const notice = {
      kind: ['notice', 'question', 'task'].includes(body.kind) ? body.kind : 'notice', body: text(body.body, 'Message', 2000),
      years: JSON.stringify(years), course: optional(body.course, 60),
      grp: years.includes(1) && GROUPS.includes(body.group) ? body.group : null
    };
    q('INSERT INTO notices (from_id, kind, body, place_id, years, course, grp, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(user.id, notice.kind, notice.body, optional(body.placeId, 80), notice.years, notice.course, notice.grp, Date.now());
    const audience = readyUsers().filter(u => inAudience(notice, u)).map(u => u.id);
    notify([user.id, ...audience], { type: 'notice' });
    alertPeople(audience, `${{ notice: 'Notice', question: 'Question', task: 'Task' }[notice.kind]} from ${user.name}`, notice.body, 'connect');
    return {};
  },
  'POST /api/notices/:id/ack': ({ user, id }) => {
    const notice = q('SELECT * FROM notices WHERE id = ?').get(id);
    if (!notice || !inAudience(notice, user)) fail(404, 'Notice not found.');
    q('INSERT OR IGNORE INTO acks VALUES (?, ?)').run(id, user.id);
    notify([notice.from_id, user.id], { type: 'notice' });
    return {};
  }
};
const OPEN = new Set(['GET /api/health', 'POST /api/code', 'POST /api/reset', 'POST /api/register', 'POST /api/login', 'POST /api/logout', 'GET /api/me']);

async function readBody(req) {
  if (!/^application\/json/.test(req.headers['content-type'] || '')) fail(415, 'Send JSON.');
  let size = 0; const chunks = [];
  for await (const chunk of req) { size += chunk.length; if (size > 20_000) fail(413, 'Too large.'); chunks.push(chunk); }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    if (value && typeof value === 'object') return value;
  } catch { /* handled below */ }
  return fail(400, 'Invalid JSON.');
}

async function handleApi(req, res, path) {
  const user = currentUser(req);
  if (req.method === 'GET' && path === '/api/events') {
    if (!user) fail(401, 'Log in first.');
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    res.write(':\n\n');
    if (!streams.has(user.id)) streams.set(user.id, new Set());
    streams.get(user.id).add(res);
    req.on('close', () => { const set = streams.get(user.id); set?.delete(res); if (!set?.size) streams.delete(user.id); });
    return;
  }
  const id = Number(/\/(\d+)(?=\/|$)/.exec(path)?.[1]);
  const key = `${req.method} ${path.replace(/\/\d+(?=\/|$)/, '/:id')}`;
  const route = Object.hasOwn(routes, key) ? routes[key] : fail(404, 'Not found.');
  if (!user && !OPEN.has(key)) fail(401, 'Log in first.');
  if (!OPEN.has(key) && key !== 'PUT /api/profile' && !user.profile) fail(403, 'Finish setting up your profile first.');
  let body = {};
  if (req.method !== 'GET') {
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host) fail(403, 'Wrong origin.');
    body = await readBody(req);
  }
  let other;
  if (key.includes('/chats/')) {
    other = q('SELECT * FROM users WHERE id = ? AND profile IS NOT NULL').get(id);
    if (!other || !canTalk(user, other)) fail(404, 'Person not found.');
  }
  const result = await route({ req, res, user, body, id, other });
  res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(result));
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
function serveApp(res, path) {
  let file = normalize(join(DIST, decodeURIComponent(path)));
  if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile()) file = join(DIST, 'index.html');
  if (!existsSync(file)) fail(404, 'App is not built. Run: npm run build');
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
  });
  createReadStream(file).pipe(res);
}

const server = createServer(async (req, res) => {
  try {
    if (req.headers['x-forwarded-proto'] === 'https') res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const path = new URL(req.url, 'http://x').pathname;
    if (path.startsWith('/api/')) await handleApi(req, res, path);
    else serveApp(res, path);
  } catch (error) {
    if (!(error instanceof HttpError)) console.error(error);
    if (res.headersSent) return res.end();
    res.writeHead(error.status || 500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: error instanceof HttpError ? error.message : 'Something went wrong. Try again.' }));
  }
}).listen(PORT, () => {
  console.log(`GNIOT Navigator server on http://localhost:${PORT}`);
  if (ANY_EMAIL) console.log('TEST SETTING: any email address can join. Remove ALLOW_ANY_EMAIL before launch.');
  if (!process.env.TEACHER_CODE) console.log(`Staff code is in ${codeFile}`);
  console.log({ off: 'Email is OFF: set BREVO_API_KEY and MAIL_FROM so people can sign up.', console: 'Email codes are printed here, not sent.', brevo: 'Email codes are sent with Brevo.' }[mailMode]);
});

// Hosts send SIGTERM before a restart: finish cleanly so the database is closed properly.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(() => { db.close(); process.exit(0); });
    for (const set of streams.values()) for (const res of set) res.end();
    server.closeIdleConnections();
    setTimeout(() => server.closeAllConnections(), 5000).unref();
  });
}
