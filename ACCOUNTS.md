# Turn on Google accounts and the owner dashboard

Guest games work without Google. Configure Supabase Auth to enable sign-in. The app uses the connected Upstash Redis database for game data. No Supabase SQL migration, Google API key in the browser, Stripe integration or payment is required.

## 1. Choose the site address

Use the exact public origin people play on, such as `https://angry-words.vercel.app`. Use the same origin throughout, without a trailing slash. Sign-in on a random preview URL will be refused.

Keep the existing Vercel session secret and writable Upstash connection. Use a dedicated production Redis database with backups and capacity monitoring. A reset or eviction can now lose persistent profiles and scores. Keep previews and local testing isolated from production data.

## 2. Connect Google to Supabase

1. Create or open a Supabase project. Open **Authentication → Providers → Google** and copy its callback URL. For a standard project it looks like `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.
2. In Google Cloud, open Google Auth Platform. Configure branding and audience for Angry Words, your support address and published privacy policy. If testing, add your own Google account as a test user. Request only sign-in scopes for identity, email and profile.
3. Under **Clients**, create a **Web application**. Use your game origin for the authorized JavaScript origin and the callback copied from Supabase for the authorized redirect URI. Save.
4. Put Google’s client ID and secret in the Supabase Google provider panel. Enable Google and save. Allow new users to sign up. The Google secret stays in Supabase.
5. Under Supabase **Authentication → URL Configuration**, set the Site URL to the game origin. Add the exact game callback URL to Redirect URLs, such as `https://angry-words.vercel.app/api/auth/callback`. Avoid wildcards in production.

See the official [Supabase Google instructions](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) and [redirect URL instructions](https://supabase.com/docs/guides/auth/redirect-urls). Google returns to Supabase first. Supabase returns to the game second.

## 3. Set Vercel production variables

In the Angry Words project, open **Settings → Environment Variables**, select Production and set these values.

| Variable | Where to get it |
| --- | --- |
| `APP_ORIGIN` | Your exact game origin |
| `SUPABASE_URL` | Supabase project URL from Connect |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase API Keys, publishable key beginning with `sb_publishable_` |
| `ADMIN_USER_IDS` | Leave unset until your first login |

Also set `PRIVACY_OPERATOR` and a monitored `PRIVACY_CONTACT_EMAIL` before enabling public signups. Keep real values in Vercel or an ignored local environment file. Never use a Supabase secret or service role key here.

Deploy the updated code or redeploy after changing variables. Open `/account` on the configured domain and choose **Continue with Google**. Sign in with the account you control. The game creates a nickname you can change.

## 4. Grant yourself admin access

1. In Supabase **Authentication → Users**, locate your own verified email and copy its user UUID.
2. In Vercel, set `ADMIN_USER_IDS` to that UUID and redeploy. Only add additional UUIDs separated by commas if you intend to grant equal access. Empty or malformed lists deny access.
3. Open `/admin` or use **Account → Admin**. Verify a second ordinary account cannot access it. The first registrant has no special access. To revoke access, remove the UUID from the variable and redeploy.

## 5. Verify the game

- Sign in with two test accounts in separate browser profiles. Have one get a code under **Friends**, and the other enter it. Codes are single-use for up to 24 hours. Both sides can remove the friendship.
- Finish the Daily while signed in on each account. Each person sees the other’s score only after finishing. The first finish per account per UTC day counts. Guest history and local streak gear remain on that device. Account scores are separate.
- Use **Admin → Word counts** to search any five-letter spelling or see the top 25. Counts cover accepted guesses across all modes in the current UTC minute and preceding 2,879 minutes. Counts start when this code runs. They are best effort during outages, and never include drafts or rejected guesses. **Save story PNG** downloads a vertical post. Review for spoilers before publishing.
- The menu reports connected Hot Head seats, including spectators and people waiting in rooms. A disconnected player can linger for a minute plus menu refresh time. Daily finishes count once per IP today. Neither measure is a cross-device count of unique people.
- The registration list shows profiles created through this app, newest first. Supabase Authentication remains the authoritative user directory. Deleting a login there alone leaves the game profile in Redis. For a deletion request, remove the matching profile, scores, active invitation, both sides of friendships and registration entry in Redis too. The derived profile key is the first 32 hex characters of SHA-256 over `angry-words:profile:` followed by the lowercase Auth UUID. See `lib/social.ts` for the key names.

For local development, use a separate project, `APP_ORIGIN=http://localhost:3000`, a local callback on the allowlist and a separate ignored `.env.local`. Restart Next after changing variables. Without local Redis, game data is temporary. Google sign-in still requires valid Supabase configuration.

## Future mobile apps

The server validates guesses, calculates scores, manages friendships and returns JSON. The current login uses browser cookies. A future Android or iOS client will need a native sign-in redirect and server verification of its Supabase access token. Keep scoring, admin permissions and invite redemption on the server. No native client ships in this update.
