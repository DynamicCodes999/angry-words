import type { Row } from './types.ts'

/** A guess qualifies only after another pass. Exposed lies already have their true marks. */
export function bestVerifiedGuess(rows: readonly Row[]): Row | undefined {
  let best: Row | undefined
  let bestHits = -1
  let bestNear = 0
  for (let i = 0; i < rows.length - 1; i++) {
    const row = rows[i]
    if (row.hiddenLies) continue
    let hits = 0
    let near = 0
    for (const mark of row.marks) {
      if (mark === 'hit') hits++
      if (mark === 'near') near++
    }
    // Keep the first player to earn an exact tie.
    if (hits > bestHits || (hits === bestHits && near > bestNear)) {
      best = row
      bestHits = hits
      bestNear = near
    }
  }
  return best
}
