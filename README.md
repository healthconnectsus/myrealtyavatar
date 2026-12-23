# MyRealtyAvatar

Demo site for myrealtyavatar.com: a real estate advisor avatar that helps buyers and sellers decide. Visitors open a demo home without an account.

- **Talk**: Nina, Mateo, Amara or Aiko answer common questions out loud. Answers are prepared in advance (`src/lib/expert.ts`, `src/lib/advisors.ts`); no live AI is called.
- **Notes**: voice or typed notes, private until shared.
- **Photos**: sorted by room, resized in the browser, camera data removed.
- **Team**: an invitation link or QR code. Shared items appear for everyone within a few seconds.
- **Value**: what renovation costs and what it adds at resale.
- **Present**: a five-slide seller presentation that the advisor can present, with a public link and print to PDF.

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
- **Tests**: `npm run test:security` attacks a local copy (`BASE_URL`, default http://localhost:3000). Don't run it against the live site.
- **Firewall** rules are in Vercel, under the project's Firewall tab.
- Report a problem through the contact page. Don't open a public issue for it.
