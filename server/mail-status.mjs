// Shows what happened to recent emails: npm run mail:status -- you@example.com
// Read-only. Never prints the API key.
const ask = async path => {
  const res = await fetch(`https://api.brevo.com/v3/${path}`, { headers: { 'api-key': process.env.BREVO_API_KEY, accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) console.log(`${path.split('?')[0]}: Brevo answered ${res.status} ${data.message ?? ''}`);
  return res.ok ? data : null;
};
if (!process.env.BREVO_API_KEY) { console.error('Fill in BREVO_API_KEY in the .env file first.'); process.exit(1); }
const email = process.argv[2];
const [senders, account, events] = await Promise.all([
  ask('senders'), ask('account'), ask(`smtp/statistics/events?limit=20&days=2${email ? `&email=${encodeURIComponent(email)}` : ''}`)
]);
if (senders) {
  const mine = senders.senders?.find(s => s.email.toLowerCase() === process.env.MAIL_FROM?.toLowerCase());
  console.log(`Sender in MAIL_FROM: ${!mine ? 'NOT added in Brevo' : mine.active ? 'verified' : 'added but NOT verified'}`);
}
if (account) console.log('Sending enabled:', account.relay?.enabled, '| Plan:', account.plan?.map(p => `${p.type} ${p.credits ?? ''}`).join(', '));
if (events) {
  console.log(events.events?.length ? 'Recent events, newest first:' : 'No events recorded yet.');
  for (const e of events.events ?? []) console.log(` ${e.date}  ${e.event}  ${e.email}${e.reason ? `  (${e.reason})` : ''}`);
}
