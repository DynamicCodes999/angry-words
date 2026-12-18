import { useRef } from 'react'
import { wordIdeas } from '@/lib/wordIdeas'
import { Mark } from './Menu'
import './word-ideas.css'

type Props = {
  day: string
  used: string[]
  disabled: boolean
  onPick: (word: string) => void
}

export function WordIdeas({ day, used, disabled, onPick }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Filling later rows would skip Norm's typing tricks.
  const firstRow = used.length === 0

  function pick(word: string) {
    if (disabled || !firstRow) return
    dialog.current?.close()
    onPick(word)
  }

  return (
    <>
      <button type="button" className="word-ideas-trigger" disabled={disabled}
        aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <Mark name="pencil" /> Word ideas
      </button>
      <dialog ref={dialog} className="word-ideas" aria-labelledby="word-ideas-title" aria-describedby="word-ideas-help">
        <button type="button" className="link close" aria-label="Close word ideas" onClick={() => dialog.current?.close()}>
          <Mark name="close" />
        </button>
        <h2 id="word-ideas-title">Word ideas</h2>
        <p id="word-ideas-help">{firstRow
          ? 'Pick a word to fill the first row. Press Enter to guess.'
          : 'Go back to the board to type your guess.'}</p>
        {wordIdeas(day, used).map(({ theme, words }) => (
          <section key={theme}>
            <h3>{theme}</h3>
            <div className="word-ideas-pair">
              {words.map(word => firstRow
                ? <button type="button" key={word} disabled={disabled} onClick={() => pick(word)}>{word}</button>
                : <strong key={word}>{word}</strong>)}
            </div>
          </section>
        ))}
        <p><a href="/five-letter-angry-words" target="_blank" rel="noreferrer">
          Browse all 45 word ideas<span className="sr-only"> (opens in a new tab)</span>
        </a></p>
        {!firstRow && <form method="dialog"><button type="submit" className="primary">Back to board</button></form>}
      </dialog>
    </>
  )
}
