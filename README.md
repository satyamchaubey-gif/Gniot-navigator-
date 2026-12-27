# GNIOT Navigator

Walking directions around the GNIOT campus, plus a place for teachers and students to reach each other.

## Map
- Search for a place, block or room. Small typos are corrected.
- Walking routes follow real campus and public roads from OpenStreetMap.
- Live GPS guidance with the next turn, distance left, automatic rerouting and arrival.
- Share a link that opens a place directly: `/?place=shriram-library`.

## Connect
- Teachers and students sign in with their verified college email and a password, and can reset the password by email.
- A short chat asks teachers for their years, building, room and subject, and students for their year and course. Physics/Chemistry group is asked only for first year.
- Direct messages, and notices, questions or tasks to a year, course or first-year group.
- **Locate** on a teacher opens directions to their room.

## Run it
Needs Node 22.13 or newer.

```bash
npm install
npm run build
npm start          # http://localhost:8787
```

For development, run `npm run server` and `npm run dev` in two terminals and open http://localhost:3000.
Run the server tests with `npm test`.

### Staff code
Teachers need a staff code to register. One is created on first start in `server/data/teacher-code.txt`, or set your own with the `TEACHER_CODE` environment variable.

### College email
For testing, `ALLOW_ANY_EMAIL=1` lets any address join; remove it before launch, and those accounts can no longer log in once signed out. Otherwise only addresses ending in `@gniot.net.in` can join, and each one is checked with a one-time code sent through Brevo. Copy `.env.example` to `.env`, fill in the Brevo key and sender address, and send yourself a sample:

```bash
npm run mail:test -- you@example.com
```

To try the app on your own computer without Brevo, print the codes in the terminal instead:

```bash
MAIL_TO_CONSOLE=1 npm start
```

### Hosting
See [DEPLOY.md](DEPLOY.md). Connect needs the Node server and a disk, so a static host such as Netlify can only serve the map.

## Known limits
- Only the Exit Gate, East Gate and metro station positions come from OpenStreetMap. Every other pin is marked "Approximate position" until someone checks it on campus (open a place, press the pencil, then "Use my current position").
- Place corrections are saved on one device. Use Export JSON to share them.

Map data © OpenStreetMap contributors (ODbL). Imagery © Esri, Maxar, Earthstar Geographics.

## Guide, notifications and offline use

- **Guide tab:** events (teachers add them), help desk (students ask, any teacher answers), faculty guide, and hostel information. Phone numbers and hostel details live in `src/data/campusInfo.ts`; update them there.
- **Notifications:** each person turns them on per device in Guide > Events. Needs https (or localhost). On iPhone the app must first be added to the home screen. The signing key is `push-key.json` in the data folder: keep it, or everyone has to turn notifications on again.
- **Offline:** after one visit the app opens without internet, with the last saved messages list, notices, events and faculty. Only map areas already viewed keep their full picture; elsewhere simple road lines show. Works in the built app, not in `npm run dev`.
