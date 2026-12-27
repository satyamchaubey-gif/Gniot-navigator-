// Sends one-time codes through Brevo (https://developers.brevo.com).
const API = process.env.BREVO_URL || 'https://api.brevo.com/v3/smtp/email';

export const mailMode = process.env.MAIL_TO_CONSOLE === '1' ? 'console'
  : process.env.BREVO_API_KEY && process.env.MAIL_FROM ? 'brevo' : 'off';

export async function sendCode(email, code) {
  if (mailMode === 'console') { console.log(`Code for ${email}: ${code}`); return; }
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'GNIOT Navigator', email: process.env.MAIL_FROM }, to: [{ email }],
      subject: `${code} is your GNIOT Navigator code`,
      textContent: `Your GNIOT Navigator code is ${code}\n\nIt works for 10 minutes. If you did not ask for it, ignore this email and do not share the code.`
    }),
    signal: AbortSignal.timeout(10000)
  });
  if (!res.ok) throw new Error(`Brevo answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
