# Castle Wars

A medieval strategy game for the browser. You raise a keep, spend gold, food, wood, stone, hero XP, and shards on purpose, train companies, forge heroes, and fight live sieges where the moment you unleash a hero changes the field.

Castle Wars is server-authoritative. The browser may animate a battle, but it cannot grant itself resources, tickets, or a win. Every upgrade, summon, timer, and reward is written by a small Node API. Battles are a seeded simulation: the phone plays them smoothly, and the server replays the same seed plus the ability casts it actually accepted.

Accounts are email/password or a guest. Guests can bind an email later from Oaths. Nothing in the game is sold for real money. Tickets come from the shrine, the daily oath, and battles.

## Play locally

Requirements: Node.js 22 or newer, and Java 21 or newer (the Firestore emulator needs it). No Firebase account is required.

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:43123](http://localhost:43123). `npm run dev` starts the Auth and Firestore emulators for the demo project `demo-castle-wars`, the Node API on port 8787 pointed at those emulators, and the Vite client. The first launch downloads the Firestore emulator. No Cloud Functions and no service account are required locally.

Sign in as a guest, or found a named castle with an email and password. Eight house castles are seeded on the first sign-in so raids work with a single player.

## Tests

```bash
npm test
```

Vitest covers:

- published summon odds (80 / 17 / 3) and the pity rule that forces a Legendary on pull 30
- rising costs for buildings, troop tiers, hero levels, and star ascensions, including gold, food, wood, stone, hero XP, and shards
- the choice at the start: a new castle can afford a hall upgrade or a tier drill, not both
- the legendary balancer: power budget, stat caps, ability bounds, near-duplicate abilities, garbage AI output, and the rule-based fallback
- deterministic siege resolution, wall advantage, timed abilities, loot, and casualties

## Kingdoms

Every castle belongs to one state. A state holds at most 1,000 castles. That cap lives in `realmConfig/live` and can be changed without a code edit. A new player joins the newest state that still has room. When that state fills, the next signup opens the following state.

Each kingdom is stored under `states/{stateId}/...` (castles, public banners, local battles). A shared directory (`realmDirectory`, `playerDirectory`, `realmConfig`, `warBattles`, `warWeeks`) is the only layer that knows every kingdom. That split is what lets a full kingdom move to another Firebase project or region later without mixing its castles into someone else's database.

Players raid inside their own kingdom any day. From Friday 18:00 UTC for 48 hours, the weekend war opens and marches into other kingdoms are allowed. The API checks that window with its own clock. A successful plunder adds points to a sharded weekly score for the attacking kingdom, and the raider still takes home the usual loot plus a few extra shards.

## Art

City, realm, and battle scenes are drawn with PixiJS from the approved painted plates, at retina size. The keep has five painted stages between levels 1 and 25. Other halls swap to a larger painting as they climb. Soldiers, portraits, and those hall stages are original paintings in the same style. Nothing is taken from a commercial game.

Sound cues and the two music loops were written for Castle Wars and are dedicated to the public domain (CC0). No commercial audio pack is included. The first tap unlocks audio, which is what iPhone Safari requires, and the header can mute everything.

A castle and a legion can later wear a cosmetic skin. The save already stores `cosmetics.castleSkinId` and `cosmetics.legionSkinId`, and a battle snapshot carries the legion id. Empty means the default painting. Those ids never change stats.

## Progression

The keep climbs from 1 to 25. Every step spends gold, food, wood, and stone, and the cost and the wait both rise. No other hall can be raised above the keep.

Swordsmen, archers, knights, and rams have five tiers. Tier 1 is open at the start. Tier 2 needs keep 5, tier 3 keep 10, tier 4 keep 15, and tier 5 keep 20. The matching hall must also be high enough: barracks for swordsmen, the archery range for archers, the stables for knights, and the walls for rams. Tier 3, for example, needs that hall at level 3. Higher tiers hit harder and cost more to train. The hall sheet shows every tier, including the ones still locked and the exact requirement.

You can march spare companies to another castle in your kingdom. They walk the road, then stand in that yard and fight if it is attacked. The host can send them home. How many can stay is `keep level × 20`.

## How a turn is trusted

One HTTP route, `POST /api/game`, is the only writer. The client sends a Firebase ID token on every order. The API verifies it, then reads and writes with the Admin SDK. The browser reads its own private castle and the public banners of everyone else. Security rules reject every client write.

`GET /health` is the only route that does not require a token. Render uses it as the health check. A browser preflight (`OPTIONS`) is also unanswered by the game, because the browser sends it before the token.

Timers are timestamps. The API applies them when you next sync, using its own clock. Production between two upgrades is split at the moment the hall actually finishes, then capped by the keep.

A siege stores a seed, a frozen snapshot of both sides, and ability casts. The cast is accepted only if the server's clock is within four seconds of the tick you claim, and only if that hero could legally fire then. Rewards are whatever the replay decides.

## Legendary heroes

A Legendary pull does not invent the hero on the spot. The shrine holds the pull until you describe who you want, or you leave the words blank and let fate name them.

If `GEMINI_API_KEY` is set on the API, it asks Gemini 2.5 Flash to turn that description into a hero. If the key is missing, the call fails, or the model returns junk, a rule-based generator writes the hero from the words you used. Either way the balancer is the final gate:

- a published power score and a Legendary budget of 186–210 at level 1, one star
- caps on attack, defense, health, army boost, damage, cooldown, duration, and bonus
- near-duplicate abilities are shifted so they are not a copy of a hero that already exists
- Rare and Epic pulls are procedural and sit in lower, non-overlapping budgets

Leveling and stars then spend hero XP, shards, and the castle's stores, so a fresh Legendary is not the end of the road.

## Data, written so it does not hotspot

| Path | Who can read | Purpose |
| --- | --- | --- |
| `privatePlayers/{uid}` | that player | castle, stores, timers, pity, oaths |
| `privatePlayers/{uid}/heroes/{id}` | that player | the hall |
| `publicPlayers/{uid}` | any signed-in player | leaderboard and raid list |
| `battles/{id}` | the attacker or the defender | seed, snapshot, casts, result |
| `abilityIndex/{type_shard}` | nobody but the API | legendary signatures, 10 shards per ability type |
| `counters/{kind_shard}` | any signed-in player | 20 shards, incremented at random |
| `usernames/{slug}` and `world/config` | nobody but the API | names, one-time bot seed |

The leaderboard is `orderBy trophies` with a page size of 20 and a cursor. Raids are `orderBy power`. No global document is updated when someone wins a fight. Bot castles are ordinary player documents with `isBot: true`.

## Free to run, and when a bill starts

Local play is free. A public deploy stays on the Firebase **Spark** plan (no card) plus Render's **free** web service. Cloud Functions are not used, because they require the Blaze plan.

**Spark (no payment method)**, per project, from [Firebase pricing](https://firebase.google.com/pricing):

- Authentication for email/password and anonymous sign-in
- Cloud Firestore Standard: 1 GiB stored, 50,000 reads/day, 20,000 writes/day, 20,000 deletes/day, 10 GiB/month egress
- Hosting: 10 GB stored, 360 MB/day transfer, the site `castle-wars-dtc.web.app`, and SSL

**Render free web** spins the API down after about 15 minutes without a request. The next visit shows "Waking the realm…" and retries until the process answers. There is no disk and no second instance. Confirm the current free limits on [Render's free plan page](https://render.com/docs/free) before you rely on them.

A Gemini key from [Google AI Studio](https://aistudio.google.com/apikey) has its own free tier. Leave billing off on that key. With no key, forges still work through the rule-based generator.

The free quotas cannot serve thousands of daily players. A busy session is on the order of a few dozen reads and a handful of writes. Past roughly a few hundred active players a day you leave the Firestore free quota. Do not attach a billing account if the point is to stay at zero cost.

## Deploy from your machine

Nothing in this repo has been deployed. The Firebase project id is `castle-wars-dtc`. Hosting will be `https://castle-wars-dtc.web.app`. The API blueprint is `render.yaml` (service name `castle-wars-api`).

### Build

Copy `client/.env.production.example` to `client/.env.production` first. A production build refuses to run without `VITE_USE_EMULATORS=false`, a project id, and an API URL. From the repo root, with Node.js 22:

```bash
npm ci
npm test
npm run build
```

`npm run build` writes:

- `server/lib/main.js` — the API bundle Render starts
- `client/dist` — the Firebase Hosting folder
- `client/dist/castle-wars.apk` when `release/castle-wars.apk` exists, so Hosting serves it at `/castle-wars.apk`

### Where each value goes

| Value | Where | Secret? |
| --- | --- | --- |
| `VITE_USE_EMULATORS=false` | `client/.env.production` (or the shell) before `npm run build` | No |
| `VITE_FIREBASE_API_KEY` | same | No. Public web config. |
| `VITE_FIREBASE_AUTH_DOMAIN=castle-wars-dtc.firebaseapp.com` | same | No |
| `VITE_FIREBASE_PROJECT_ID=castle-wars-dtc` | same | No |
| `VITE_FIREBASE_APP_ID` | same | No. Public web config. |
| `VITE_API_BASE_URL` | same. Use the `onrender.com` URL Render shows after the service exists. The placeholder is `https://castle-wars-api.onrender.com`. | No |
| `FIREBASE_SERVICE_ACCOUNT` | Render env var only. The whole JSON key, one value. | Yes. Never commit it. |
| `GEMINI_API_KEY` | Render env var. Optional. | Yes. |
| `NODE_VERSION=22` | Already in `render.yaml`. | No |
| `CORS_ORIGINS` | Already in `render.yaml` for the two Firebase hosts. Add more only if you use another origin. | No |

Copy `client/.env.production.example` to `client/.env.production` and replace the two `REPLACE_WITH_…` lines. Vite bakes those values into the hosting build. Changing them later means building and deploying Hosting again.

Local play ignores that file. `client/.env.development` keeps `VITE_USE_EMULATORS=true` and talks to `http://127.0.0.1:8787`.

### Render

1. Push this repo to the Git host Render can read (GitHub, GitLab, or Bitbucket).
2. Open `https://dashboard.render.com/blueprint/new?repo=<YOUR_HTTPS_REPO_URL>` and apply `render.yaml`. The service is the free plan, region Oregon, health check `GET /health`. Auto-deploy is off, so a later commit does not ship until you press Manual Deploy.
3. In the service Environment tab, set `FIREBASE_SERVICE_ACCOUNT` to the JSON from the console step below. Optionally set `GEMINI_API_KEY`.
4. Manual Deploy. When it is live, copy the `onrender.com` URL into `VITE_API_BASE_URL` and rebuild the client.

Do not set `PORT`. Render sets it, and the process listens on `0.0.0.0:$PORT`.

### Firebase

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use castle-wars-dtc
npm run build
npx -y firebase-tools@latest deploy --only firestore,hosting --project castle-wars-dtc
```

That publishes rules, indexes, and `client/dist`. There is no functions deploy. `firebase.json` does not declare Cloud Functions.

After Hosting is up, `https://castle-wars-dtc.web.app/castle-wars.apk` downloads the APK if `release/castle-wars.apk` was present at build time.

### Console steps the CLI cannot finish for you

Do these in the Firebase console while the project stays on Spark. Do not upgrade to Blaze and do not add a card.

1. **Anonymous** and **Email/Password** sign-in. Authentication → Sign-in method. The CLI cannot enable these providers on Spark from this repo.
2. **Firestore database location.** If `(default)` does not exist yet, create a **Standard** (Native) database and pick the location. The location cannot be changed later. The CLI create command is `npx -y firebase-tools@latest firestore:databases:create "(default)" --edition="standard" --location="nam5" --project castle-wars-dtc`, but a project with no database often rejects it until the console has created the first one. Do not choose Enterprise edition.
3. **Web app config.** Project settings → Your apps → Add web app, if one is not there. Copy `apiKey` and `appId` into `client/.env.production`. `npx -y firebase-tools@latest apps:sdkconfig web` can print them after the app exists, but creating the first web app is a console step when the CLI is not logged into the project.
4. **Authorized domains.** Authentication → Settings → Authorized domains must include `castle-wars-dtc.web.app` and `castle-wars-dtc.firebaseapp.com`. `localhost` is there by default.
5. **Service account key.** Project settings → Service accounts → Generate new private key. That downloads a JSON file. Paste its contents into the Render env var `FIREBASE_SERVICE_ACCOUNT`. The CLI cannot download a new key without extra organization policy, and the key must not be committed. The API uses that identity for every Firestore write. Rules still deny all client writes.

The prototype security rules deny every client write and allow signed-in reads of public banners, your own castle, and battles you are in. Read `firestore.rules` before you invite strangers. They are a starting point, not a finished audit.

## Install on a phone

The same web client is wrapped with Capacitor. The browser build stays a PWA (`manifest.webmanifest`, plus a service worker that caches the shell, paintings, and sounds after the first visit). The native projects live in `client/android` and `client/ios`.

The release package is signed with `client/android/app/castle-wars-test.keystore` (alias `castlewars`, password `castle-wars-test`). That key is only for sideload testing. Create your own upload key before a Play Store release, and do not ship this test keystore to production.

To put the testing APK on an Android phone: copy `app-release.apk` to the phone, open it, and allow installs from that source when Android asks. If a later build is signed with a different key, uninstall the old copy first. The APK checked into `release/castle-wars.apk` was built with the placeholders in `client/.env.production.example` (`VITE_USE_EMULATORS=false`, project `castle-wars-dtc`, API `https://castle-wars-api.onrender.com`, and `REPLACE_WITH_WEB_API_KEY` / `REPLACE_WITH_WEB_APP_ID`). It opens the gate and cannot sign in until you rebuild it with the real web config and the live Render URL:

```bash
cd client
npm run build
npx cap sync android
cd android
export ANDROID_HOME="$HOME/android-sdk"
./gradlew assembleRelease
cp app/build/outputs/apk/release/app-release.apk ../../../release/castle-wars.apk
cd ../../..
npm run build
```

Then deploy Hosting again so `/castle-wars.apk` is the new file.

The Android back button closes an open hall sheet, then steps back through the pages, and leaves the app from the city. Portrait and landscape are both allowed. The status bar overlays the web view, and the first tap unlocks music the same way Safari does.

iOS signing cannot be done on this machine. On a Mac with Xcode and an Apple Developer account:

1. Install Xcode and open `client/ios/App/App.xcodeproj`.
2. From `client`, run `npm run build` with the production Firebase variables, then `npx cap sync ios`.
3. In Xcode, select the App target, set your Team, and let Xcode manage signing. The bundle id is `co.dailytrend.castlewars`.
4. Choose Product, Archive, then Distribute App, TestFlight. Add yourself as an internal tester.

## What is in this build

- Guest and email accounts, with a banner name you can change from the gear
- Halls the game uses: keep (to level 25), walls, barracks, archery range, stables, gold mine, farm, lumber mill, quarry, and the hero shrine
- Real-time production, storehouse caps, and one mason. A hall cannot rise above the keep
- Four companies with tiers T1–T5, gated by keep level and the matching hall
- Hero levels, six stars, and a commander who changes the army
- Summons at 80/17/3 with pity at 30, and a Legendary forge
- Three campaign chapters, twelve stages
- Live sieges with a timed hero ability, raids, trophies, and a paginated leaderboard
- Daily oaths and achievements
- Eight house castles, and reinforcements that march to another castle in the kingdom
- Layouts for a phone in portrait and landscape and a wide desktop, with 44px targets
- Original music and cues, with a mute control, plus an installable Android build and an iOS project

## What is next before a wide public launch

- A painted portrait that matches a forged Legendary's own description. Rare, Epic, and Legendary reveals already use original portraits.
- More chapters, seasons, and a reason to come back after chapter III
- App Check, stricter per-player rate limits, and a review of the rules by a second person
- A cleanup policy and a load test against the free-quota ceiling before you announce it
- Push notifications when a mason or a company finishes
- Account deletion, email verification, and a public privacy note
- Alliance play and replays other people can watch

The combat numbers, drop rates, and costs live in `shared/src` so they can be tuned without touching the client or the API separately.
