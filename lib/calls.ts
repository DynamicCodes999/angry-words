import type { Row } from './types.ts'

/** One optional tile prediction per row, kept in this game tab only. */
export type Calls = Partial<Record<number, number>>

export function judgeCall(row: Row, at?: number) {
  if (at === undefined || !row.word[at]) return
  if (row.hiddenLies) return 'pending'
  if (row.lies.length) return row.lies.some(lie => lie.at === at) ? 'caught' : 'missed'
}

export function callRecord(rows: Row[], calls: Calls) {
  let caught = 0
  let total = 0
  for (const [index, row] of rows.entries()) {
    const result = judgeCall(row, calls[index])
    if (result === 'caught') caught++
    if (result === 'caught' || result === 'missed') total++
  }
  return total ? `Bluffs caught · ${caught}/${total}` : ''
}
