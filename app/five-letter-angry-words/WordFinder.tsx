'use client'

import { useRef, useState } from 'react'
import { WORD_IDEA_GROUPS } from '@/lib/wordIdeas'
import styles from './finder.module.css'

function includesLetters(word: string, letters: string) {
  // Consume each match so LL finds BULLY but skips BRAWL.
  for (const letter of letters) {
    if (!word.includes(letter)) return false
    word = word.replace(letter, '')
  }
  return true
}

export function WordFinder() {
  const [letters, setLetters] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const groups = WORD_IDEA_GROUPS.map(({ theme, pool }) => ({
    theme,
    words: pool.filter(word => includesLetters(word, letters)).sort(),
  }))
  const count = groups.reduce((total, group) => total + group.words.length, 0)

  function clear() {
    setLetters('')
    input.current?.focus()
  }

  return (
    <div className={styles.finder}>
      <div className={styles.filter}>
        <label htmlFor="included-letters">Include letters</label>
        <span role="status">{count} {count === 1 ? 'word' : 'words'}</span>
        <input
          id="included-letters" ref={input} value={letters} aria-describedby="letter-help"
          autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
          onChange={event => setLetters(event.target.value.toLowerCase().replace(/[^a-z]/g, '').slice(0, 5))}
          onKeyDown={event => { if (event.key === 'Escape') clear() }}
        />
        <button type="button" disabled={!letters} onClick={clear}>Clear</button>
        <p id="letter-help">Any order. Try LL to find words with two Ls.</p>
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
