'use client'

import { useRef, useState } from 'react'
import type { BluffExample } from '@/lib/bluffLesson'
import type { Mark } from '@/lib/types'

const colors: Record<Mark, string> = { hit: 'green', near: 'yellow', miss: 'gray' }

export function BluffLesson({ examples }: { examples: BluffExample[] }) {
  const [index, setIndex] = useState(0)
  const [pick, setPick] = useState<number | null>(null)
  const firstTile = useRef<HTMLButtonElement>(null)
  const { answer, word, truth, shown, explanation } = examples[index]
  const revealed = pick !== null

  function start(next: number) {
    setIndex(next)
    setPick(null)
    firstTile.current?.focus()
  }

  return (
    <div className="bluff-lesson">
      <p>Use the practice answer to pick the one tile with the wrong color.</p>
      <div className="bluff-question" aria-live="polite" aria-atomic="true">
        <span>Row {index + 1} of {examples.length}</span>
        <strong>Answer <mark>{answer.toUpperCase()}</mark></strong>
      </div>
      <div className="bluff-tiles" role="group" aria-label={`Guess ${word.toUpperCase()}, answer ${answer.toUpperCase()}`}>
        {(revealed ? truth : shown).map((color, i) => {
          const corrected = revealed && truth[i] !== shown[i]
          return (
            <button type="button" key={i} className="tile" data-mark={color} data-lied={corrected || undefined}
              ref={i === 0 ? firstTile : undefined}
              aria-label={`Tile ${i + 1}, ${word[i].toUpperCase()}, ${colors[color]}${corrected ? ', corrected' : ''}`}
              aria-disabled={revealed} tabIndex={revealed ? -1 : 0}
              onClick={() => { if (!revealed) setPick(i) }}>
              {word[i]}
              <span aria-hidden="true">{colors[color]}</span>
            </button>
          )
        })}
      </div>
      <p role="status">
        {revealed && <><strong>{truth[pick] !== shown[pick] ? 'Caught him!' : 'That tile was honest.'}</strong> {explanation}</>}
      </p>
      {revealed && (
        <div className="bluff-actions">
          <button type="button" onClick={() => start(index)}>Try again</button>
          <button type="button" onClick={() => start((index + 1) % examples.length)}>
            {index === examples.length - 1 ? 'Start over' : 'Next row'} <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </div>
  )
}
