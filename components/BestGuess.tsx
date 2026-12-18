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
        Best
      </strong>
      <span className="best-author" title={best.by}>{best.by}</span>
      <span className="best-letters">
        {best.marks.map((mark, i) => <span key={i} className="tile" data-mark={mark}>{best.word[i]}</span>)}
      </span>
      <span className="best-greens">{greens}/5</span>
    </div>
  )
})

/** Shows the most recent pass made by another player so everyone sees what just happened. */
export const LastGuess = memo(function LastGuess({ row }: { row?: Row }) {
  if (!row) return null
  const author = row.by ? ` by ${row.by}` : ''
  const letters = row.marks.map((mark, i) => `${row.word[i].toUpperCase()}, ${spoken[mark]}`)
  const tag = row.hiddenLies > 0 ? (row.hiddenLies === 1 ? '1 lie' : `${row.hiddenLies} lies`) : `${row.marks.filter(m => m === 'hit').length}/5`
  const summary = `Last guess${author}. ${row.word.toUpperCase()}. ${tag}. ${letters.join('. ')}.`
  return (
    <div className="best-guess last-guess" role="img" aria-label={summary}>
      <strong>Last</strong>
      <span className="best-author" title={row.by}>{row.by}</span>
      <span className="best-letters">
        {row.marks.map((mark, i) => <span key={i} className="tile" data-mark={mark}>{row.word[i]}</span>)}
      </span>
      <span className={row.hiddenLies > 0 ? 'last-lie-tag' : 'best-greens'}>{tag}</span>
    </div>
  )
})

const LIVE_SLOTS = [0, 1, 2, 3, 4]

/** Keep the active player's draft separate from scored rows. */
export const LiveTyping = memo(function LiveTyping({ name, letters }: { name?: string; letters: string }) {
  if (!name) return null
  const action = letters ? 'Typing' : 'Thinking'
  // Announce the start and the complete word, not every keystroke.
  const status = letters.length === 5 ? `${name} typed ${letters.toUpperCase()}` : `${name} is ${action.toLowerCase()}`
  return (
    <div className="best-guess live-typing">
      <span className="sr-only" role="status">{status}</span>
      {letters.length > 0 && letters.length < 5 && (
        <span className="sr-only">Current letters {letters.toUpperCase().split('').join(' ')}</span>
      )}
      <span className="live-author" aria-hidden="true">
        <span className="best-author" title={name}>{name}</span>
        <span>{action}…</span>
      </span>
      <span className="best-letters" aria-hidden="true">
        {LIVE_SLOTS.map(i => (
          <span
            key={i}
            className="tile"
            data-filled={letters[i] ? '' : undefined}
            data-next={i === letters.length ? '' : undefined}
          >
            {letters[i] ?? ''}
          </span>
        ))}
      </span>
    </div>
  )
})
