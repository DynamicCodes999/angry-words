import { memo, useMemo } from 'react'
import { bestVerifiedGuess } from '@/lib/bestGuess'
import type { Row } from '@/lib/types'

const spoken = { hit: 'right spot', near: 'wrong spot', miss: 'miss' }

/** Keep corrected marks in view while the room scrolls through new guesses. */
export const BestGuess = memo(function BestGuess({ rows }: { rows: Row[] }) {
  const best = useMemo(() => bestVerifiedGuess(rows), [rows])
  if (!best) return null

  const greens = best.marks.filter(mark => mark === 'hit').length
  const letters = best.marks.map((mark, i) => `${best.word[i].toUpperCase()}, ${spoken[mark]}`)
  const author = best.by ? ` by ${best.by}` : ''
  const summary = `Best verified guess${author}. ${best.word.toUpperCase()}. ${greens} of 5 in the right spot. ${letters.join('. ')}.`

  return (
    <div className="best-guess" role="img" aria-label={summary}>
      <strong>
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M11 2 15 9 23 10 17 15 18 23 11 19 4 22 6 14 1 8 9 8Z"
            stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill="#ffce37" />
        </svg>
        Group best
      </strong>
      <span className="best-author" title={best.by}>{best.by}</span>
      <span className="best-letters">
        {best.marks.map((mark, i) => <span key={i} className="tile" data-mark={mark}>{best.word[i]}</span>)}
      </span>
      <span className="best-greens">{greens}/5</span>
    </div>
  )
})
