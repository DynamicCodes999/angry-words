import { wordNumber } from '@/lib/days'
import type { Bluff } from '@/lib/tricks'
import type { View } from '@/lib/types'
import { AnswerTiles, Mark } from './Menu'

// Only imitate the results. Mounting Results would actually award Heat and advance goals.
export function WinBluff({ day, daily, rows }: Pick<View, 'day' | 'daily' | 'rows'>) {
  const guess = rows.at(-1)!
  // No Lies Sunday keeps the board honest, even during the fake results.
  const green = guess.marks.every(mark => mark === 'hit')
  return (
    <section className="results bluff-results" aria-label="Results" data-outcome={green ? 'won' : 'neutral'}>
      <div className="receipt">
        <span>{daily ? `Daily word #${wordNumber(day)}` : 'Practice word'}</span>
        <b><Mark name="bolt" /> +500 Heat</b>
      </div>
      <h2>You got it in {rows.length}!</h2>
      <AnswerTiles word={guess.word} />
      <p>{daily ? 'Nice solve. Saving your streak…' : 'Nice solve. Ready for another?'}</p>
      <div className="actions">
        <button type="button" className="primary" disabled>{daily ? 'Play practice' : 'Next word'}</button>
        <button type="button" disabled><Mark name="share" /> Share</button>
      </div>
    </section>
  )
}

// Wipe and double happen on the grid itself. Norm announces the other notes.
export function BluffNote({ effect, word }: { effect: Exclude<Bluff, 'win'>; word?: string }) {
  if (effect === 'wipe' || effect === 'double') return null
  const [title, detail] = {
    loss: ['Game over', 'Norm wins'],
    ban: ['Suspended', 'Signed, Norm'],
    spoiler: ['The answer', 'PIZZA'],
    quit: ['Back in 5', 'maybe.'],
    noise: ['Too loud!', word],
  }[effect]

  return (
    <div className="bluff-note" aria-hidden="true">
      <svg viewBox="0 0 56 42" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        {effect === 'noise' ? (
          <>
            <path fill="#fff" d="m11 23 5 14 7-2-5-14Z" />
            <path fill="#ff6242" d="M13 15 34 5l1 27-22-7H6Q1 21 5 15Z" />
            <path d="m13 16 .5 8M43 18l10-1m-11-7 6-6m-5 21 7 5" />
          </>
        ) : effect === 'loss' ? (
          <>
            <path fill="#ffce33" d="M15 5 4 6q2 13 14 14m23-15 11 1q-1 12-14 14M14 3l28 1q-2 20-11 22l1 7 7 2v4H17v-4l8-2 1-7Q14 23 14 3Z" />
            <path d="m23 14 4 4 6-8" />
          </>
        ) : (
          <path fill="#ffce33" d="M34 2 11 24l14-1-4 17 24-24-15 2Z" />
        )}
      </svg>
      <strong>{title}</strong>
      <span>{detail}</span>
    </div>
  )
}
