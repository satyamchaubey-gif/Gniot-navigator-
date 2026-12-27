# Putting GNIOT Navigator online

The app is set up for [Render](https://render.com) through `render.yaml`, with its data in [Supabase](https://supabase.com). Render gives it an https address, which phones need for live GPS.

**Cost (checked December 2026):** both have free plans that are enough to start.
- Render's free service sleeps after 15 minutes without visitors. The next visit takes about a minute, and event reminders are not sent while it sleeps.
- Render's free disk is erased at every restart. That is why the data must be in Supabase.
- Supabase's free project holds 500 MB. It pauses after about a week with little activity; restore it from the Supabase dashboard. The free plan has no automatic backups.

## Before you start: Supabase
1. Create a project on supabase.com. Choose the **Singapore** region, and a database password made of letters and numbers only. Save it.
2. Open **Connect** at the top of the project, choose **Session pooler**, and copy the address (port 5432). The other two kinds do not work here.
3. Replace `[YOUR-PASSWORD]` in it with the database password. This is `DATABASE_URL`. Enter it only in Render, never in the code or a chat.

The app creates its own tables on first start, in a private schema called `gniot` that Supabase's public web API does not serve.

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
   - `DATABASE_URL`: the Supabase Session pooler address, with the password in it.
   - `TEACHER_CODE`: a staff code that is hard to guess, at least 12 characters. Give it to teachers only.
   - `BREVO_API_KEY`: the key from Brevo.
   - `MAIL_FROM`: the sender address you verified in Brevo.
5. Apply. When the deploy finishes, check that Logs say `Data is saved in Supabase.`, then open the `https://….onrender.com` address it shows.
6. On a phone, open that address, allow location, and sign up with a real email to check that the code arrives.

If codes do not arrive, look at the service's Logs in Render, where Brevo's answer is shown. If Brevo restricts API keys by IP address, allow Render's addresses there.

## Afterwards
- **Updates:** every push to the main branch redeploys. The app is offline for a few seconds while it restarts.
- **College emails only:** any email can join for now. To limit it to `@gniot.net.in`, add `COLLEGE_EMAIL_ONLY` = `1` under Environment.
- **Staff code:** to change it, edit `TEACHER_CODE` under Environment. Existing teacher accounts keep working.
- **Backups:** the free Supabase plan has none. Save a copy now and then with `pg_dump`, or use a paid plan once people depend on the app.
- **One copy only:** do not scale to more than one instance. Live updates are sent from one server's memory.

## Another host
Any host works if it runs Node 22.13+, and gives https. Build with `npm ci --include=dev && npm run build`, start with `node server/index.mjs`, and set `DATABASE_URL` (any Postgres) or `DATA_DIR` (a folder on a permanent disk), then `TEACHER_CODE`, `BREVO_API_KEY` and `MAIL_FROM`. `PORT` is read from the environment. The https proxy must send `X-Forwarded-Proto` and keep the original `Host` header.
