import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVerify } from 'node:crypto';
import { createPush, isPushAddress, newPushKey } from './push.mjs';

const PORT = 18787, BASE = `http://127.0.0.1:${PORT}/api/`;
const dir = mkdtempSync(join(tmpdir(), 'gniot-test-'));
// Set TEST_DATABASE_URL to an empty Postgres to run the same tests there.
const DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
let server, mailStatus = 201;
const mails = [];
const brevo = createServer(async (req, res) => {
  let raw = ''; for await (const c of req) raw += c;
  mails.push({ key: req.headers['api-key'], ...JSON.parse(raw) });
  res.writeHead(mailStatus, { 'content-type': 'application/json' }); res.end('{}');
});
before(async () => {
  await new Promise(ok => brevo.listen(PORT + 1, '127.0.0.1', ok));
  server = spawn(process.execPath, [fileURLToPath(new URL('./index.mjs', import.meta.url))], { env: { ...process.env, PORT, DATA_DIR: dir, TEACHER_CODE: 'STAFF', DATABASE_URL, BREVO_API_KEY: 'test-key', MAIL_FROM: 'app@example.com', BREVO_URL: `http://127.0.0.1:${PORT + 1}/`, COLLEGE_EMAIL_ONLY: '1' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((ok, bad) => { server.stdout.once('data', ok); server.once('exit', bad); });
});
after(() => { server.kill(); brevo.close(); rmSync(dir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(BASE + path, { method, headers: { cookie, ...(method !== 'GET' && { 'content-type': 'application/json' }), ...headers }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, data: await res.json() };
  };
}
const mail = id => `${id.toLowerCase()}@gniot.net.in`;
async function codeFor(email) {
  const r = await client()('POST', 'code', { email });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(mails.at(-1).to[0].email, email);
  return /\b\d{6}\b/.exec(mails.at(-1).textContent)[0];
}
async function join_(role, collegeId, name, profile) {
  const c = client();
  const r = await c('POST', 'register', { role, name, email: mail(collegeId), password: 'test-pass-1', teacherCode: 'staff', code: await codeFor(mail(collegeId)) });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.name, name);
  if (profile) assert.equal((await c('PUT', 'profile', profile)).status, 200);
  c.id = r.data.id;
  return c;
}
const teacherProfile = { years: [1, 2], groups: ['Physics'], placeId: 'block-b', room: 'B-204', subject: 'Physics' };

test('accounts, profiles, messages and notices', async t => {
  const teacher = await join_('teacher', 'T-100', 'Test Teacher', teacherProfile);
  const phys = await join_('student', 'S-1', 'First Physics', { year: 1, course: 'B.Tech CSE', group: 'Physics' });
  const chem = await join_('student', 'S-2', 'First Chemistry', { year: 1, course: 'B.Tech CSE', group: 'Chemistry' });
  const second = await join_('student', 'S-3', 'Second Year', { year: 2, course: 'BCA', group: 'Physics' });

  await t.test('with COLLEGE_EMAIL_ONLY, only verified college emails can join', async () => {
    const c = client();
    for (const email of ['a@gmail.com', 'a@gniot.net.in.evil.com', 'a@x.gniot.net.in', 'a@b@gniot.net.in', 'a@evilgniot.net.in', 'a,b@gniot.net.in', '@gniot.net.in'])
      assert.equal((await c('POST', 'code', { email })).status, 400, email);
    const email = mail('new-1');
    const join = b => c('POST', 'register', { role: 'student', name: 'New', email, password: 'test-pass-1', ...b });
    assert.equal((await join({ code: '000000' })).status, 403);
    const code = await codeFor(email);
    assert.deepEqual([mails.at(-1).key, mails.at(-1).sender.email], ['test-key', 'app@example.com']);
    assert.equal((await c('POST', 'code', { email })).status, 429);
    assert.equal((await join({ code, password: 'short' })).status, 400);
    assert.equal((await join({ code, role: 'teacher', teacherCode: 'wrong' })).status, 403);
    assert.equal((await join({ code, email: mail('new-2') })).status, 403);
    assert.equal((await join({ code })).status, 200);
    assert.equal((await join({ code })).status, 403, 'a code works once');
  });
  await t.test('a code stops working after 5 wrong tries', async () => {
    const email = mail('guess-1'), code = await codeFor(email), c = client();
    const join = code => c('POST', 'register', { role: 'student', name: 'G', email, password: 'test-pass-1', code });
    for (let i = 0; i < 5; i++) assert.equal((await join('wrong')).status, 403);
    assert.equal((await join(code)).status, 403);
  });
  await t.test('a failed email can be retried straight away', async () => {
    mailStatus = 401;
    assert.equal((await client()('POST', 'code', { email: mail('retry-1') })).status, 502);
    mailStatus = 201;
    await codeFor(mail('retry-1'));
  });
  await t.test('logging in, and resetting a password', async () => {
    const c = client(), old = client();
    const login = (who, password) => who('POST', 'login', { email: 'New-1@GNIOT.net.in', password });
    assert.equal((await c('GET', 'people')).status, 401);
    assert.equal((await login(old, 'test-pass-1')).status, 200);
    assert.equal((await login(c, 'wrong')).status, 401);
    const code = await codeFor(mail('new-1'));
    assert.equal((await c('POST', 'reset', { email: mail('new-1'), password: 'test-pass-2', code })).status, 200);
    assert.equal((await old('GET', 'me')).data, null, 'other devices are logged out');
    assert.equal((await login(c, 'test-pass-1')).status, 401);
    assert.equal((await login(c, 'test-pass-2')).status, 200);
    await c('POST', 'logout');
    assert.equal((await c('GET', 'me')).data, null);
  });
  await t.test('only first years have a group', async () => {
    assert.equal((await second('GET', 'me')).data.profile.group, null);
    assert.equal((await phys('PUT', 'profile', { year: 1, course: 'BCA' })).status, 400);
    assert.equal((await teacher('PUT', 'profile', { ...teacherProfile, groups: [] })).status, 400);
    assert.deepEqual((await teacher('PUT', 'profile', { ...teacherProfile, years: [2] })).data.profile.groups, []);
    await teacher('PUT', 'profile', teacherProfile);
  });
  await t.test('students see teachers only, without their email', async () => {
    const seen = (await phys('GET', 'people')).data;
    assert.deepEqual(seen.map(p => p.name), ['Test Teacher']);
    assert.equal(seen[0].email, undefined);
    assert.equal((await teacher('GET', 'people')).data.length, 3);
    assert.equal((await phys('POST', `chats/${chem.id}`, { body: 'hi' })).status, 404);
  });
  await t.test('direct messages stay between two people', async () => {
    assert.equal((await phys('POST', `chats/${teacher.id}`, { body: 'Where is the lab?' })).status, 200);
    assert.equal((await teacher('GET', 'people')).data.find(p => p.id === phys.id).unread, 1);
    assert.equal((await teacher('GET', `chats/${phys.id}`)).data[0].body, 'Where is the lab?');
    assert.equal((await teacher('GET', 'people')).data.find(p => p.id === phys.id).unread, 0);
    assert.deepEqual((await chem('GET', `chats/${teacher.id}`)).data, []);
  });
  await t.test('notices reach only the chosen class', async () => {
    assert.equal((await phys('POST', 'notices', { body: 'x', years: [1] })).status, 403);
    assert.equal((await teacher('POST', 'notices', { kind: 'task', body: 'Bring files', years: [1], group: 'Physics', placeId: 'block-b' })).status, 200);
    const [n] = (await phys('GET', 'notices')).data;
    assert.equal(n.body, 'Bring files');
    assert.equal(n.audience, undefined);
    assert.equal((await chem('GET', 'notices')).data.length, 0);
    assert.equal((await second('GET', 'notices')).data.length, 0);
    assert.equal((await chem('POST', `notices/${n.id}/ack`)).status, 404);
    assert.equal((await phys('POST', `notices/${n.id}/ack`)).status, 200);
    assert.deepEqual((await teacher('GET', 'notices')).data[0].audience.map(a => a.done), [true]);
  });
  await t.test('one device cannot lock everyone else out', async () => {
    const c = client();
    const from = ip => ({ 'x-forwarded-for': ip });
    for (let i = 0; i < 8; i++) await c('POST', 'login', { email: mail('S-2'), password: 'x' }, from('10.0.0.1'));
    assert.equal((await c('POST', 'login', { email: mail('S-2'), password: 'test-pass-1' }, from('10.0.0.1'))).status, 429);
    assert.equal((await c('POST', 'login', { email: mail('S-2'), password: 'test-pass-1' }, from('10.0.0.2'))).status, 200);
  });
  await t.test('events reach the chosen years', async () => {
    const starts = Date.now() + 2 * 3600e3;
    assert.equal((await phys('POST', 'calendar', { title: 'x', starts, years: [1] })).status, 403);
    assert.equal((await teacher('POST', 'calendar', { title: 'x', starts: Date.now() - 1000, years: [1] })).status, 400);
    assert.equal((await teacher('POST', 'calendar', { title: 'Fest', starts, years: [1], placeId: 'seminar-hall' })).status, 200);
    const [event] = (await phys('GET', 'calendar')).data;
    assert.deepEqual([event.title, event.mine], ['Fest', false]);
    assert.equal((await second('GET', 'calendar')).data.length, 0);
    assert.equal((await phys('POST', `calendar/${event.id}/remove`)).status, 404);
    assert.equal((await teacher('POST', `calendar/${event.id}/remove`)).status, 200);
    assert.equal((await phys('GET', 'calendar')).data.length, 0);
  });
  await t.test('help desk questions are private to the student and teachers', async () => {
    assert.equal((await phys('POST', 'help', { topic: 'Nope', question: 'x' })).status, 400);
    assert.equal((await phys('POST', 'help', { topic: 'Hostel', question: 'How do I apply?' })).status, 200);
    const [ticket] = (await teacher('GET', 'help')).data;
    assert.equal((await chem('GET', 'help')).data.length, 0);
    assert.equal((await phys('POST', `help/${ticket.id}/answer`, { answer: 'x' })).status, 403);
    assert.equal((await teacher('POST', `help/${ticket.id}/answer`, { answer: 'Ask the warden.' })).status, 200);
    assert.equal((await teacher('POST', `help/${ticket.id}/answer`, { answer: 'Again' })).status, 409);
    assert.equal((await phys('GET', 'help')).data[0].answer, 'Ask the warden.');
  });
  await t.test('notifications only go to real push services, correctly signed', async () => {
    for (const bad of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://fcm.googleapis.com.evil.com/x', 'https://127.0.0.1/', 'https://fcm.googleapis.com:8080/x', null])
      assert.equal(isPushAddress(bad), false, String(bad));
    assert.equal((await phys('POST', 'push', { address: 'https://localhost/x' })).status, 400);
    assert.equal(isPushAddress('https://web.push.apple.com/abc'), true);
    const push = createPush(newPushKey(), 'mailto:a@example.com');
    const real = globalThis.fetch;
    let sent;
    globalThis.fetch = async (url, options) => { sent = { url, ...options }; return { ok: false, status: 410 }; };
    try { assert.equal(await push.wake('https://fcm.googleapis.com/fcm/send/abc'), false); } finally { globalThis.fetch = real; }
    const [, h, p, s, k] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(sent.headers.Authorization);
    const raw = Buffer.from(k, 'base64url');
    const key = { key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk', dsaEncoding: 'ieee-p1363' };
    assert.ok(createVerify('sha256').update(`${h}.${p}`).verify(key, Buffer.from(s, 'base64url')));
    assert.equal(JSON.parse(Buffer.from(p, 'base64url')).aud, 'https://fcm.googleapis.com');
    assert.equal(sent.body, undefined);
  });
  await t.test('by default any email can join, still with a code and staff code', async () => {
    const other = mkdtempSync(join(tmpdir(), 'gniot-test-'));
    const open = spawn(process.execPath, [fileURLToPath(new URL('./index.mjs', import.meta.url))], { env: { ...process.env, PORT: PORT + 2, DATA_DIR: other, TEACHER_CODE: 'STAFF', DATABASE_URL, BREVO_API_KEY: 'test-key', MAIL_FROM: 'app@example.com', BREVO_URL: `http://127.0.0.1:${PORT + 1}/`, COLLEGE_EMAIL_ONLY: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      await new Promise((ok, bad) => { open.stdout.once('data', ok); open.once('exit', bad); });
      const post = async (path, body) => (await fetch(`http://127.0.0.1:${PORT + 2}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).status;
      for (const email of ['a@localhost', 'a@b@gmail.com', 'a@gmail', 'a,b@gmail.com', 'a@-x.com', 'nobody']) assert.equal(await post('code', { email }), 400, email);
      const email = 'someone@gmail.com';
      assert.equal(await post('code', { email }), 200);
      const code = /\b\d{6}\b/.exec(mails.at(-1).textContent)[0];
      const who = { role: 'teacher', name: 'Outside', email, password: 'test-pass-1' };
      assert.equal(await post('register', { ...who, teacherCode: 'STAFF', code: '000000' }), 403);
      assert.equal(await post('register', { ...who, teacherCode: 'wrong', code }), 403);
      assert.equal(await post('register', { ...who, teacherCode: 'STAFF', code }), 200);
    } finally { open.kill(); await new Promise(ok => open.once('exit', ok)); rmSync(other, { recursive: true, force: true }); }
  });
  await t.test('health check is open', async () => {
    assert.deepEqual((await client()('GET', 'health')).data, { ok: true, anyEmail: false, storage: process.env.TEST_DATABASE_URL ? 'postgres' : 'file' });
  });
  await t.test('other sites cannot post', async () => {
    assert.equal((await teacher('POST', `chats/${phys.id}`, { body: 'x' }, { origin: 'https://evil.example' })).status, 403);
  });
});
