'use client'

import { useRef, useState } from 'react'
import { findWords } from '@/lib/wordFinder'
import styles from './finder.module.css'

const emptyGreens = ['', '', '', '', '']
const clean = (value: string) => value.toLowerCase().replace(/[^a-z]/g, '').slice(0, 5)

export function WordFinder() {
  const [letters, setLetters] = useState('')
  const [greens, setGreens] = useState(emptyGreens)
  const input = useRef<HTMLInputElement>(null)
  const groups = findWords(letters, greens)
  const count = groups.reduce((total, group) => total + group.words.length, 0)

  function clear() {
    setLetters('')
    setGreens(emptyGreens)
    input.current?.focus()
  }

  return (
    <div className={styles.finder}>
      <div className={styles.filter} onKeyDown={event => { if (event.key === 'Escape') clear() }}>
        <div>
          <label htmlFor="included-letters">Include letters</label>
          <input
            id="included-letters" ref={input} value={letters} aria-describedby="letter-help"
            autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
            onChange={event => setLetters(clean(event.target.value))}
          />
          <p id="letter-help">Any order. LL means two Ls, greens included.</p>
        </div>
        <fieldset>
          <legend>Green positions</legend>
          <div className={styles.greens}>
            {greens.map((green, i) => (
              <input
                key={i} value={green} maxLength={1} placeholder={String(i + 1)}
                aria-label={`Green letter in position ${i + 1}`}
                autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
                onFocus={event => event.target.select()}
                onChange={event => setGreens(greens.map((letter, j) => i === j ? clean(event.target.value) : letter))}
              />
            ))}
          </div>
          <p>Leave unknown spots blank.</p>
        </fieldset>
        <div className={styles.summary}>
          <span role="status">{count} {count === 1 ? 'word' : 'words'}</span>
          <button type="button" disabled={!letters && !greens.some(Boolean)} onClick={clear}>Clear</button>
        </div>
      </div>
      {count === 0 && <p>No matches in this list. Try fewer letters.</p>}
      {groups.map(({ theme, words }) => words.length > 0 && (
        <section key={theme}>
          <h2>{theme}</h2>
          <ul role="list">
            {words.map(word => <li key={word}>{word.toUpperCase()}</li>)}
          </ul>
        </section>
      ))}
    </div>
  )
}
