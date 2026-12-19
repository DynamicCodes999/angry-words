# Launch Angry Words

[Angry Words](https://angrywords.io) already runs on Vercel Pro. The project deploys from `main` in [DynamicCodes999/angry-words](https://github.com/DynamicCodes999/angry-words). Google sign-in, Neon, Upstash and the admin dashboard are connected. The AdSense publisher ID is configured for review. Keep serving off until Google marks the site Ready and you have configured display units. Stripe is in a separate test sandbox.

## 1. Send the game to GitHub

For public Hot Head rooms, Quickplay, host settings, mobile fixes and Norm’s new tricks, open Terminal and run the checks below. Confirm the branch is `main` and the remote points to the repository above. Stop if a check fails.

```sh
cd /Users/dynamic/Documents/AngryWords
git status --short --branch
git remote get-url origin
npm test && npx tsc --noEmit --incremental false && npm run build
```

Stage just this release. The local `AGENTS.md` and `CLAUDE.md` files and any credentials should stay out of this commit.

```sh
git add components/Game.tsx components/HowToPlay.tsx components/rage.ts app/globals.css app/layout.tsx lib/tricks.ts lib/copy.ts test/game.test.ts README.md LAUNCH.md ACCOUNTS.md
git add app/party/table.css components/Stage.tsx components/PlayerPortrait.tsx components/world.ts components/stageRenderer.ts components/canvas3d.ts components/normModel.ts components/playerModel.ts components/rooftop.ts lib/framing.ts test/framing.test.ts test/canvas3d.test.ts
git add app/api/party/route.ts app/api/party/rooms/route.ts app/party/page.tsx app/party/rooms.css app/party/room-settings.css app/privacy/page.tsx components/Party.tsx components/PublicRooms.tsx components/RoomSettings.tsx
git add lib/directory.ts lib/guard.ts lib/party.ts lib/publicRooms.ts lib/roomSettings.ts lib/types.ts test/publicRooms.test.ts test/roomSettings.test.ts
git diff --cached --stat
git diff --cached --check
```

Review the staged files. If the list looks right and the last check printed nothing, publish with the following commands. **Pushing to main starts a production deployment.**

```sh
git commit -m "Add public Hot Head rooms, Quickplay and host rules, restore mobile 3D and expand Daily tricks" && git push origin main
git status --short --branch
git log -1 --oneline
```

In [Vercel → Deployments](https://vercel.com/dynamicdigital/angry-words/deployments), match the Production commit to the one printed above. Wait for **Ready**, then check the public game. If Git rejects a push, fetch and review the remote changes before retrying. Avoid force pushing.

For a multiplayer check, create a room in one browser. In another browser, confirm the public lobby appears on the list. As host, choose **Private** in **Room settings** and save. Refresh the list in the second browser and confirm the room disappears. Switch back to **Public** and try joining from the second browser. Check that both devices show the same rules, then start the match and verify the listing disappears. The directory uses the existing Upstash connection.

## 2. Connect a custom domain

Use the existing Angry Words project, Firebase app and databases. Keep `SESSION_SECRET` unchanged. The example below uses `www.example.com` as the main address. Replace it with the hostname you own, including `www` only if you want it in the final URL.

1. Go to [Vercel → Angry Words → Settings → Domains](https://vercel.com/dynamicdigital/angry-words/settings/domains). Choose **Add Domain**, add `www.example.com` to Production, then add `example.com`. Use [Vercel’s domain instructions](https://vercel.com/docs/domains/working-with-domains/add-a-domain) and the exact records shown for this project.
2. At the DNS provider, enter the requested records, typically an A record for `@` and a CNAME for `www`. Add a verification TXT record if requested. Preserve email and other existing services. Wait for both names to show valid configuration and working HTTPS.
3. Open [Angry Words → Firebase Authentication → Settings → Authorized domains](https://console.firebase.google.com/project/angry-words-game-7a39/authentication/settings). Click **Add domain** and enter `www.example.com` without the protocol or a path. Keep the existing Firebase sign-in handler and authorized domains.
4. Under [Vercel → Settings → Environment Variables](https://vercel.com/dynamicdigital/angry-words/settings/environment-variables), edit **Production** `APP_ORIGIN` to exactly `https://www.example.com` with no trailing slash. The app accepts Google sign-in on only this host. Update `PRIVACY_CONTACT_EMAIL` once your new mailbox receives mail. Save and [redeploy](https://vercel.com/docs/environment-variables/managing-environment-variables) from **Deployments → latest Production build → … → Redeploy**.
5. Test Google sign-in, reload `/account`, open `/admin` as the owner, then check `/privacy` and the homepage’s `og:image` URL. Play a Daily guess and reload. Join a Hot Head invite on a second device and confirm both screens update.
6. In **Domains → Edit → Redirect to**, [redirect the alternate hostname](https://vercel.com/docs/domains/working-with-domains/deploying-and-redirecting) to the main one. Update public links and redirect old `angry-words.vercel.app` page links where supported. Verify `/party?code=ABCD` keeps its path and code. Keep `/api/reminders/daily` reachable directly since [Vercel cron jobs stop at redirects](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs#cron-jobs-and-redirects).

**Tell players before the switch.** Their saved account history and friends stay in Neon. They need to sign in again on the new domain. Guest progress, local streaks, saved outfits, consent, active room seats and notification permissions stay on the old origin. Anyone using reminders should turn them off on the old address before switching and opt in again on the new one. See [account and service details](ACCOUNTS.md).

## 3. Set up privacy

1. In the Vercel project’s **Environment Variables**, check `PRIVACY_OPERATOR` and `PRIVACY_CONTACT_EMAIL`. These are already set and appear publicly on `/privacy`. Keep the mailbox monitored. An empty or invalid email hides the link. The fallback name is Angry Words.
2. Redeploy, visit `/privacy` on the live domain and check both fields, the mail link, providers, data uses, retention and legal bases. Confirm the notice fits your audience and any other services enabled in the hosting dashboard before launch. Update the effective date and version the choices key if purposes change.
3. Try a fresh browser. The Daily menu and Hot Head should open without a popup. Game cookies and a per-tab room reference let players resume. Local stats and player saves start off. Use the **Settings** gear to opt into each save separately. The **Privacy settings** link opens the same controls. Turning a save off clears that copy from local storage. Earlier local saves remain untouched until the player opts in or clears site data.
4. Check **Privacy settings** in another tab. Choices apply across tabs on the same origin and expire independently after 180 days. A player can refuse ads and still save a streak. The ad switch appears in Settings in supported regions when serving is enabled. It starts off. When configured, Google Analytics has a separate opt-in on the solo page.

## 4. Connect Google AdSense

AdSense pays the publisher for eligible ad activity. Stripe handles the separate $5 ad-removal purchase. You can leave Stripe live checkout off throughout these steps.

### Stage A. Verify ownership with ads off

1. Sign in to [AdSense](https://www.google.com/adsense/), complete the requested publisher and payment details, then choose **Add site** on Home or **Sites → New site**. Enter the public domain, such as `example.com`, and save. Leave **Auto ads** off.
2. Open **Connect your site to AdSense → Let’s go → Meta tag**. Copy the `content` value beginning with `ca-pub-` and followed by 16 digits. The app generates the tag and the `/ads.txt` file. Adding an extra script to the layout would bypass the game’s opt-in controls.
3. In Vercel’s **Production** environment variables, enter the two values below using your own publisher ID. Each row is one variable. Save and redeploy.

| Name | Example value |
| --- | --- |
| `NEXT_PUBLIC_ADSENSE_CLIENT` | `ca-pub-0000000000000000` |
| `ADSENSE_ENABLED` | `false` |

4. View the public homepage source and search for `google-adsense-account`. The content should match the ID above. Open `https://example.com/ads.txt` and confirm it contains `google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0` with your digits. A missing or malformed publisher ID causes a 404 here.
5. Follow [Google’s site review steps](https://support.google.com/adsense/answer/7584263?hl=en). Confirm the tag is in place, select **Verify → Request review**, then check **Sites** for **Ready**. Keep the homepage accessible to guests and check your [privacy disclosures](https://support.google.com/adsense/answer/1348695?hl=en). Verification alone does not guarantee approval.

### Stage B. Enable manual placements after approval

1. Wait for **AdSense → Sites → angrywords.io → Ready**. Leave [Auto ads](https://support.google.com/adsense/answer/9305577?hl=en) off, including anchors and overlays. Manual placements control the distance from the keyboard.
2. Open **Ads → By ad unit → Display ads**. Create a **Responsive** unit for each row below. Copy only the digits from each `data-ad-slot` into the matching variable in **Vercel → angry-words → Settings → Environment Variables → Production**. Do not paste Google's script into the layout. See [Google’s display unit guide](https://support.google.com/adsense/answer/9274025?hl=en) and [responsive sizing instructions](https://support.google.com/adsense/answer/9183363?hl=en).

| Unit name | Vercel variable | Space reserved in Daily and Practice |
| --- | --- | --- |
| Desktop left | `NEXT_PUBLIC_ADSENSE_LEFT` | 160 × 600 left of the board from 1,131 px |
| Desktop right | `NEXT_PUBLIC_ADSENSE_RIGHT` | 160 × 600 right of the board from 1,131 px |
| Desktop bottom | `NEXT_PUBLIC_ADSENSE_BOTTOM` | 728 × 90 after the footer from 761 px |
| Mobile bottom | `NEXT_PUBLIC_ADSENSE_MOBILE` | 320 × 50 after the footer from 320 to 760 px |

3. For separate reports, give each placement a different unit. To use one responsive bottom unit for both sizes, leave the mobile variable blank. Keep the publisher ID from Stage A, set `ADSENSE_ENABLED=true` in Production, then redeploy the updated code once. Setting it to `false` and redeploying stops new requests.
4. On an eligible device choose **Settings → Allow Google ads → Save choices**, start a Daily or Practice game, and scroll down to the bottom. Both sides can show at once on wide screens. The banner scrolls with the page, keeping the controls clear and following [Google’s game spacing guidance](https://support.google.com/adsense/answer/2768340?hl=en) and [placement rules](https://support.google.com/adsense/answer/10734935). Test the results screen and rotate a phone. Menus, Shop, Locker and Hot Head have no placements.
5. Check **AdSense → Reports** for requests. Never click your own ads. An eligible slot only requests an ad when it comes into view. Google may leave it empty. Confirm that switching ads off in Settings stops serving.

**If a slot stays blank**, check the current Production deployment, region, consent, viewport, browser blockers and AdSense site status. Check `/api/billing/status` in the same browser. If `allowAds` is false or the request fails, the app keeps ads off to protect ad-free players. Development and Preview never request live ads.

The game requests [non-personalized ads](https://support.google.com/adsense/answer/7670312?hl=en) only after opt-in in the US, Canada, Australia and New Zealand. Global Privacy Control, unknown countries and an active Hot Head seat in that tab block ads. Keep the existing region limits. The game’s settings are separate from a [Google-certified consent management platform](https://support.google.com/adsense/answer/13554116?hl=en). Review consent requirements and implement the appropriate controls before expanding coverage.

## 5. Compare placements

Use the unit names in AdSense Reports to compare each position. The desktop rails now appear together when there is space. The game does not refresh a unit after each guess.

- Compare both ad units over the same complete weeks. Look at **estimated earnings per 1,000 ad requests** (earnings × 1,000 ÷ requests), coverage and [Active View viewability](https://support.google.com/adsense/answer/4510652?hl=en). [Impression RPM](https://support.google.com/adsense/answer/190515?hl=en) alone misses unfilled requests.
- Keep other placements unchanged while testing. A few high-paying impressions can distort a small sample. Check whether the same side keeps winning across multiple weeks. Leave only the stronger unit ID configured to direct the full eligible audience there.
- Compare earnings per 1,000 game starts and next-day return rate if you have appropriate analytics. A placement that earns slightly more today can cost money if fewer people come back. Treat opt-in Analytics as a sample of players.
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

## Search visibility

The eight public URLs come from `lib/seo.ts`. Keep `APP_ORIGIN` pointed at the public HTTPS domain. After changing domains, confirm that the canonical links, share images and [sitemap](https://angrywords.io/sitemap.xml) all use the same host. Leave menu, invitation and tab parameters out of the sitemap. Keep personal pages out of search with `noindex`. [Google needs to fetch those pages to see that directive](https://developers.google.com/search/docs/crawling-indexing/block-indexing).

After publishing a new public page, check it in a signed-out browser and confirm its links work. In [Google Search Console](https://search.google.com/search-console), select the Angry Words property. In **Sitemaps**, submit `sitemap.xml` if it isn't already listed. Use [URL Inspection](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl) to test the live page, then compare Google's selected canonical with the one the page declares after Google crawls it. [Bing Webmaster Tools](https://www.bing.com/webmasters/) accepts the same sitemap.

In **Performance → Search results**, filter by page. Compare clicks, impressions and click-through rates for the Daily game, Hot Head and each guide over full weeks. Check queries that don't include the brand name separately. If people find the word finder but can't find a useful example, improve the examples on that page. Keep the playable board clear.
