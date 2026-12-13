# Launch Angry Words

The game runs on Next.js. Vercel deploys the files in GitHub, so a game that works on localhost can still be missing features online until the local files have been pushed.

## 1. Send the game to GitHub

From the AngryWords project folder, check that the remote is [DynamicCodes999/angry-words](https://github.com/DynamicCodes999/angry-words) and you're on the branch you intend to publish. If Vercel already builds from `main`, pushing there can put the update live immediately. Set up step 2 first in that case.

```sh
cd /Users/dynamic/Documents/AngryWords
git status --short --branch
npm test && npm run build
```

If both checks passed and the branch is `main`, stage the game, tests, guides and social assets.

```sh
git add app components lib scripts social test db public/firebase-messaging-sw.js vercel.json proxy.ts next.config.ts package.json package-lock.json .env.example README.md LAUNCH.md ACCOUNTS.md
git diff --cached --stat
git diff --cached --check
```

Review the staged files before committing. Keep actual credentials out of Git. The example file contains names and placeholders only. If the list looks right and the last check printed nothing, publish with the following commands.

```sh
git commit -m "Connect Firebase, Neon accounts, opt-in reminders and Stripe Checkout" && git push origin main
```

## 2. Connect Vercel

1. Open [New Project](https://vercel.com/new) and import the GitHub repository. Keep the project root at the repository root and use the Next.js defaults. Node 24 works with the TypeScript tests. [Vercel's Git guide](https://vercel.com/docs/git) explains the preview and production branches.
2. In Environment Variables, add `SESSION_SECRET`. Generate it once on your own machine with `openssl rand -hex 32`. Keep it private and stable across production builds. Changing it invalidates saved games and changes the daily shuffle. Use a different value for Preview.
3. Connect [Upstash Redis through Vercel Marketplace](https://vercel.com/marketplace/upstash) for Hot Head and the leaderboard. The app accepts `UPSTASH_REDIS_REST_URL` plus `UPSTASH_REDIS_REST_TOKEN`, or `KV_REST_API_URL` plus `KV_REST_API_TOKEN`. Use the writable REST credentials. Daily works without Redis. Local development uses an in-memory room store.
4. Deploy or redeploy after connecting storage or changing variables. Vercel offers [Redis integrations](https://vercel.com/docs/redis) and [Next.js deployment defaults](https://vercel.com/docs/frameworks/full-stack/nextjs).
5. On the HTTPS deployment, play a Daily guess and reload it. In two separate browser tabs, create a Hot Head room, join with its code, pass a word and verify that both tabs change turns. Check a completed Daily for the leaderboard.

To enable accounts and the admin dashboard, follow [Google, Firebase and Neon setup](ACCOUNTS.md). Run the three SQL migrations on the new Angry Words database before enabling sign-in.

## 3. Set up privacy

1. In the Vercel project’s **Environment Variables**, add `PRIVACY_OPERATOR` with the public name of the person or organization operating the game. Set `PRIVACY_CONTACT_EMAIL` to a mailbox you monitor. These appear publicly on `/privacy`. An empty or invalid email hides the link. The fallback name is Angry Words.
2. Redeploy, visit `/privacy` on the live domain and check both fields, the mail link, providers, data uses, retention and legal bases. Confirm the notice fits your audience and any other services enabled in the hosting dashboard before launch. Update the effective date and version the choices key if purposes change.
3. Try a fresh browser. The Daily menu and Hot Head should open without a popup. Game cookies and a per-tab room reference let players resume. Local stats and player saves start off. Use the **Settings** gear to opt into each save separately. The **Privacy settings** link opens the same controls. Turning a save off clears that copy from local storage. Earlier local saves remain untouched until the player opts in or clears site data.
4. Check **Privacy settings** in another tab. Choices apply across tabs on the same origin and expire independently after 180 days. A player can refuse ads and still save a streak. The ad invitation appears only on an eligible Daily menu when serving is enabled. When configured, Google Analytics has a separate opt-in on the solo page.

## 4. Prepare ads with serving off

[Vercel classifies advertising as commercial use](https://vercel.com/docs/limits/fair-use-guidelines). Use a commercial plan such as Pro before monetizing. Keep the game ad-free on Hobby.

1. Add your public domain to AdSense. Set `NEXT_PUBLIC_ADSENSE_CLIENT` to your publisher ID in the form `ca-pub-` followed by 16 digits. Leave `ADSENSE_ENABLED=false` during verification. Redeploy and check the account meta tag and `/ads.txt` on the public domain.
2. Complete site approval, publish [accurate privacy disclosures](https://support.google.com/adsense/answer/1348695?hl=en) and configure any consent controls your audience requires. The first-party controls ask for explicit opt-in before loading Google and request [non-personalized ads](https://support.google.com/adsense/answer/7670312?hl=en). These controls are not a Google-certified CMP. The initial country list in `lib/adRegion.ts` permits only the US, Canada, Australia and New Zealand on Vercel. Global Privacy Control and unknown countries block ad requests. Keep the EEA, UK and Switzerland excluded until a [certified CMP](https://support.google.com/adsense/answer/13554116?hl=en) is integrated and tested for the intended ad setup.
3. Use manual display units, with a separate ten-digit ID per placement. Keep Auto ads off for these pages so Google cannot insert extra placements beside controls. Google [recommends 150 pixels of separation from gameplay](https://support.google.com/adsense/answer/2768340?hl=en).
4. Set `ADSENSE_ENABLED=true` for Production only after those steps. Redeploy. Development and Vercel Preview builds suppress live requests. To turn serving off again, set it to `false` and redeploy. Never click your own ads to test them.

| Variable | Where it can appear |
| --- | --- |
| `NEXT_PUBLIC_ADSENSE_LEFT` | Left of the desktop Daily or practice board, 160 × 600 |
| `NEXT_PUBLIC_ADSENSE_RIGHT` | Right of the same board, 160 × 600 |
| `NEXT_PUBLIC_ADSENSE_BOTTOM` | Below completed Daily or practice results, 320 × 50 on phones and 728 × 90 on desktop. Use a responsive display unit. |
| `NEXT_PUBLIC_ADSENSE_TOP` | Optional 728 × 90 above solo play on very tall desktop screens. Leave blank for the first experiment. |

No unit is requested until its placement reaches the viewport. Menus and the entire Hot Head route stay ad-free, including the scoreboard. Use [responsive display units](https://support.google.com/adsense/answer/9183363?hl=en).

## 5. Find the better placement

Start with separate left and right units of the same size. Each consenting, eligible page gets one randomly chosen side, split 50/50. Playing another round or resizing the window does not reroll the assignment. The game never sends scores, guesses or room names to a model to set difficulty.

- Compare both ad units over the same complete weeks. Look at **estimated earnings per 1,000 ad requests** (earnings × 1,000 ÷ requests), coverage and [Active View viewability](https://support.google.com/adsense/answer/4510652?hl=en). [Impression RPM](https://support.google.com/adsense/answer/190515?hl=en) alone misses unfilled requests.
- Keep other placements unchanged while testing. A few high-paying impressions can distort a small sample. Check whether the same side keeps winning across multiple weeks. Leave only the stronger unit ID configured to direct the full eligible audience there.
- Next test the results unit. Use sitewide earnings per 1,000 game starts and next-day return rate if you have appropriate analytics. A placement that earns slightly more today can cost money if fewer people come back. This build does not collect player-level ad or retention analytics.
- Check net revenue after hosting and Redis costs. Multiplayer streams and live drafts cost requests. Watch Vercel and Upstash usage before paying to acquire players.

## What the Short claims

[StompnWorld's video](https://www.youtube.com/watch?v=eC195V8nkiQ) is commentary. These notes summarize its English auto-captions. The implementation and revenue claims are unverified. To read the original captions, use [Show transcript in the YouTube description](https://support.google.com/youtube/answer/15930243?hl=en).

| Time | Narrator's claim |
| --- | --- |
| [0–10s](https://www.youtube.com/watch?v=eC195V8nkiQ&t=0s) | The game earns substantial advertising revenue and varies play based on player value. |
| [11–20s](https://www.youtube.com/watch?v=eC195V8nkiQ&t=11s) | A local XGBoost model estimates that value from device, country, preferences and past ads. |
| [21–32s](https://www.youtube.com/watch?v=eC195V8nkiQ&t=21s) | Difficulty changes as a familiar session length approaches or a valuable ad becomes available. |
| [33–47s](https://www.youtube.com/watch?v=eC195V8nkiQ&t=33s) | A high-scoring run allegedly ends in a forced loss followed by a video offer to keep playing. |
| [48–59s](https://www.youtube.com/watch?v=eC195V8nkiQ&t=48s) | The developer allegedly tests the loss timing to increase acceptance of the offer. |

A fair experiment for Angry Words is to vary **where an ad appears** while holding the puzzle, scoring, tricks and fuse rules constant. If the account later qualifies for [Google's HTML5 Ad Placement API](https://developers.google.com/ad-placement), one optional experiment would be a player-requested video for a cosmetic item after a match. Keep practice, rematches and the next Daily free to start.
