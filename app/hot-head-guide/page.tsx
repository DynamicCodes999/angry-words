import { getImageProps } from 'next/image'
import { Guide } from '@/components/Guide'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata('/hot-head-guide')

// Keep the optimized source set without the inline style blocked by the page CSP.
const { props: rooftop } = getImageProps({
  src: '/hot-head.png', width: 1200, height: 630, sizes: '(max-width: 740px) 88vw, 650px',
  alt: 'Norm and three players on the Hot Head rooftop at sunset', loading: 'eager',
})

export default function HotHeadGuide() {
  return (
    <Guide
      path="/hot-head-guide"
      title="How to play Hot Head"
      intro="Hot Head is a multiplayer word game for 2 to 8 players. You all chase the same angry word. When Norm lands on you, make a five-letter guess before he blows up and costs you a heart."
    >
      <a className="guide-rooftop" href="/party">
        <img {...rooftop} style={undefined} />
        <span>Play Hot Head <span aria-hidden="true">→</span></span>
      </a>
      <section>
        <h2>Start a room</h2>
        <p>
          Each player needs a phone or computer. Enter a nickname and choose <strong>Create room</strong>.
          Your lobby starts public. Anyone can see your nickname and join from the room list or Quickplay.
          For a private game, open <strong>Room settings</strong>, choose <strong>Private</strong> and save.
          Players already in the room stay.
        </p>
        <p>
          Tap <strong>Send the link</strong> or share the four-letter code. Friends with a code
          can enter it in the lobby and tap <strong>Join</strong>.
          The host can set the seat count, clock and hearts in <strong>Room settings</strong>.
          Maps rotate each round. To stay on Rooftop, Volcano or Boardroom, select it under <strong>Map</strong>.
          For a first game, try two lives and keep the full 75 seconds per turn.
        </p>
        <p>
          Playing solo? <strong>Quickplay</strong> looks for an open casual room. If it starts a new
          one and nobody joins within 10 seconds, bots jump in. <strong>Play vs. Bots</strong> skips the wait.
        </p>
      </section>

      <section>
        <h2>Pass Norm or send him right back</h2>
        <p>
          You can pass Norm with any five-letter word in the game dictionary that nobody has used
          this round. Try <strong>CHAIR</strong> in a pinch. Rejected guesses leave the clock running.
        </p>
        <p>
          An angry guess like <strong>WRATH</strong> that misses puts the next player’s keys in ABC order.
          With three or more players left, it also reverses the passing order. If Maya just passed
          you Norm, you can send him back to her. Two passes in a row can’t both reverse direction.
        </p>
      </section>

      <section>
        <h2>Trust Best when Last looks suspicious</h2>
        <p>
          <strong>Last</strong> shows the latest guess when someone else made it. If you see
          “1 lie” beside it, Norm faked one color. The next accepted guess exposes it.
        </p>
        <p>
          After two guesses, <strong>Best</strong> pins the earlier verified guess with the most
          greens. Yellows break ties. If the last four tiles of <strong>CRATE</strong> are
          green, keep RATE in place and try <strong>IRATE</strong>.
        </p>
      </section>

      <section>
        <h2>Save an angry word for the duck</h2>
        <p>
          Pick up to three traps in your <a href="/locker">Locker</a>. Use one per round
          while someone else has Norm. The free Duck trap
          bounces an ordinary pass back to its sender with a fresh clock and upside-down keys.
          If you’re the target, play an angry word or solve the puzzle to dodge it.
        </p>
        <p>
          In Casual you can spend that round’s trap on the map. Open the rooftop vents to flip a row,
          set off the volcano to shake the keys or jam the boardroom printer to cover letters in ink.
          Type five letters to see your word clearly again. If you get knocked out, tap <strong>Revenge</strong>
          {' '}to trigger the map one extra time during the match.
        </p>
      </section>

      <section>
        <h2>How to win</h2>
        <p>
          Run out of time and you lose a heart. Lose your last one and you’re out.
          The last player standing wins.
        </p>
        <p>
          In <strong>Casual</strong>, a solve normally ends the round with everyone safe.
          From round 3 on, when only two players remain, hearts stop refilling.
          Solve the word to take a heart from your opponent.
        </p>
        <p>
          <strong>Ranked 1v1</strong> is a best-of-three duel against another person. Each player
          starts with two hearts and gets no refills. Solve the word to take a heart from your opponent, or keep
          passing until their clock runs out. Clues and power-ups are off.
        </p>
        <p>
          Down to two players on their last hearts? Watch for the final duel. After the results,
          everyone returns to the same lobby in 20 seconds. Ranked opponents can stay for a private
          Casual game or leave to play someone new.
        </p>
      </section>
    </Guide>
  )
}
