import { memo, useEffect, useEffectEvent, useMemo } from 'react'
import type { Prank } from '@/lib/tricks'
import type { Mark, Row } from '@/lib/types'
import { letterFace } from './Board'
import { Mark as Icon } from './Menu'

type Props = {
  rows: Row[]
  dropped: boolean
  cipher?: number
  prank?: Prank
  scramble?: number
  onPress: (key: string) => void
  ready: boolean
  disabled?: boolean
}

/** Typing replaces a rejected word. Backspace still edits it one letter at a time. */
export function editDraft(draft: string, key: string, invalid: number) {
  if (key === 'delete') return draft.slice(0, -1)
  if (draft.length < 5) return draft + key
  return invalid ? key : draft
}

/** Hardware and on-screen keys follow the same rules in either mode. Keep
 * native Enter activation for links and buttons that have keyboard focus. */
export function useGameKeys(press: (key: string) => void) {
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    if (document.querySelector('dialog[open]') || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
    const key = event.key.toLowerCase()
    if (key !== 'enter' && key !== 'backspace' && !/^[a-z]$/.test(key)) return
    if (key === 'enter' && event.target instanceof Element && event.target.closest('button, a, summary')) return
    event.preventDefault()
    if (event.repeat && key !== 'backspace') return
    if (document.activeElement instanceof HTMLButtonElement || document.activeElement instanceof HTMLAnchorElement) document.activeElement.blur()
    press(key === 'backspace' ? 'delete' : key)
  })

  useEffect(() => {
    const handle = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [])
}

/** Dropping it puts the keys in the wrong order. Real keyboards are not affected. */
export const Keyboard = memo(function Keyboard({ rows, dropped, cipher, prank, scramble, onPress, ready, disabled }: Props) {
  const marks = useMemo(() => bestMarks(rows), [rows])
  const layout = useMemo(
    () => (scramble !== undefined ? scrambledLayout(scramble) : dropped ? DROPPED : NORMAL),
    [scramble, dropped],
  )
  return (
    <div className="keyboard" role="group" aria-label="Keyboard"
      data-dropped={dropped || undefined}
      data-cipher={cipher !== undefined || undefined}
      data-scrambled={scramble !== undefined || undefined}>
      {layout.map((keys) => (
        <div className="keys" key={keys[0]}>
          {keys.map((key) => {
            const scrambled = cipher !== undefined && key.length === 1
            return (
              <button
                key={key}
                type="button"
                className="key"
                disabled={disabled}
                data-mark={marks.get(key)}
                data-ready={key === 'enter' && ready || undefined}
                data-wide={key.length > 1 || undefined}
                aria-label={key === 'delete' ? 'Delete' : scrambled ? key.toUpperCase() : undefined}
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => onPress(key)}
              >
                {key === 'delete' ? <Icon name="erase" /> : <span>{letterFace(key, scrambled ? cipher : undefined, prank)}</span>}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
})

const NORMAL = [[...'qwertyuiop'], [...'asdfghjkl'], ['enter', ...'zxcvbnm', 'delete']]
const DROPPED = [[...'abcdefghij'], [...'klmnopqrs'], ['enter', ...'tuvwxyz', 'delete']]
const LETTERS = [...'abcdefghijklmnopqrstuvwxyz']

function scrambledLayout(seedInput: number): string[][] {
  const letters = [...LETTERS]
  let seed = (Math.imul(seedInput + 1, 2654435761) ^ 0x9e3779b9) >>> 0
  for (let i = letters.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor((seed / 4294967296) * (i + 1))
    const tmp = letters[i]
    letters[i] = letters[j]
    letters[j] = tmp
  }
  return [
    letters.slice(0, 10),
    letters.slice(10, 19),
    ['enter', ...letters.slice(19), 'delete'],
  ]
}

function bestMarks(rows: Row[]) {
  const best = new Map<string, Mark>()
  for (const wanted of ['miss', 'near', 'hit'] as const) {
    for (const { word, marks } of rows) {
      marks.forEach((mark, i) => mark === wanted && best.set(word[i], mark))
    }
  }
  return best
}
