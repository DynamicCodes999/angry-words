import { useEffect, useState } from 'react'
import { resultLine, shareOf } from '@/lib/comparisonText'
import type { Comparison } from '@/lib/leaderboard'
import type { View } from '@/lib/types'

const LABELS = ['1', '2', '3', '4', '5', '6', 'X']
type Board = { day: string; finishes: number[]; comparison?: Comparison }

/** How everyone did on today's daily word, with the player's own bar picked out. */
export function Leaderboard({ view }: { view: View }) {
  const [board, setBoard] = useState<Board | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/leaderboard', { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((board) => board?.day === view.day && setBoard(board))
      // No leaderboard is fine. The rest of the card still works.
      .catch(() => {})
    return () => controller.abort()
  }, [view.day])

  if (!board?.finishes.some(count => count > 0)) return null
  const { finishes, comparison } = board
  const mine = view.status === 'won' ? view.rows.length - 1 : 6
  const most = Math.max(...finishes, 1)
  const total = finishes.reduce((sum, count) => sum + count, 0)
  const worse = finishes.slice(mine + 1).reduce((sum, count) => sum + count, 0)

  return (
    <section className="leaderboard" aria-labelledby="leaderboard">
      <h3 id="leaderboard">Today’s leaderboard</h3>
      <p>{resultLine(finishes, mine)}</p>
      {comparison && <WordComparison view={view} data={comparison} />}
      <details className="heat-details">
        <summary>{mine < 6 && total >= 10 ? `You beat ${shareOf(worse, total)} of today’s scores` : 'Guesses per game'}</summary>
        <ol aria-label="Finished games by guess count">
          {finishes.map((count, i) => (
            <li key={i} data-mine={i === mine ? (mine === 6 ? 'lost' : 'won') : undefined}>
              <span>{LABELS[i]}</span>
              <span className="bar" style={{ '--share': count / most } as React.CSSProperties}>
                {count.toLocaleString('en-US')}
              </span>
            </li>
          ))}
        </ol>
      </details>
    </section>
  )
}

function WordComparison({ view, data }: { view: View; data: Comparison }) {
  const { games, words, bluffs } = data
  // A second tab could have finished a different board while this one loaded.
  if (!view.rows.length || view.rows.length !== Object.keys(words).length ||
    view.rows.some(row => !Object.hasOwn(words, row.word))) return null
  // The answer’s popularity is just the solve rate. Highlight an earlier guess when possible.
  const guesses = view.rows.filter(row => row.word !== view.answer)
  const rarest = guesses.reduce((best, row) => words[row.word] < words[best.word] ? row : best, view.rows[0])
  return (
    <>
      {bluffs && (
        <p>
          {bluffs.mine ? <><b>You caught a lie on every bluff row.</b> That happened in </> : 'Someone caught a lie on every bluff row in '}
          {shareOf(bluffs.perfect, bluffs.games)} of {bluffs.games.toLocaleString('en-US')} games with bluffs.
        </p>
      )}
      <details className="word-comparison">
        <summary>
          <b data-rarity={rarest.rarity}>{rarest.word.toUpperCase()} · {rarest.rarity}</b> · {shareOf(words[rarest.word], games)} of games
        </summary>
        <table>
          <caption>Guesses across {games.toLocaleString('en-US')} finished Daily games today</caption>
          <thead><tr><th>Word</th><th>English rarity</th><th>Used in</th></tr></thead>
          <tbody>
            {view.rows.map(({ word, rarity }) => (
              <tr key={word}>
                <th scope="row">{word.toUpperCase()}</th>
                <td><b data-rarity={rarity}>{rarity}</b></td>
                <td>{shareOf(words[word], games)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
