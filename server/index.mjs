// GNIOT Navigator server: accounts, profiles, messages and notices.
// Also serves the built app from dist/.
import { createServer } from 'node:http';
import { randomBytes, randomInt, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync, createReadStream, statSync } from 'node:fs';
import { dirname, join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mailMode, sendCode } from './mail.mjs';
import { createPush, isPushAddress, newPushKey } from './push.mjs';
import { openDatabase } from './db.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || join(here, 'data');
const DIST = join(here, '..', 'dist');
const PORT = Number(process.env.PORT) || 8787;
mkdirSync(DATA, { recursive: true });

// Only people with an email address at this domain can join.
const EMAIL_DOMAIN = 'gniot.net.in';
// Any address can join for now. COLLEGE_EMAIL_ONLY=1 limits it to the college domain.
const ANY_EMAIL = process.env.COLLEGE_EMAIL_ONLY !== '1';

// Teachers need this code to register, so students cannot sign up as teachers.
const codeFile = join(DATA, 'teacher-code.txt');
if (!process.env.TEACHER_CODE && !existsSync(codeFile)) {
  writeFileSync(codeFile, `GNIOT-${randomInt(100000, 1000000)}`, { mode: 0o600 });
}
const TEACHER_CODE = (process.env.TEACHER_CODE || readFileSync(codeFile, 'utf8')).trim();

let db;
try { db = await openDatabase(join(DATA, 'gniot.db')); } catch (error) {
  console.error(`The database could not be opened. ${error.message}`);
  process.exit(1);
}
const { q } = db;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };

// ---------- input checks ----------
const text = (value, label, max) => {
  const s = typeof value === 'string' ? value.replaceAll('\0', '').trim() : '';
  if (!s) fail(400, `${label} is required.`);
  if (s.length > max) fail(400, `${label} must be ${max} characters or fewer.`);
  return s;
};
const optional = (value, max) => (typeof value === 'string' && value.replaceAll('\0', '').trim().slice(0, max)) || null;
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
async function useCode(email, code) {
  // Counting the try and reading the code is one step, so guesses sent at the same moment all count.
  const row = await q('UPDATE codes SET tries = tries + 1 WHERE email = ? AND sent >= ? AND tries < 5 RETURNING hash').get(email, Date.now() - 10 * MINUTE);
  if (!row) fail(403, 'This code has expired. Ask for a new one.');
  if (row.hash !== hashEmailCode(email, code)) fail(403, 'That code is not right. Check the latest email.');
  if (!(await q('DELETE FROM codes WHERE email = ? AND hash = ?').run(email, row.hash)).changes) fail(403, 'This code has expired. Ask for a new one.');
}

const present = (u, viewer) => ({
  id: u.id, role: u.role, name: u.name, profile: JSON.parse(u.profile || 'null'),
  ...(viewer.id === u.id || viewer.role === 'teacher' ? { email: u.email } : {})
});
async function startSession(req, res, user) {
  const token = randomBytes(32).toString('base64url');
  await q('DELETE FROM sessions WHERE expires < ?').run(Date.now());
  await q('INSERT INTO sessions VALUES (?, ?, ?)').run(sha(token), user.id, Date.now() + SESSION_MS);
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `gniot=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`);
}
const readToken = req => /(?:^|;\s*)gniot=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
async function currentUser(req) {
  const token = readToken(req);
  return token && q('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?').get(sha(token), Date.now());
}

// ---------- live updates ----------
const streams = new Map();
function notify(userIds, event) {
  for (const id of userIds) for (const res of streams.get(id) || []) res.write(`data: ${JSON.stringify(event)}\n\n`);
}
setInterval(() => { for (const set of streams.values()) for (const res of set) res.write(':\n\n'); }, 25000).unref();

