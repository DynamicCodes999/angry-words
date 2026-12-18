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
          <strong>Start with IRATE.</strong> You’ll test three vowels and two common consonants.
          If all five come back gray, try <strong>PUNCH</strong> to check five new letters.
        </p>
        <p>
          <strong>Keep a green R in place.</strong> If WRATH gives you a green R and a yellow A,
          try <strong>ARGUE</strong>. The R stays second and the A moves from third to first.
        </p>
        <p>
          A dashed row means Norm is still hiding a lie. Check it again after your next guess
          before ruling out a letter. On Wild Wednesday, one secret letter stays gray even
          after the correction.
        </p>
      </section>
    </Guide>
  )
}
