# Angry Words accounts and services

## Release checklist

| Environment | Already configured | What remains |
| --- | --- | --- |
| Vercel Production | Verified Google sign-in and owner dashboard, Neon Free with all three migrations verified, Upstash, a web push certificate, a dedicated Analytics property and the public privacy contact settings | [Connect the domain](LAUNCH.md), check sign-in on the new address, and verify push delivery and opt-in analytics on a device |
| Vercel Preview | The `angry-words-test` Stripe sandbox is connected. A $5 USD Checkout session was created and expired unpaid. | Preview has no sign-in or webhook setup. Test the complete payment flow locally with isolated services. |

**Live Stripe payments are off.** The sandbox check verified session creation only. No money moved. After release, check that [billing status](https://angry-words.vercel.app/api/billing/status) reports `"mode":"off"` in Production.

The owner's Google account is already the sole game admin. Keep the existing Firebase project, Neon database and `ADMIN_USER_IDS` when switching domains. The owner's Firebase user ID stays the same.

## Keep the projects separate

The production Firebase project is [Angry Words](https://console.firebase.google.com/project/angry-words-game-7a39/overview) (`angry-words-game-7a39`, sender `302721909309`). It has its own Google Cloud project and web app. Its Spark plan works without a billing account. Use [Vercel → Angry Words](https://vercel.com/dynamicdigital/angry-words) for environment variables. Keep the other Firebase project, its billing account, users, databases, keys and permissions out of this setup. No Firebase CLI default project is needed.

| Service | What it does |
| --- | --- |
| Vercel | Runs the Next.js site, API routes and the daily notification schedule |
| Firebase Authentication | Google sign-in and verified server sessions |
| Neon | Player profiles, Daily history, friends, one-use invitations, ad-free orders and reminder registrations |
| Upstash Redis | Hot Head, temporary player counts, daily leaderboard and rolling word statistics |
| Firebase Cloud Messaging | Optional browser notifications |
| Google Analytics for Firebase | Opt-in solo play events alongside the existing aggregate counts |
| Stripe Checkout | One $5 USD card payment per signed-in account, with separate test and live records |

Google sign-in only becomes available once the authentication and storage configurations are present on a new deployment. Guest play works independently. The production code pins the Firebase project and sender. Existing guest streaks stay on each device. If an older deployment has registered profiles under another identity system, verify ownership and explicitly migrate those profiles before switching. This code never silently links identities by email.

## 1. Neon database reference

The Neon Free database `angry-words-db` is connected to Angry Words Production. All three migrations were applied and verified. Use the instructions below to check the connection or initialize a **separate** database. For local tests, use an empty test database and keep its connection out of Production.

1. Open the [Neon terms for this Vercel team](https://vercel.com/dynamicdigital/~/integrations/accept-terms/neon?source=cli). Review and accept only if you agree. Acceptance alone may not create the database.
2. Check **Angry Words → Storage** for the existing resource. For a fresh installation, choose **Create Database → Neon → Free**, select a nearby US region and leave Neon Auth and Realtime off. Connect only the intended environment with prefix `ANGRY_WORDS`.
3. Check for `ANGRY_WORDS_DATABASE_URL` in the intended environment. If the integration used a different name, add this variable using the pooled Postgres connection string for this database, including TLS options. The code deliberately ignores a generic `DATABASE_URL`. Keep the connection string private.
4. For a new database, choose **Open in Neon** and open SQL Editor. Confirm the project, branch and database. Run [schema.sql](db/schema.sql), then [payments.sql](db/payments.sql), then [push.sql](db/push.sql). All three can be run again. Run them with the same role as the connection string, or grant your server role the necessary table and function privileges.
5. Verify the result with the following read-only query. Expect seven tables.

```sql
SELECT tablename FROM pg_tables
WHERE schemaname = 'public' AND left(tablename, 3) = 'aw_'
ORDER BY tablename;
```

Do not replace or disconnect the Upstash database. To test database changes use a separate empty branch without production data.

## 2. Confirm Firebase and Vercel

Firebase Google sign-in is enabled for the Angry Words web app. [Authentication → Settings → Authorized domains](https://console.firebase.google.com/project/angry-words-game-7a39/authentication/settings) includes `angry-words.vercel.app` and `localhost`. The support address comes from the Firebase account that created the project. A new public hostname must also be authorized, with the matching `APP_ORIGIN`.

The following Vercel Production variables were configured for this setup. Keep the existing `SESSION_SECRET` and Upstash variables unchanged.

| Variable | Source |
| --- | --- |
| `APP_ORIGIN` | `https://angry-words.vercel.app` |
| `ADMIN_USER_IDS` | The owner's verified Angry Words Firebase UID |
| `FIREBASE_PROJECT_ID` | `angry-words-game-7a39` |
| `FIREBASE_WEB_API_KEY` and `FIREBASE_APP_ID` | Firebase Project settings → General → Angry Words Web → SDK configuration |
| `FIREBASE_USE_VERCEL_OIDC` | `true` |
| `FIREBASE_CLIENT_EMAIL` | The dedicated `angry-words-web` service account in this Firebase project |
| `ANGRY_WORDS_DATABASE_URL` | The pooled connection for `angry-words-db` |
| `FIREBASE_VAPID_PUBLIC_KEY` | The public key of the existing Firebase web push certificate |
| `FIREBASE_MEASUREMENT_ID` | The Angry Words Web stream in the dedicated Analytics property |
| `PRIVACY_OPERATOR` and `PRIVACY_CONTACT_EMAIL` | Public contact details displayed on the privacy page |
| `CRON_SECRET` | Random server secret for Vercel to authenticate its schedule |

The Firebase web configuration is returned to the browser. Private keys, Stripe secrets and database URLs must stay server-side. Production uses [Vercel OIDC with Google Cloud](https://vercel.com/docs/oidc/gcp). No private service-account key is required. The Google identity pool `angry-words-vercel`, provider `production`, checks the Vercel team and project IDs, production environment and exact subject. Its dedicated principal can only read Firebase users, create sessions and send notifications. If the team or project is renamed or transferred, update the trust configuration first. Keep Vercel's system environment variables available.

After release, review the public operator name and email link on the [privacy page](https://angry-words.vercel.app/privacy). Confirm the mailbox is monitored before inviting players. Redeploy after changing environment variables. See [the launch guide](LAUNCH.md) for the Git steps.

## 3. Verify owner access

For a domain change, use the new hostname in these checks and skip steps 3 and 4. Those two steps are for setting up a fresh environment.

1. Once the updated build is deployed with all three Neon migrations, visit [account status](https://angry-words.vercel.app/api/account) in a signed-out browser. Expect `{"enabled":true,"profile":null}`. This checks configuration. A real sign-in tests the identity exchange and database.
2. Open [Account](https://angry-words.vercel.app/account), choose **Continue with Google**, allow the popup, and sign in. Save a nickname. Reload to confirm that it persists.
3. In [Firebase Authentication → Users](https://console.firebase.google.com/project/angry-words-game-7a39/authentication/users), find your verified email. Copy the exact **User UID**. Case matters.
4. In Vercel → Angry Words → Environment Variables, add `ADMIN_USER_IDS` to Production. Paste that UID. No email, quotes or trailing comma. Save and redeploy.
5. Visit [Admin](https://angry-words.vercel.app/admin). Verify another player cannot open the admin API. The first player never gets admin automatically. Removing a UID and redeploying revokes its admin access.
6. Test [Friends](https://angry-words.vercel.app/friends) with two separate browser profiles. A code works once for up to 24 hours. Each account must finish the Daily to compare scores. The first signed-in finish per UTC day counts. History shows 14 dates per page. Friendship removal works both ways.

Admin word counts cover accepted guesses over the most recent 2,880 UTC minutes. The Hot Head counter measures connected seats. Registration counts reflect game profiles. Firebase Authentication holds the user directory. Deleting an Auth user alone leaves the Neon profile. For a deletion request, check ownership and handle any outstanding orders, then remove the corresponding database profile and Auth user. The profile key is the first 32 hex characters of SHA-256 over `angry-words:profile:` followed by the exact case-sensitive UID. Review the foreign key cascades in the three SQL files before doing this.

## 4. Verify daily reminders after release

The existing [Cloud Messaging web push certificate](https://console.firebase.google.com/project/angry-words-game-7a39/settings/cloudmessaging) is configured in Production. To set up a fresh project, choose **Generate key pair** under **Web Push certificates** only if no key exists. Copy only the public key into `FIREBASE_VAPID_PUBLIC_KEY`, confirm `CRON_SECRET` is set and redeploy. The [web push setup guide](https://firebase.google.com/docs/cloud-messaging/web/get-started) covers browser support.

1. In the signed-in account on HTTPS, click **Remind me** and approve the browser prompt. On supported iPhones use the site installed on the Home Screen. The service worker has a dedicated scope and displays a fixed message.
2. Leave that day's Daily unfinished on the test account. Check Vercel's Cron Jobs logs for `/api/reminders/daily` around 15:00 UTC and check the device for a notification. Only the scheduler with its bearer secret can invoke the job. Delivery is best effort and a transient failure can skip that day.
3. A completed signed-in Daily suppresses that day's reminder. Opt-in expires after 90 days. Select **Turn off reminders** on the account page to end the test.

This is web push. Native iOS and Android binaries, package IDs, APNs credentials and store releases are separate work.

## 5. Verify analytics after release

The dedicated Angry Words Analytics property is connected with optional data sharing off. Its web stream measurement ID is already in Vercel Production. For a new setup, select the dedicated property in [Firebase → Project settings → Integrations](https://console.firebase.google.com/project/angry-words-game-7a39/settings/integrations), review data sharing and retention, and keep advertising features off. Set `FIREBASE_MEASUREMENT_ID` to the Angry Words Web stream's `G-` ID and redeploy. See the [Firebase web analytics guide](https://firebase.google.com/docs/analytics/web/get-started).

1. In the game menu, open Settings and turn on **Share play statistics** for testing. Global Privacy Control blocks opt-in.
2. Play a fresh solo puzzle. In Analytics Realtime, check for `puzzle_started` with the mode after the first accepted guess and `puzzle_finished` with mode, outcome and tries at the end.
3. Turn off the setting and confirm events stop. The optional web SDK runs on solo pages only. Game events exclude guess text, account IDs and room codes.

## 6. Test Stripe locally before opening sales

The [Stripe Marketplace integration](https://vercel.com/dynamicdigital/~/integrations/accept-terms/stripe?source=cli) connects `angry-words-test` to Preview only. Preview sign-in and webhook delivery are unconfigured. Keep production credentials out of Preview. A sandbox purchase cannot grant a production entitlement.

1. Follow the local sign-in steps below. Use a separate empty Neon test database with all three migrations. Set `ANGRY_WORDS_DATABASE_URL` in the ignored `.env.local` to its pooled connection string.
2. In the same file set `ANGRY_WORDS_STRIPE_SECRET_KEY` to the sandbox secret key. Leave `STRIPE_LIVE_ENABLED` unset. The amount, currency and product are defined server-side. No public Stripe key or Price ID is needed.
3. With the Stripe CLI signed in to the same sandbox, run `stripe listen --forward-to localhost:3000/api/billing/webhook` and leave it running. Store that listener's signing secret as `ANGRY_WORDS_STRIPE_WEBHOOK_SECRET` in `.env.local`. Start or restart `npm run dev` in another terminal.
4. At [local billing status](http://localhost:3000/api/billing/status), confirm `"mode":"test"`. Sign in, open **Remove ads**, check the test label and use [Stripe test cards](https://docs.stripe.com/testing). Verify cancellation leaves ads unchanged, a successful test payment removes them for that account, a repeated event has no extra effect and a full refund restores the original ad preference. Check a second account too. Ads remain optional in Settings.

### Future live payments

Before opening sales, complete Stripe's live account activation, review pricing, refunds and taxes, and confirm the hosting plan permits commercial use. Configure a separate live [Stripe webhook](https://docs.stripe.com/webhooks) with snapshot events for `checkout.session.completed`, `checkout.session.expired` and `charge.refunded` at `https://angry-words.vercel.app/api/billing/webhook`. Set the live credentials only in Production and set `STRIPE_LIVE_ENABLED=true` only when ready to charge. Redeploy. Keep webhook processing available for refunds even when pausing sales.

## Local checks

Run `npm ci`, `npm test`, `npx tsc --noEmit --incremental false` and `npm run build`. For guest development just run `npm run dev`.

For local sign-in, use only development credentials in the ignored `.env.local` file in the project root.

1. In a dedicated development Firebase project whose ID starts with `angry-words-`, register a web app, enable Google sign-in and authorize `localhost`.
2. Set `APP_ORIGIN=http://localhost:3000`. From the development web app's configuration, set `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY` and `FIREBASE_APP_ID`.
3. Set `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` for a dedicated development service account. Leave `FIREBASE_USE_VERCEL_OIDC` unset. Never commit a service account JSON file or put production credentials in a test file.
4. Run `npm run dev` and sign in at [local Account](http://localhost:3000/account). Without Neon, local account data is temporary and payments and reminders are disabled.
