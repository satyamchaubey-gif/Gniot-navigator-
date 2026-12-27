// Sends one sample code: npm run mail:test -- you@example.com
import { mailMode, sendCode } from './mail.mjs';

const to = process.argv[2];
if (!to?.includes('@')) { console.error('Add an address: npm run mail:test -- you@example.com'); process.exit(1); }
if (mailMode !== 'brevo') { console.error('Fill in BREVO_API_KEY and MAIL_FROM in the .env file first.'); process.exit(1); }
try {
  await sendCode(to, '123456');
  console.log(`Brevo accepted the email to ${to}. Check the inbox and spam folder; the sample code is 123456.`);
} catch (error) {
  console.error(`Not sent. ${error.message}`);
  process.exit(1);
}
