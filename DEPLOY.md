# Putting GNIOT Navigator online

The app is set up for [Render](https://render.com) through `render.yaml`. Render gives it an https address, which phones need for live GPS.

**Cost (checked December 2026):** about $7.25 a month: $7 for the smallest paid web service and $0.25 for a 1 GB disk. Render's free plan has no disk, so every account and message would be erased whenever it restarts. Render shows the price before you confirm.

## Before you start: Brevo
New members prove their email with a one-time code, which [Brevo](https://www.brevo.com) sends.

1. Create a Brevo account. Brevo has to approve it before it can send.
2. Add and verify a sender address. An address at the college's own domain, with that domain authenticated in Brevo, is least likely to land in spam.
3. Create an API key. Treat it like a password: enter it only in Render, never in the code or a chat.

The free plan sends 300 emails a day (checked December 2026). Each sign-up or password reset uses at least one, so invite a large college over several days or use a paid plan.

## Steps
1. Push this code, including `render.yaml`, to GitHub.
2. Create an account on render.com and connect the GitHub account that can open the repository.
3. In Render, choose **New > Blueprint** and pick the repository.
4. Fill in what it asks for:
   - `TEACHER_CODE`: a staff code that is hard to guess, at least 12 characters. Give it to teachers only.
   - `BREVO_API_KEY`: the key from Brevo.
   - `MAIL_FROM`: the sender address you verified in Brevo.
5. Check the price, then apply. When the deploy finishes, open the `https://….onrender.com` address it shows.
6. On a phone, open that address, allow location, and sign up with a real email to check that the code arrives.

If codes do not arrive, look at the service's Logs in Render, where Brevo's answer is shown. If Brevo restricts API keys by IP address, allow Render's addresses there.

## Afterwards
- **Updates:** every push to the main branch redeploys. The app is offline for a few seconds while it restarts.
- **College emails only:** any email can join for now. To limit it to `@gniot.net.in`, add `COLLEGE_EMAIL_ONLY` = `1` under Environment.
- **Staff code:** to change it, edit `TEACHER_CODE` under Environment. Existing teacher accounts keep working.
- **Backups:** Render takes a snapshot of the disk every day. Restoring one brings back the whole disk as it was then.
- **One copy only:** do not scale to more than one instance. The database is a file on a single disk.

## Another host
Any host works if it runs Node 22.13+, gives https, and keeps a disk. Build with `npm ci --include=dev && npm run build`, start with `node server/index.mjs`, and set `DATA_DIR` (a folder on the disk), `TEACHER_CODE`, `BREVO_API_KEY` and `MAIL_FROM`. `PORT` is read from the environment. The https proxy must send `X-Forwarded-Proto` and keep the original `Host` header.
