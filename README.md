# MyRealtyAvatar

Demo site for myrealtyavatar.com: a real estate advisor avatar that helps buyers and sellers decide. Visitors open a demo home without an account.

- **Talk**: Nina, Mateo, Amara or Aiko answer common questions out loud. Answers are prepared in advance (`src/lib/expert.ts`, `src/lib/advisors.ts`); no live AI is called.
- **Notes**: voice or typed notes, private until shared.
- **Photos**: sorted by room, resized in the browser, camera data removed.
- **Team**: an invitation link or QR code. Shared items appear for everyone within a few seconds.
- **Value**: what renovation costs and what it adds at resale.
- **Present**: a five-slide seller presentation that the advisor can present, with a public link and print to PDF.

## Dashboards

| Address | For | What it does |
| --- | --- | --- |
| `/dashboard` | A buyer or seller | Their line, the market, homes side by side, payment or take-home, the steps to a decision |
| `/admin` | An agency's admin and agents | Morning round, client board, tasks, what clients shared, team, choice of advisor |
| `/super` | The platform's owner | Agencies, users, inquiries from `/contact`, analytics, advisors on offer, system |

- **The line** (`src/lib/decision.ts`) is the price where a client's answer turns from no to yes. It is plain arithmetic, shown in full: what they can pay a month (or need to take home), and what comparable homes ask. The client sends it to the agency, the agency sends back a new price, and the client answers. The agency sees the line, never the limit or the wish list behind it.
- `/signin` also opens a **sample** of each dashboard. A visitor gets their own copy with invented people (`src/lib/sandbox.ts`), deleted when they leave or after 14 days. Real and sample rows share the tables and are kept apart by `sandbox_id`.
- Accounts are made by invitation only: the super admin opens agencies, an agency invites its agents and clients. They get an email with a one-time link, and the person who invites sees the link too.
- Make the first super admin with `node --env-file=.env.local scripts/invite-super.mjs https://www.myrealtyavatar.com` and open the link it prints.
- The owner of a home who is signed in can also invite teammates by email from the **Team** tab (`src/lib/team-invite.ts`). The link opens `/register`, where the person makes an account, or signs in, and is on the team. An account has one home: an empty one gives way, one that was used does not.
- Emails go through Resend (`src/lib/mail.ts`). It needs `RESEND_API_KEY` and a verified sending domain. Without them the dashboards show the link to pass on by hand.
- Reads and changes, with their permission checks, are in `src/lib/desk.ts`.

## Run it

```
npm install
vercel env pull .env.local   # DATABASE_URL, see .env.example
node --env-file=.env.local scripts/migrate.mjs
npm run dev
```

Next.js on Vercel, Postgres on Neon. `npm run build` applies new files in `migrations/` first. Preview and production share one database.

## Good to know

- A demo home is found by a random key in a cookie; the database keeps only its hash. Homes expire after 14 days and expired ones are removed when somebody opens a new home.
- Market figures (`src/lib/market.ts`, `src/lib/market-data.ts`, `/api/market?area=`): history to November 2026 is in `src/lib/market-snapshot.json` (from FRED). Newer points are read from Realtor.com, Freddie Mac, FHFA and BLS at most twice a day and kept in `market_point`. FRED itself refuses Vercel's servers. The Realtor.com and Freddie Mac figures are copyrighted and need their credit on the page; get permission before a commercial launch.
- The three sales near the sample home are made up and labelled. Real sales need a paid or licensed source.
- Advisors (`src/lib/avatar.ts`, `src/components/stage.tsx`): the official player from My Avatar and Me, with the kit id in `avatar.ts`. The kit has to list every address the site runs on; on other addresses the site falls back to its own copy in `public/avatar`. Questions typed on the front page go to the `real-estate-advisor` persona and are answered aloud.
- Voices (`src/lib/voice.ts`, `/api/voice/ADVISOR/LINE`): this site's server asks My Avatar and Me for each prepared line with `MYAVATAR_API_KEY`, a secret key whose kit has to include Nina, Mateo, Amara and Aiko. Each line is made once and kept. Without the key, or when a call fails, the recording in `public/voices` plays.
- Greeting (`src/lib/greet.ts`, `src/components/greeter.tsx`): the front page asks buying or selling, where, how much and what matters, then answers from the market figures. The answers stay in the visitor's browser until they walk in; then they fill the demo home, unless the visitor already filled in a home of their own.
- Decision walk (`/decide`, `src/lib/decide.ts`, `src/components/decide.tsx`, `/api/decision`): rooms, both sides, years, answer. A person gets other people's answers only after finishing their own. "Tell me when" lines are checked by the daily job and when the price changes (`src/lib/watch.ts`).
- Limits: 20 new homes an hour per address, 25 MB and 400 items per home (`src/lib/home.ts`); changes, joins and uploads per address (`src/lib/guard.ts`).
- Renovation figures are national averages from the 2025 Cost vs. Value report (`src/lib/money.ts`). Update them by hand.
- The sample home, teammates, price and photos are invented.
- The advisors' faces, player and voices come from the My Avatar and Me project.

## Security

- **Pages** load nothing from other sites. The list is in `src/lib/policy.ts`; a new outside service must be added there. Pages with visitors' own content use a stricter version (`src/proxy.ts`): add new ones, such as dashboards, to its `matcher` and call `await connection()` in the page.
- **API routes** that change something call `ownPage()` first, then `requireMe()`, and read input with `readBody()` or `readForm()` and `text()`.
- **Database** tables have row level security on, so only the site's own role can read them. `scripts/migrate.mjs` turns it on for new tables at every build.
- **Tests**: `npm run test:security` attacks a local copy (`BASE_URL`, default http://localhost:3000). Don't run it against the live site. `npm run test:invites` plays an invitation from the email to the team against a pretend Resend; see the top of `scripts/invites.test.mjs`.
- **Firewall** rules are in Vercel, under the project's Firewall tab.
- Report a problem through the contact page. Don't open a public issue for it.
