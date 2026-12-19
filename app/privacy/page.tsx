import { pageMetadata } from '@/lib/seo'
import { headers } from 'next/headers'
import { InstagramButton } from '@/components/InstagramButton'
import { PrivacyButton } from '@/components/Privacy'
import './privacy.css'

export const metadata = pageMetadata('/privacy')

// Only publish a single mailbox. Exclude URL parameters and encoded mail headers.
function contactEmail() {
  const address = process.env.PRIVACY_CONTACT_EMAIL?.trim()
  if (!address || address.length > 254) return
  const [name, domain, extra] = address.split('@')
  if (extra !== undefined || !domain || name.length > 64 || !/^[\w+-]+(?:\.[\w+-]+)*$/.test(name)) return
  if (/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain)) return address
}

export default async function PrivacyPage() {
  // Render on each request so Next can use the nonce supplied by proxy.ts.
  await headers()
  const email = contactEmail()
  const operator = process.env.PRIVACY_OPERATOR?.trim() || 'Angry Words'

  return (
    <main className="policy-page">
      <div className="policy-sheet">
        <div className="policy-tools">
          <a href="/" referrerPolicy="no-referrer">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.5">
              <path d="M21 12Q11 11 3 12m8-8-8 8 8 8" />
            </svg>
            Angry Words
          </a>
          <InstagramButton />
          <PrivacyButton label="Privacy settings" />
        </div>
        <article>
          <div className="policy-title">
            <h1>Privacy policy</h1>
            <p>Updated <time dateTime="2026-12-18">December 18, 2026</time></p>
            <Lock />
          </div>
          <p className="policy-intro">
            You can play without an account. Google sign-in, saving stats in this browser, remembering your Hot Head player
            and allowing ads, play analytics or reminders are all optional. You can change your mind at any time.
          </p>

          <section>
            <h2>Daily and practice</h2>
            <p>
              Our server checks your guesses and handles hints. To restore your board, we keep the puzzle,
              guesses, hint status and number of correct Daily bluff calls in an essential encrypted cookie called <code>__Host-angry</code>.
              It expires <strong>24 hours after your last saved move</strong>. The daily puzzle changes at midnight UTC.
            </p>
            <p>
              The Daily leaderboard counts wins by number of guesses and losses on completed boards.
              To count one result per IP address per day, we keep a daily hash of that address for two days.
              We keep win and loss totals for 30 days. The leaderboard shows no names.
            </p>
            <p>
              When you reveal a row, we check any tile you picked against Norm’s bluff.
              We count how many finished Daily games used each word and how many caught a lie on every bluff row.
              We store these totals separately from the daily hash for up to 48 hours.
              After 10 games, you can compare your own guesses with today’s results.
            </p>
          </section>

          <section>
            <h2>Who can see your Hot Head game?</h2>
            <p>
              <strong>Create room</strong> opens a public lobby. Anyone can join through the room list,
              Quickplay, a code or an invite link if there’s space.
              The list shows the host’s nickname, player count and game rules. If the host leaves, another
              player becomes host. The host can choose <strong>Private</strong> in Room settings and save
              to remove the listing. Players already seated stay, and anyone with the code or link can still join.
              <strong> Play vs. Bots</strong> starts a private game.
            </p>
            <p>
              <strong>Players in the room</strong> can see nicknames, outfits (including equipped streak rewards), turns, guesses, throws
              and scores. They can see each letter as you type, even if you erase it. We send those letters
              live and only save submitted guesses in the room.
            </p>
            <p>
              The room includes player IDs and private keys for each seat. It expires two hours after the
              last saved change. Before you start or join a room we check whether cookies work with a temporary
              cookie (<code>hh-check</code>). We remove it right away and it expires within five seconds.
            </p>
            <p>
              To let you reload, your tab keeps a room code, player ID and a random reference in session storage
              (<code>hot-head-seat</code>). Closing the tab ends that session. A separate essential cookie
              (<code>__Secure-hh-seat-…</code>) holds the private seat key. It expires two hours after you join or make a room move.
              Typing by itself does not extend it. Leaving the room clears the reference and cookie.
            </p>
            <p>
              <strong>Playing with kids?</strong> Pick a nickname that gives nothing personal away.
              Share the invite only with people you trust. Children should ask a parent or guardian
              before joining a room or turning on optional features.
            </p>
          </section>

          <section>
            <h2>Game activity and word counts</h2>
            <p>
              We count accepted words across Daily, practice and Hot Head to see which words people use.
              We also count starts, guesses and outcomes. These totals roll off within 48 hours.
              They contain no account, nickname or IP address. We may share combined word counts in social posts.
              Rejected guesses and unfinished drafts don’t count.
            </p>
            <p>
              The Hot Head counter includes connected seats in lobbies and live matches, including spectators who were knocked out.
              We use a hash of a random seat key to count reconnects once. We stop counting it within a minute of the last update.
              Only the total appears on the menu.
            </p>
          </section>

          <section>
            <h2>Google sign-in and friends</h2>
            <p>
              If you choose to sign in, <a href="https://policies.google.com/privacy" rel="noreferrer">Google</a> and{' '}
              <a href="https://firebase.google.com/support/privacy" rel="noreferrer">Firebase Authentication</a> handle sign-in.
              Firebase keeps your account ID and Google profile information, including your email.
              We use your verified identity to sign you in and show your own email on your account page.
              We use an HTTP-only session cookie (<code>__Host-aw-firebase</code>) for up to 14 days.
              Sign out on the Account page to clear the session in this browser.
            </p>
            <p>
              In <a href="https://neon.com/privacy-policy" rel="noreferrer">Neon</a> we store a derived player ID, nickname, registration date, friend list and your
              first signed-in Daily finish per day (date, win or loss, guesses used and points).
              Account history is separate from optional browser saves. We keep it until the account is removed.
              The admin dashboard shows nicknames, sign-up dates, how many Dailies each player finished and aggregate game stats.
            </p>
            <p>
              A friend code works once and expires after 24 hours. The first signed-in person to use it becomes a friend.
              Friends see your nickname and, after they finish, your result for the same Daily.
              Your guesses and email stay off the friends board. Select a friend’s name to remove the connection for both players.
              {email && <> To request account or history deletion, email <a href={`mailto:${email}`}>{email}</a>.</>}
            </p>
          </section>

          <section>
            <h2>What your browser remembers</h2>
            <p>
              We use local storage to remember your privacy choices for up to 180 days
              (<code>aw-privacy-v1</code>). Other local saves are off until you choose them.
            </p>
            <ul>
              <li><strong>Stats</strong> include points, wins, streaks, your last daily result and the last practice game ID we counted (<code>angry-words</code>). Your best streak unlocks Hot Head accessories here. Clearing stats resets those unlocks.</li>
              <li><strong>Goals</strong> stay in this tab (<code>angry-goals-session</code>). If you save stats, this browser also remembers your goals, completion count and most recently rewarded round (<code>angry-goals</code>). Goals reset at midnight UTC.</li>
              <li><strong>Shop</strong> saves Heat, inventory and the last 40 reward references to prevent duplicate credits (<code>angry-shop</code>) when you save stats or remember your player. Turning both options off clears that save.</li>
              <li><strong>Hot Head</strong> can remember your nickname and outfit for future rooms (<code>hot-head-name</code> and <code>hot-head-outfit</code>).</li>
            </ul>
            <p>
              These saves stay in this browser until you turn them off or clear the site’s data. If permission expires, we leave old saves alone until you opt in again.
              Clearing site data also removes your current game and privacy choices. It won’t erase room
              records or leaderboard totals on the server.
            </p>
          </section>

          <section>
            <h2>Optional reminders and play statistics</h2>
            <p>
              If you choose “Remind me” in Account, Firebase Cloud Messaging uses a browser installation ID
              and push subscription to deliver one Daily alert when you haven’t finished. In Neon we link the ID to your player
              ID for 90 days and remove expired registrations on our daily check. This browser remembers the registration
              in <code>aw-reminder-device</code> until you turn it off, clear site data or visit Account after it expires.
              Signing out leaves reminders on. Turn them off in Account or block notifications in your browser.
              A hashed delivery record prevents repeats until the next daily cleanup.
            </p>
            <p>
              When available, “Share play statistics” in Settings allows Google Analytics to count page views,
              solo games started and finished, outcomes and guess counts. Analytics and reminders can use the same Firebase installation ID.
              Google can process cookies, a device identifier, page interactions,
              IP address and browser information. We leave out your guesses, nickname and account ID from game events.
              This option starts off, is separate from ads, and respects Global Privacy Control.
              You can switch it off in Settings. Clear site data to remove remaining browser identifiers.
            </p>
          </section>

          <section>
            <h2>When ads can appear</h2>
            <p>
              <strong>Ads are off by default.</strong> In the US, Canada, Australia and New Zealand, you can turn on
              “Allow Google ads” in Settings and save your choice. We skip ads if your browser blocks storage
              or sends a Global Privacy Control signal.
            </p>
            <p>
              Google AdSense ads can appear below Daily and Practice games and results. Wide screens can also
              show ads on either side. Ads scroll with the page and leave game controls clear.
              Hot Head stays ad-free. We also skip ads in tabs that still hold a Hot Head seat.
            </p>
            <p>
              Where available, the $5 ad-free purchase applies to the signed-in account.
              <a href="https://stripe.com/privacy" rel="noreferrer"> Stripe Checkout</a> collects the payment details.
              We keep the order ID, Stripe transaction references, payment or refund status and dates in Neon
              with your player ID to restore access and handle refunds. We do not receive your full card number.
              You can always decline optional ads for free in Settings.
            </p>
            <p>
              We ask Google for non-personalized ads based on the page and general location. Your browser sends Google your IP address,
              the page URL and browser information. Google and its partners may set or read cookies and use other identifiers to limit repeats, measure ads
              and prevent fraud. Read <a href="https://policies.google.com/technologies/partner-sites" rel="noreferrer">how Google uses information from partner sites</a> or visit <a href="https://myadcenter.google.com/" rel="noreferrer">My Ad Center</a>.
            </p>
          </section>

          <section>
            <h2>Who helps run the game?</h2>
            <p>
              <a href="https://vercel.com/legal/privacy-notice" rel="noreferrer">Vercel</a> hosts the game.
              We use your IP address to limit requests per minute and Vercel’s country code to check whether
              ads are available. We don’t collect precise location.
            </p>
            <p>
              <a href="https://upstash.com/trust/privacy.pdf" rel="noreferrer">Upstash (privacy policy, PDF)</a> handles
              rooms, live updates, word counts and public leaderboard totals. Our providers may process data in other countries,
              including the US. Their own policies cover how long they keep service logs.
            </p>
          </section>

          <section>
            <h2>Your choices and rights</h2>
            <p>
              {operator} operates the game. Where a legal basis is required, we rely on our legitimate interests
              in running the games you choose, keeping results fair and preventing abuse. We rely on your consent
              for optional saves, reminders, play analytics and ads.
            </p>
            <p>
              To withdraw consent, turn off the options you chose and save your changes. This clears the local stats or player profile you switched off. Signing out or clearing local saves leaves account history in place.
              To remove existing cookies, use your browser’s cookie controls.
            </p>
            <PrivacyButton label="Privacy settings" />
            <p>
              Depending on where you live, you can ask to see, correct, delete or transfer your data.
              You may also object to or limit its use and file a complaint with your local privacy authority.
            </p>
            {email && (
              <p>
                For questions, requests or concerns about a child’s information, email <a href={`mailto:${email}`}>{email}</a>.
                Please leave out room codes, cookies and seat keys.
              </p>
            )}
          </section>
        </article>
      </div>
    </main>
  )
}

function Lock() {
  return (
    <svg aria-hidden="true" viewBox="0 0 118 110" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 41-8-5m17-4L12 19m19 7-3-14m62 12 8-13m-1 23 14-9" />
      <g transform="rotate(8 59 56)">
        <path fill="#fff" d="M32 49V32Q33 5 59 5q27 1 27 28v14H74V32q0-15-15-15-14 0-14 16v15Z" />
        <path fill="currentColor" d="M24 49q18-3 75-3l2 48q0 8-7 8l-65 1q-7-1-6-9Z" />
        <path fill="#ffd34b" d="M20 45q1-5 10-5l59-1q8 0 8 6l-1 46q0 6-7 6l-64 1q-7 0-6-8Z" />
        <path stroke="#fff4be" d="m28 61 1-12 18-1" />
        <path fill="currentColor" d="M54 73a9 9 0 1 1 10-1l2 13-14 1Z" />
        <path strokeWidth="5" d="m39 52 11 4m17-1 11-5" />
      </g>
    </svg>
  )
}
