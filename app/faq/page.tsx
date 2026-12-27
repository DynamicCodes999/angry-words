import { Guide } from '@/components/Guide'
import { pageMetadata } from '@/lib/seo'
import { bluffLesson } from '@/lib/bluffLesson'
import { BluffLesson } from './BluffLesson'
import './faq.css'

export const metadata = pageMetadata('/faq')

const FAQS = [
  {
    q: 'What is Angry Words?',
    a: 'It’s a free daily word game. You get six tries to find a five-letter word about anger or conflict. Norm, the guy with the mustache, can fake tile colors, flip the board and scramble your keys.',
  },
  {
    q: 'Which five-letter words count?',
    a: 'Try a feeling like IRATE, an action like SHOVE or something you might say in a fight, like TAUNT. Word ideas above the Daily keyboard gives you six starting points. A rejected guess costs no tries.',
  },
  {
    q: 'Can I play more than once a day?',
    a: 'Yes. After you finish the Daily, choose Play practice for as many new puzzles as you like. Practice accepts any five-letter word in the game dictionary. The answers still fit the theme and your Daily streak stays put.',
  },
  {
    q: 'How do I call Norm’s bluff?',
    a: 'Tap the tile you suspect in the dashed row. Tap again to clear your pick. Your next accepted guess reveals the lie. Catch Norm on row two or three and he skips the next typing trick. A wrong call costs no points.',
  },
  {
    q: 'Which days have special rules?',
    a: 'On Wild Wednesday, one secret letter stays gray on every wrong guess, even after corrections. Petty Friday puts two lies in rows two through five and pays 200 extra Heat for a win. Saturday doubles points. On No Lies Sunday, all the colors are real.',
  },
  {
    q: 'What do the diamonds beside my guesses mean?',
    a: 'A diamond estimates how often your word appears in English subtitles. The tiers go from Common to Uncommon, Rare, Epic and Legendary. A rare word earns bragging rights. Its tile colors and points follow the same rules.',
  },
  {
    q: 'How do I keep my streak rewards?',
    a: 'Turn on Save local stats & shop in Settings. Three Daily wins in a row unlock Lightning cuffs. More gear unlocks at 5, 7, 14, 30 and 60 days. Missing a day won’t take your gear away. Clearing your local stats will.',
  },
  {
    q: 'What can I spend Heat on?',
    a: 'Spend Heat on outfits, Hot Head traps and power-ups. A Truth Lens exposes a hidden lie. Truth Serum keeps Norm honest for two guesses in Daily or Practice, or three turns in Casual Hot Head. A Prank Shield cancels a typing trick.',
  },
  {
    q: 'How do I play Angry Words with friends?',
    a: 'Choose Hot Head and create a room. Rooms start public. To keep new players from joining through Quickplay or the room list, open Room settings, choose Private and save. Share the link or four-letter code with up to seven friends.',
  },
  {
    q: 'When does the daily word reset?',
    a: 'Everyone gets a new Daily at midnight UTC. Norm rests each typing trick and fake-out for at least two full days before using it again. Each Practice puzzle gets its own mix.',
  },
] as const

export default function FaqPage() {
  return (
    <Guide path="/faq" title="How to play Angry Words" questions={FAQS}
      intro="Find the angry five-letter word in six tries. Green means right spot, yellow means wrong spot and gray means no match. Norm can fake any of those colors.">
      <section id="spot-the-lie">
        <h2>Can you spot the fake tile?</h2>
        <BluffLesson examples={bluffLesson} />
        <noscript>
          <ul>
            {bluffLesson.map(({ word, answer, explanation }) => (
              <li key={word}><strong>{word.toUpperCase()} against {answer.toUpperCase()}.</strong> {explanation}</li>
            ))}
          </ul>
        </noscript>
        <p>
          In Daily, tap a tile in the dashed row to call Norm’s bluff. Your next accepted guess
          corrects the colors and circles the lie in red.
        </p>
      </section>
      <section>
        <h2>What can I trust in a real game?</h2>
        <p>
          Say you open with <strong>IRATE</strong> and the middle three tiles turn green.
          You’ve got <strong>_RAT_</strong>. Norm can’t fake a green on the first guess.
          Try <strong>WRATH</strong> to keep those three letters and test both ends.
        </p>
        <p>
          Two copies of a letter can earn different colors. Try <strong>TAUNT</strong> against
          <strong> FIGHT</strong>. The last T goes green first. That uses up the only T in
          FIGHT, so the first T goes gray. Both tiles are telling the truth.
        </p>
        <p>
          For your own guesses, put the greens you trust into the <a href="/five-letter-angry-words">word finder</a>.
          On Wild Wednesday, keep an open mind about gray tiles. One letter stays hidden even after a correction.
        </p>
      </section>
      <section>
        <h2>Frequently asked questions</h2>
        {FAQS.map(item => (
          <details className="faq-answer" key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </section>
      <section>
        <h2>Play with friends</h2>
        <p>
          Pick an outfit in your <a href="/locker">Locker</a>, spend Heat at <a href="/shop">Conrad’s Legit Shop</a>
          {' '}or start a <a href="/party">Hot Head room</a> with friends. You can play as a guest.
        </p>
      </section>
    </Guide>
  )
}
