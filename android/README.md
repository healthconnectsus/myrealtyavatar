# MyRealtyAvatar for Android

The website's advisors on a phone: they talk, and the phone adds what a browser can't do as well. Kotlin and Jetpack Compose, Android 8 and newer.

| Screen | What it does | Where |
| --- | --- | --- |
| Ask | Talk or type to Nina, Mateo, Amara or Aiko. Prepared answers come with the figures for the person's own home and work offline; other questions go to the live persona | `AskScreen.kt`, `Stage.kt`, `Expert.kt`, `assets/stage` |
| Tour | The voice runs while photos are taken. It plays back as one film, which can be sent as a video | `CaptureScreen.kt`, `StoryScreen.kt`, `Film.kt` |
| Sun finder | The sun's path over the live camera, and the hours of direct sun through a window | `Sun.kt`, `SunScreen.kt` |
| Decide | The price where the answer turns, payment, rent or buy, the market, and the scale: two advisors argue both sides | `DecideScreen.kt`, `Numbers.kt` |
| Loudness | Fifteen seconds of listening give the room's level in decibels. Nothing is recorded | `Sound.kt`, `QuietScreen.kt` |
| Side by side | Several homes on the same figures, each with its own photos and loudness | `CompareScreen.kt`, `Desk.kt` |
| Home brief | A two-page PDF of the home: figures, market, photos. Made on the phone | `Brief.kt` |
| Rate alert | A notification when the weekly rate moves, in dollars a month for the home. Off until asked for | `RateWatch.kt` |
| Team | A shared home on the website. People who are invited need only a browser | `Team.kt`, `TeamScreen.kt` |
| Widget and shortcuts | This week's rate on the home screen; hold the icon for tour, voice note and sun finder | `RateWidget.kt` |

## Build

```
./gradlew :app:testDebugUnitTest :app:assembleDebug
./gradlew :app:assembleDebug -Psite=http://10.0.2.2:3000   # against a local copy of the website, from an emulator
./gradlew :app:connectedDebugAndroidTest -Psite=http://10.0.2.2:3000   # makes a film; shares with the local website
MRA_KEYSTORE=… MRA_KEYSTORE_PASSWORD=… ./gradlew :app:assembleRelease
```

R8 shrinks and renames the release build (`proguard-rules.pro`). Data classes extend `Plain`, and local functions are passed as lambdas (`{ open(it) }`, not `::open`), because Kotlin otherwise writes the original names into the app as text. Keep each release's `app/build/outputs/mapping/release/mapping.txt`: a crash report can't be read without it. Never commit it.

The signing key is not in this repository. An app signed with another key can't update an installed one.

## Good to know

- Faces, voices, pictures and market history are copied from `public/` and `src/lib/market-snapshot.json` at build time, so there is one copy of each. Spoken lines are in `assets/lines.json` and must match the recordings.
- `Numbers.kt` repeats the arithmetic of `src/lib/money.ts`, `market.ts` and `decide.ts`; `Expert.kt` repeats `expert.ts`. Change both. `NumbersTest` holds figures worked out with the website's code.
- The advisor's page is served from inside the app under `app.myrealtyavatar.com`. Live answers depend on that address being allowed by the My Avatar and Me kit.
- The app uses the website's own API (`/api/home`, `/api/photos`, `/api/notes`, `/api/join`, `/api/market`, `/api/voice/{advisor}/{line}`). A bot check on `/api` in Vercel's firewall would lock the app out.
- The voice comes from `/api/voice`, which keeps the secret key on the server. Without it (or with no network) the recordings inside the app are played.
- Tours, notes and photos stay on the phone until somebody shares them. Photos are written again without place or camera details. Backups are off.
- Loudness follows Android's rule for microphones (90 dB gives an average sample of 2500). Phones differ by a few decibels, and the screens say so.
- A tour, photo or loudness reading belongs to the home that was in question when it was made (`Moment.place`, `Reading.place`).
