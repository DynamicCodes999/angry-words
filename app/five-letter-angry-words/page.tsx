import { Guide } from '@/components/Guide'
import { pageMetadata } from '@/lib/seo'
import { WordFinder } from './WordFinder'

export const metadata = pageMetadata('/five-letter-angry-words')

export default function AngryWordGuide() {
  return (
    <Guide
      path="/five-letter-angry-words"
      title="Five-letter angry words"
      intro="Stuck after ANGER? Think of a dirty look, a shove or a sharp reply. All 45 words below count as guesses in the Daily puzzle."
    >
      <WordFinder />
      <section>
        <h2>Picking your next guess</h2>
        <p>
          <strong>Try IRATE first.</strong> It checks three vowels. If the whole row comes back
          gray, PUNCH tests five fresh letters.
        </p>
        <p>
          <strong>Wait for the real colors.</strong> A dashed row still hides a lie.
          Your next accepted guess <a href="/faq#spot-the-lie">reveals the fake tiles</a>.
          On Wild Wednesday, one secret letter still looks gray after the correction.
        </p>
        <p>
          <strong>Say WRATH comes back with a green R and a yellow A.</strong> Put R in box 2
          and type A under Include letters. You’ll see four words. You’ve tried WRATH, and
          IRATE and BRAWL both leave A in the same spot. Try <strong>ARGUE</strong> to move
          A to the front and test G, U and E.
        </p>
      </section>
    </Guide>
  )
}
