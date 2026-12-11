import type { Mark, Row } from '@/lib/types'

const TRIES = [0, 1, 2, 3, 4, 5]
const LETTERS = [0, 1, 2, 3, 4]
const SPOKEN: Record<Mark, string> = { hit: 'right spot', near: 'wrong spot', miss: 'not in the word' }

export function Board({ rows, draft }: { rows: Row[]; draft: string }) {
  const justExposed = rows.length - 2
  return (
    <div className="board" role="group" aria-label="Your guesses">
      {TRIES.map((n) => {
        const row = rows[n]
        const word = row?.word ?? (n === rows.length ? draft : '')
        return (
          <div
            className="row"
            key={n}
            data-lying={row && row.hiddenLies > 0 ? '' : undefined}
            data-typing={n === rows.length ? '' : undefined}
          >
            {LETTERS.map((i) => (
              <div
                className="tile"
                // A new letter or a new color makes a new tile, so it pops or flips again.
                key={`${i}${word[i]}${row?.marks[i]}`}
                role="img"
                aria-label={row ? `${word[i]}, ${SPOKEN[row.marks[i]]}` : word[i] || 'empty'}
                data-filled={word[i] ? '' : undefined}
                data-mark={row?.marks[i]}
                data-lied={n === justExposed && row.lies.some(({ at }) => at === i) ? '' : undefined}
              >
                {word[i]}
              </div>
            ))}
            {row && <Note row={row} exposed={n === justExposed && row.lies.length > 0} />}
          </div>
        )
      })}
    </div>
  )
}

/** What someone with a pen would scribble next to the row. */
function Note({ row: { angry, hiddenLies }, exposed }: { row: Row; exposed: boolean }) {
  return (
    <div className="note">
      {angry && <span className="bonus">+50</span>}
      {exposed && <span className="fake">was fake</span>}
      {hiddenLies > 0 && <span>{hiddenLies === 1 ? '1 lie' : `${hiddenLies} lies`}</span>}
    </div>
  )
}
