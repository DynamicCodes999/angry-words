import { memo } from 'react'
import { judgeCall, type Calls } from '@/lib/calls'
import { cipherGlyph, type Prank } from '@/lib/tricks'
import type { Mark, Row } from '@/lib/types'
import { HAIR, INK, mustachePath } from './normArt'
import './prank-effects.css'

const LETTERS = [0, 1, 2, 3, 4]
const SPOKEN: Record<Mark, string> = { hit: 'right spot', near: 'wrong spot', miss: 'not in the word' }

/** The keyboard and the draft wear the same disguise. Keep the letter
 * available to screen readers without changing the value of the key. */
export function letterFace(letter: string, cipher?: number, prank?: Prank) {
  if (cipher !== undefined) return cipherGlyph(letter, cipher)
  if (prank !== 'mustache' || !/^[aeiou]$/i.test(letter)) return letter
  return (
    <>
      <span className="sr-only">{letter}</span>
      <svg className="prank-whiskers" viewBox="40 106 120 48" aria-hidden="true" strokeLinejoin="round">
        <path d={mustachePath(false)} stroke="#fff3d6" strokeWidth="14" />
        <path d={mustachePath(false)} fill={HAIR} stroke={INK} strokeWidth="5" />
        <path d="M65 131Q73 122 85 122M115 122Q127 122 135 131" fill="none" stroke="#b78764" strokeWidth="4" strokeLinecap="round" />
      </svg>
    </>
  )
}

type Props = {
  rows: Row[]
  draft: string
  size?: number
  bonus?: number
  active?: boolean
  invalid?: number
  echo?: boolean
  cipher?: number
  prank?: Prank
  room?: boolean
  exposedRow?: number
  calls?: Calls
  onCall?: (column: number) => void
}

/** Keep row keys stable when another guess arrives. */
export const Board = memo(function Board({ rows, draft, size = 6, bonus = 0, active = true, invalid = 0, echo = false, cipher, prank, room = false, exposedRow, calls, onCall }: Props) {
  const justExposed = exposedRow ?? rows.length - 2
  return (
    <div className="board" role="group" aria-label={room ? 'Room guesses' : 'Your guesses'}>
      {Array.from({ length: size }, (_, n) => {
        const row = rows[n]
        const typing = n === rows.length
        const word = row?.word ?? (typing ? draft : '')
        const corrected = n === justExposed ? row.lies : []
        // Older bonuses are already in the Heat total. Keep that margin for lies.
        const award = row?.angry && (room || n === rows.length - 1) ? bonus : 0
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
              const shown = typing && word[i] ? letterFace(word[i], cipher, prank) : word[i]
              const next = active && typing && i === word.length
              return (
                <div
                  className="tile"
                  key={`${i}${word[i]}${row?.marks[i]}`}
                  role={choose ? undefined : 'img'}
                  aria-label={choose ? undefined : call ? `${label}, bluff ${call}` : label}
                  data-call={call}
                  data-filled={word[i] ? '' : undefined}
                  data-echo={echo && typing && !word[i] ? draft.at(-1) : undefined}
                  data-next={next || undefined}
                  data-mark={row?.marks[i]}
                  data-lied={lied || undefined}
                >
                  {choose ? <span aria-hidden="true">{shown}</span> : shown}
                  {next && prank === 'zipper' && (
                    <svg className="prank-pull" viewBox="0 0 32 36" aria-hidden="true" fill="#fff5d4" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round">
                      <path d="M4 4L13 9H19L28 4L25 15Q16 20 7 15Z" />
                      <path fill="#ffae24" fillRule="evenodd" d="M12 14H20L23 29Q23 32 16 32T9 29ZM14 28H18L17 23H15Z" />
                      <path d="M13 8H19V17H13Z" />
                    </svg>
                  )}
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
      {prank === 'seesaw' && (
        <svg className="prank-pivot" viewBox="0 0 300 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M135 21L149 6Q150 5 152 7L165 21Z" fill="#ffcd3f" />
          <path d="M130 21H171M150 15V16" />
          <path d="M248 7L253 18M266 6L277 15M284 4L295 8" strokeWidth="4" />
        </svg>
      )}
    </div>
  )
})
