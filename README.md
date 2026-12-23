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
- Accounts are made by invitation only: the super admin opens agencies, an agency invites its agents and clients. No email is sent; the person who invites gets a one-time link to pass on.
- Make the first super admin with `node --env-file=.env.local scripts/invite-super.mjs https://www.myrealtyavatar.com` and open the link it prints.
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
- Market figures (`src/lib/market.ts`, `src/lib/market-data.ts`, `/api/market?area=`) come from FRED's public CSV files and are cached for 12 hours: Realtor.com, Freddie Mac, FHFA and BLS series for 32 metro areas and the country. Several are marked "Copyrighted: Citation Required", so keep the credits on the page, and get permission before a commercial launch. If FRED doesn't answer, `src/lib/market-snapshot.json` is used and the page says so; refresh it with `node scripts/market-snapshot.mjs`.
- The three sales near the sample home are made up and labelled. Real sales need a paid or licensed source.
- Limits: 20 new homes an hour per address, 25 MB per home (`src/lib/home.ts`).
- Renovation figures are national averages from the 2025 Cost vs. Value report (`src/lib/money.ts`). Update them by hand.
- The sample home, teammates, price and photos are invented.
- The advisors' faces, player and voices come from the My Avatar and Me project.
