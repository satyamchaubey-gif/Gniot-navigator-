// Phone and desktop notifications (Web Push). The push itself carries no text: it only wakes
// the app, which then asks this server what to show. So Google, Apple and Mozilla never see it.
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

// Browsers hand us an address to call. Only accept the real push services.
const SERVICES = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];
export function isPushAddress(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && !url.username && value.length < 1000 && SERVICES.some(s => s.test(url.hostname));
  } catch { return false; }
}

export function createPush(keyFile, contact) {
  if (!existsSync(keyFile)) {
    writeFileSync(keyFile, JSON.stringify(generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' })), { mode: 0o600 });
  }
  const jwk = JSON.parse(readFileSync(keyFile, 'utf8'));
  const key = createPrivateKey({ key: jwk, format: 'jwk' });
  const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  return {
    publicKey,
    /** Returns false when the browser has dropped this subscription. */
    async wake(address) {
      const head = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({ aud: new URL(address).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact })}`;
      const signature = sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
      const res = await fetch(address, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { TTL: '86400', Urgency: 'high', Authorization: `vapid t=${head}.${signature}, k=${publicKey}` }
      });
      if (!res.ok && res.status !== 404 && res.status !== 410) console.error(`Push service answered ${res.status}`);
      return res.status !== 404 && res.status !== 410;
    }
  };
}
