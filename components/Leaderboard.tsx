import { useEffect, useState } from 'react'
import type { View } from '@/lib/types'

const LABELS = ['1', '2', '3', '4', '5', '6', 'X']

/** How everyone did on today's daily word, with the player's own bar picked out. */
export function Leaderboard({ view }: { view: View }) {
  const [finishes, setFinishes] = useState<number[] | null>(null)

  useEffect(() => {
    fetch('/api/leaderboard')
      .then((response) => (response.ok ? response.json() : null))
      .then((board) => board?.day === view.day && setFinishes(board.finishes))
      // No leaderboard is fine. The rest of the card still works.
      .catch(() => {})
  }, [view.day])

  if (!finishes || !finishes.some(count => count > 0)) return null
  const mine = view.status === 'won' ? view.rows.length - 1 : 6
  const most = Math.max(...finishes, 1)

  return (
    <section className="leaderboard" aria-labelledby="leaderboard">
      <h3 id="leaderboard">Today's leaderboard</h3>
      <p>{howYouDid(finishes, mine)}</p>
      <ol>
        {finishes.map((count, i) => (
          <li key={i} data-mine={i === mine ? (mine === 6 ? 'lost' : 'won') : undefined}>
            <span>{LABELS[i]}</span>
            <span className="bar" style={{ '--share': count / most } as React.CSSProperties}>
              {count.toLocaleString('en-US')}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function howYouDid(finishes: number[], mine: number) {
  const players = finishes.reduce((sum, count) => sum + count, 0)
  if (players === 1) return "One result recorded today."
  const everyone = `${players.toLocaleString('en-US')} people have finished today`
  if (mine === 6) return `${everyone}. Norm beat ${percent(finishes[6], players)} of them, you included.`
  // Anyone who needed more guesses, or lost, did worse.
  const worse = finishes.slice(mine + 1).reduce((sum, count) => sum + count, 0)
  return `${everyone}. You did better than ${percent(worse, players - 1)} of them.`
}

const percent = (part: number, whole: number) => `${Math.round((100 * part) / whole)}%`
