import { memo } from 'react'
import { judgeCall, type Calls } from '@/lib/calls'
import { cipherGlyph } from '@/lib/tricks'
import type { Mark, Row } from '@/lib/types'

const LETTERS = [0, 1, 2, 3, 4]
const SPOKEN: Record<Mark, string> = { hit: 'right spot', near: 'wrong spot', miss: 'not in the word' }

type Props = {
  rows: Row[]
  draft: string
  size?: number
  bonus?: number
  active?: boolean
  invalid?: number
  echo?: boolean
  cipher?: number
  room?: boolean
  exposedRow?: number
  calls?: Calls
  onCall?: (column: number) => void
}

/** Keep row keys stable when another guess arrives. */
export const Board = memo(function Board({ rows, draft, size = 6, bonus = 0, active = true, invalid = 0, echo = false, cipher, room = false, exposedRow, calls, onCall }: Props) {
  const justExposed = exposedRow ?? rows.length - 2
  return (
    <div className="board" role="group" aria-label={room ? 'Room guesses' : 'Your guesses'}>
      {Array.from({ length: size }, (_, n) => {
        const row = rows[n]
        const typing = n === rows.length
        const word = row?.word ?? (typing ? draft : '')
        const corrected = n === justExposed ? row.lies : []
        const award = row?.angry ? bonus : 0
        const pick = calls?.[n]
        const verdict = row && judgeCall(row, pick)
        const choose = row?.hiddenLies && n === rows.length - 1 && !room ? onCall : undefined
        return (
          <div
            className="row"
            key={n}
            data-lying={row?.hiddenLies || undefined}
            data-typing={typing || undefined}
            data-empty={n > rows.length || undefined}
            data-invalid={typing && invalid ? invalid % 2 : undefined}
          >
            {LETTERS.map((i) => {
              const lied = corrected.some(({ at }) => at === i)
              const call = i === pick ? verdict : undefined
              const label = row ? `${word[i]}, ${lied ? 'corrected to ' : ''}${SPOKEN[row.marks[i]]}` : word[i] || 'empty'
              const shown = typing && cipher !== undefined && word[i] ? cipherGlyph(word[i], cipher) : word[i]
              return (
                <div
                  className="tile"
                  key={`${i}${word[i]}${row?.marks[i]}`}
                  role={choose ? undefined : 'img'}
                  aria-label={choose ? undefined : call ? `${label}, bluff ${call}` : label}
                  data-call={call}
                  data-filled={word[i] ? '' : undefined}
                  data-echo={echo && typing && !word[i] ? draft.at(-1) : undefined}
                  data-next={active && typing && i === word.length || undefined}
                  data-mark={row?.marks[i]}
                  data-lied={lied || undefined}
                >
                  {choose ? <span aria-hidden="true">{shown}</span> : shown}
                  {choose && (
                    <button className="link call-tile" type="button" aria-pressed={i === pick}
                      aria-label={`Call tile ${i + 1} a lie. ${label}`}
                      onPointerDown={event => event.preventDefault()} onClick={() => choose(i)} />
                  )}
                  {call && <span aria-hidden="true" className="call-mark">
                    {call === 'pending' ? '?' : call === 'caught' ? '✓' : '×'}
                  </span>}
                </div>
              )
            })}
            {row && (award > 0 || corrected.length > 0 || row.hiddenLies > 0) && (
              <div className="note">
                {award > 0 && <span className="bonus">+{award}</span>}
                {corrected.length > 0 && <span className="fake">{corrected.length === 1 ? 'Fake' : '2 fakes'}</span>}
                {row.hiddenLies > 0 && <span>{row.hiddenLies === 1 ? '1 lie' : `${row.hiddenLies} lies`}</span>}
              </div>
            )}
            {!room && row?.rarity && <span className="rarity" data-rarity={row.rarity}>
              <svg aria-hidden="true" viewBox="0 0 32 24" fill="currentColor" stroke="var(--ink)" strokeWidth="1.7" strokeLinejoin="round">
                <path d="M3 8L9 2H23L29 8L16 22Z" />
                <path fill="none" strokeWidth="1.2" d="M3 8H29M9 2L12 8L16 22L21 8L23 2M12 8L16 2L21 8" />
                <path fill="white" stroke="none" d="M5 7L9 3L10.5 7Z" />
              </svg>
              <b>{row.rarity}</b>
            </span>}
            {row?.by && <div className="by" title={row.by}>{row.by}</div>}
          </div>
        )
      })}
    </div>
  )
})