// The signing key must survive restarts, or everyone would have to turn notifications on again.
const keyFile = join(DATA, 'push-key.json');
await q("INSERT INTO settings VALUES ('push-key', ?) ON CONFLICT (name) DO NOTHING").run(existsSync(keyFile) ? readFileSync(keyFile, 'utf8') : newPushKey());
const push = createPush((await q("SELECT value FROM settings WHERE name = 'push-key'").get()).value, process.env.RENDER_EXTERNAL_URL || 'mailto:app@example.com');
/** Stores what to show, then wakes each person's devices. Runs in the background. */
function alertPeople(userIds, title, body, tab) {
  const wanted = new Set(userIds), short = body.length > 140 ? `${body.slice(0, 139)}…` : body;
  (async () => {
    const devices = (await q('SELECT user_id, address FROM subscriptions').all()).filter(d => wanted.has(d.user_id));
    for (const id of new Set(devices.map(d => d.user_id))) {
      await q('INSERT INTO alerts VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET title = excluded.title, body = excluded.body, tab = excluded.tab').run(id, title, short, tab);
    }
    await Promise.allSettled(devices.map(async ({ address }) => {
      try { if (!(await push.wake(address))) await q('DELETE FROM subscriptions WHERE address = ?').run(address); } catch (e) { console.error('Push failed:', e.message); }
    }));
  })().catch(e => console.error('Notifications failed:', e.message));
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

async function remindAboutEvents() {
  const soon = await q('UPDATE calendar SET reminded = 1 WHERE reminded = 0 AND starts > ? AND starts <= ? RETURNING *').all(Date.now(), Date.now() + HOUR);
  if (!soon.length) return;
  const people = await readyUsers();
  for (const e of soon) alertPeople(people.filter(u => forYears(e, u)).map(u => u.id), `Starting soon: ${e.title}`, showTime(e.starts), 'guide');
}
setInterval(() => remindAboutEvents().catch(e => console.error('Reminders failed:', e.message)), 60 * 1000).unref();

const TOPICS = ['Hostel', 'Fees', 'Exams', 'Library', 'IT and Wi-Fi', 'Transport', 'Other'];

const routes = {
  'GET /api/calendar': async ({ user }) => (await q('SELECT c.*, u.name FROM calendar c JOIN users u ON u.id = c.from_id WHERE starts > ? ORDER BY starts LIMIT 200').all(Date.now() - 6 * HOUR))
    .filter(e => forYears(e, user))
    .map(e => ({ id: e.id, title: e.title, body: e.body, placeId: e.place_id, starts: e.starts, years: JSON.parse(e.years), fromName: e.name, mine: e.from_id === user.id })),
  'POST /api/calendar': async ({ user, body }) => {
    if (user.role !== 'teacher') fail(403, 'Only teachers can add events.');
    const title = text(body.title, 'Title', 100), years = yearList(body.years);
    if (!Number.isInteger(body.starts) || body.starts < Date.now() || body.starts > Date.now() + 730 * 24 * HOUR) fail(400, 'Choose a date and time in the future.');
    const event = { years: JSON.stringify(years) };
    await q('INSERT INTO calendar (from_id, title, body, place_id, starts, years, reminded) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(user.id, title, optional(body.body, 1000), optional(body.placeId, 80), body.starts, event.years, body.starts < Date.now() + HOUR ? 1 : 0);
    const people = (await readyUsers()).filter(u => forYears(event, u)).map(u => u.id);
    notify(people, { type: 'calendar' });
    alertPeople(people.filter(id => id !== user.id), `New event: ${title}`, showTime(body.starts), 'guide');
    return {};
  },
  'POST /api/calendar/:id/remove': async ({ user, id }) => {
    if (!(await q('DELETE FROM calendar WHERE id = ? AND from_id = ?').run(id, user.id)).changes) fail(404, 'Event not found.');
    notify(streams.keys(), { type: 'calendar' });
    return {};
  },
  // Students see their own questions. Teachers act as the help desk and see all of them.
  'GET /api/help': async ({ user }) => (await q(`SELECT t.*, u.name, a.name AS answerer FROM tickets t JOIN users u ON u.id = t.user_id
      LEFT JOIN users a ON a.id = t.answered_by WHERE ?1 = 'teacher' OR t.user_id = ?2 ORDER BY t.answer IS NOT NULL, t.id DESC LIMIT 200`).all(user.role, user.id))
    .map(t => ({ id: t.id, topic: t.topic, question: t.question, created: t.created, answer: t.answer, answeredBy: t.answerer, fromName: t.name, mine: t.user_id === user.id })),
  'POST /api/help': async ({ user, body }) => {
    if (!TOPICS.includes(body.topic)) fail(400, 'Choose a topic.');
    await q('INSERT INTO tickets (user_id, topic, question, created) VALUES (?, ?, ?, ?)').run(user.id, body.topic, text(body.question, 'Question', 1000), Date.now());
    notify([user.id, ...(await readyUsers()).filter(u => u.role === 'teacher').map(u => u.id)], { type: 'help' });
    return {};
  },
  'POST /api/help/:id/answer': async ({ user, id, body }) => {
    if (user.role !== 'teacher') fail(403, 'Only teachers can answer.');
    const ticket = await q('SELECT * FROM tickets WHERE id = ?').get(id);
    if (!ticket) fail(404, 'Question not found.');
    const answer = text(body.answer, 'Answer', 2000);
    // The first answer stays, so two teachers cannot overwrite each other.
    if (!(await q('UPDATE tickets SET answer = ?, answered_by = ? WHERE id = ? AND answer IS NULL').run(answer, user.id, id)).changes) fail(409, 'Someone has already answered this.');
    notify([ticket.user_id, ...(await readyUsers()).filter(u => u.role === 'teacher').map(u => u.id)], { type: 'help' });
    if (ticket.user_id !== user.id) alertPeople([ticket.user_id], 'The help desk answered you', answer, 'guide');
    return {};
  },
  'GET /api/push/key': async () => ({ key: push.publicKey }),
  'POST /api/push': async ({ user, body }) => {
    if (!isPushAddress(body.address)) fail(400, 'This browser’s notifications are not supported.');
    await q('INSERT INTO subscriptions VALUES (?, ?) ON CONFLICT (address) DO UPDATE SET user_id = excluded.user_id').run(body.address, user.id);
    // At most 10 devices each, always keeping this one.
    await q('DELETE FROM subscriptions WHERE user_id = ?1 AND address <> ?2 AND address NOT IN (SELECT address FROM subscriptions WHERE user_id = ?1 AND address <> ?2 ORDER BY address LIMIT 9)').run(user.id, body.address);
    return {};
  },
  'POST /api/push/remove': async ({ user, body }) => { await q('DELETE FROM subscriptions WHERE address = ? AND user_id = ?').run(String(body.address), user.id); return {}; },
  'GET /api/alert': async ({ user }) => (await q('SELECT title, body, tab FROM alerts WHERE user_id = ?').get(user.id)) ?? null,
  // Never says whether an account exists; the owner of the address finds out after entering the code.
  'POST /api/code': async ({ req, body }) => {
    const email = readEmail(body.email);
    if (mailMode === 'off') fail(503, 'Email is not set up on the server yet.');
    // 30 per network: a campus shares one address, but nobody should use up the daily emails.
    const sends = [...tryKeys(req, `send:${email}`), [`send|${req.headers['x-forwarded-for'] || req.socket.remoteAddress}`, 30]];
    guard(sends);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const saved = await q('INSERT INTO codes (email, hash, sent) VALUES (?, ?, ?) ON CONFLICT (email) DO UPDATE SET hash = excluded.hash, sent = excluded.sent, tries = 0 WHERE codes.sent <= ?')
      .run(email, hashEmailCode(email, code), Date.now(), Date.now() - MINUTE);
    if (!saved.changes) fail(429, 'A code was just sent. Wait a minute before asking for another.');
    countFailure(sends);
    try { await sendCode(email, code); } catch (error) {
      console.error(error);
      await q('DELETE FROM codes WHERE email = ?').run(email);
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
    await useCode(email, body.code);
    const password = await hashPassword(plain);
    if (await q('SELECT 1 FROM users WHERE email = ?').get(email)) fail(409, 'This email already has an account. Log in, or use “Forgot password”.');
    const user = await q('INSERT INTO users (email, role, name, password) VALUES (?, ?, ?, ?) RETURNING *').get(email, body.role, name, password);
    await startSession(req, res, user);
    return present(user, user);
  },
  'POST /api/reset': async ({ req, res, body }) => {
    const email = readEmail(body.email);
    const plain = readPassword(body.password);
    await useCode(email, body.code);
    const user = await q('SELECT * FROM users WHERE email = ?').get(email);
    if (!user) fail(404, 'There is no account for this email yet. Create one.');
    await q('UPDATE users SET password = ? WHERE id = ?').run(await hashPassword(plain), user.id);
    await q('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    await startSession(req, res, user);
    return present(user, user);
  },
  'POST /api/login': async ({ req, res, body }) => {
    const email = readEmail(body.email);
    const key = tryKeys(req, `login:${email}`);
    guard(key);
    const user = await q('SELECT * FROM users WHERE email = ?').get(email);
    const ok = await checkPassword(String(body.password || '').slice(0, 200), user?.password || DUMMY_HASH);
    if (!user || !ok) { countFailure(key); fail(401, 'Email or password is wrong.'); }
    for (const [k] of key) failures.delete(k);
    await startSession(req, res, user);
    return present(user, user);
  },
  'POST /api/logout': async ({ req, res, user, body }) => {
    // A shared phone must not keep getting the last person's notifications.
    if (user && body.address) await q('DELETE FROM subscriptions WHERE address = ? AND user_id = ?').run(String(body.address), user.id);
    await q('DELETE FROM sessions WHERE token = ?').run(sha(readToken(req) || ''));
    res.setHeader('Set-Cookie', 'gniot=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
    return {};
  },
  'GET /api/health': async () => { await q('SELECT 1').get(); return { ok: true, anyEmail: ANY_EMAIL, storage: db.kind }; },
  'GET /api/me': async ({ user }) => (user ? present(user, user) : null),
  'PUT /api/profile': async ({ user, body }) => {
    await q('UPDATE users SET profile = ? WHERE id = ?').run(JSON.stringify(readProfile(user.role, body)), user.id);
    notify(streams.keys(), { type: 'people' });
    return present(await q('SELECT * FROM users WHERE id = ?').get(user.id), user);
  },
  'GET /api/people': async ({ user }) => {
    const last = new Map((await q(`SELECT m.* FROM messages m JOIN (
        SELECT MAX(id) AS id FROM messages WHERE from_id = ?1 OR to_id = ?1 GROUP BY CASE WHEN from_id = ?1 THEN to_id ELSE from_id END
      ) newest ON newest.id = m.id`).all(user.id)).map(m => [m.from_id === user.id ? m.to_id : m.from_id, m]));
    const unread = new Map((await q('SELECT from_id, COUNT(*) AS n FROM messages WHERE to_id = ? AND seen = 0 GROUP BY from_id').all(user.id)).map(r => [r.from_id, r.n]));
    return (await readyUsers()).filter(u => canTalk(user, u)).map(u => ({
      ...present(u, user), unread: unread.get(u.id) || 0,
      last: last.has(u.id) ? { body: last.get(u.id).body, created: last.get(u.id).created } : null
    }));
  },
  'GET /api/chats/:id': async ({ user, other }) => {
    await q('UPDATE messages SET seen = 1 WHERE to_id = ? AND from_id = ? AND seen = 0').run(user.id, other.id);
    return q(`SELECT * FROM (SELECT id, from_id AS "fromId", body, place_id AS "placeId", created FROM messages
      WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1) ORDER BY id DESC LIMIT 300) AS recent ORDER BY id`).all(user.id, other.id);
  },
  'POST /api/chats/:id': async ({ user, other, body }) => {
    await q('INSERT INTO messages (from_id, to_id, body, place_id, created) VALUES (?, ?, ?, ?, ?)')
      .run(user.id, other.id, text(body.body, 'Message', 2000), optional(body.placeId, 80), Date.now());
    notify([user.id, other.id], { type: 'message', from: user.id, to: other.id });
    alertPeople([other.id], user.name, text(body.body, 'Message', 2000), 'connect');
    return {};
  },
  'GET /api/notices': async ({ user }) => {
    const everyone = (await readyUsers());
    const rows = (await q('SELECT n.*, u.name, u.profile FROM notices n JOIN users u ON u.id = n.from_id ORDER BY n.id DESC LIMIT 500').all())
      .filter(n => n.from_id === user.id || inAudience(n, user)).slice(0, 100);
    const acks = rows.length ? await q('SELECT notice_id, user_id FROM acks WHERE notice_id >= ?').all(rows.at(-1).id) : [];
    return rows.map(n => {
      const done = new Set(acks.filter(a => a.notice_id === n.id).map(a => a.user_id));
      const mine = n.from_id === user.id;
      return {
        id: n.id, fromId: n.from_id, fromName: n.name, subject: JSON.parse(n.profile || 'null')?.subject, kind: n.kind, body: n.body,
        placeId: n.place_id, years: JSON.parse(n.years), course: n.course, group: n.grp, created: n.created, done: done.has(user.id),
        ...(mine ? { audience: everyone.filter(u => inAudience(n, u)).map(u => ({ id: u.id, name: u.name, done: done.has(u.id) })) } : {})
      };
    });
  },
  'POST /api/notices': async ({ user, body }) => {
    if (user.role !== 'teacher') fail(403, 'Only teachers can post notices.');
    const years = yearList(body.years);
    const notice = {
      kind: ['notice', 'question', 'task'].includes(body.kind) ? body.kind : 'notice', body: text(body.body, 'Message', 2000),
      years: JSON.stringify(years), course: optional(body.course, 60),
      grp: years.includes(1) && GROUPS.includes(body.group) ? body.group : null
    };
    await q('INSERT INTO notices (from_id, kind, body, place_id, years, course, grp, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(user.id, notice.kind, notice.body, optional(body.placeId, 80), notice.years, notice.course, notice.grp, Date.now());
    const audience = (await readyUsers()).filter(u => inAudience(notice, u)).map(u => u.id);
    notify([user.id, ...audience], { type: 'notice' });
    alertPeople(audience, `${{ notice: 'Notice', question: 'Question', task: 'Task' }[notice.kind]} from ${user.name}`, notice.body, 'connect');
    return {};
  },
  'POST /api/notices/:id/ack': async ({ user, id }) => {
    const notice = await q('SELECT * FROM notices WHERE id = ?').get(id);
    if (!notice || !inAudience(notice, user)) fail(404, 'Notice not found.');
    await q('INSERT INTO acks VALUES (?, ?) ON CONFLICT DO NOTHING').run(id, user.id);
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
  const user = await currentUser(req);
  if (req.method === 'GET' && path === '/api/events') {
    if (!user) fail(401, 'Log in first.');
    if (res.destroyed) return; // left while we were checking
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
    res.write(':\n\n');
    if (!streams.has(user.id)) streams.set(user.id, new Set());
    streams.get(user.id).add(res);
    req.on('close', () => { const set = streams.get(user.id); set?.delete(res); if (!set?.size) streams.delete(user.id); });
    return;
  }
  const id = Number(/\/(\d+)(?=\/|$)/.exec(path)?.[1]);
  const key = `${req.method} ${path.replace(/\/\d+(?=\/|$)/, '/:id')}`;
  if (id > Number.MAX_SAFE_INTEGER) fail(404, 'Not found.');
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
    other = await q('SELECT * FROM users WHERE id = ? AND profile IS NOT NULL').get(id);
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
  console.log({ supabase: 'Data is saved in Supabase.', postgres: 'Data is saved in Postgres.', file: `Data is saved in ${DATA}` }[db.kind]);
  if (process.env.RENDER && db.kind === 'file' && !process.env.DATA_DIR) console.log('WARNING: accounts and messages will be ERASED at every restart. Set DATABASE_URL.');
  if (ANY_EMAIL) console.log(`Any email address can join. Set COLLEGE_EMAIL_ONLY=1 to allow only @${EMAIL_DOMAIN}.`);
  if (!process.env.TEACHER_CODE) console.log(`Staff code is in ${codeFile}`);
  console.log({ off: 'Email is OFF: set BREVO_API_KEY and MAIL_FROM so people can sign up.', console: 'Email codes are printed here, not sent.', brevo: 'Email codes are sent with Brevo.' }[mailMode]);
});

// Hosts send SIGTERM before a restart: finish cleanly so the database is closed properly.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    server.close(async () => { await db.close().catch(() => {}); process.exit(0); });
    for (const set of streams.values()) for (const res of set) res.end();
    server.closeIdleConnections();
    setTimeout(() => server.closeAllConnections(), 5000).unref();
  });
}
