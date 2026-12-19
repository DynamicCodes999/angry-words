/** Avoid reporting an uncommon, nonzero word as 0% (or a near sweep as 100%). */
export function shareOf(count: number, total: number) {
  const tenths = Math.round(1000 * count / total)
  if (count > 0 && tenths === 0) return '<0.1%'
  if (count < total && tenths === 1000) return '>99.9%'
  return `${tenths / 10}%`
}

export function resultLine(finishes: number[], mine: number) {
  const total = finishes.reduce((sum, count) => sum + count, 0)
  if (total === 1) return 'One game finished. Word comparisons start at 10.'
  const games = `${total.toLocaleString('en-US')} finished Daily games`
  if (total < 10) return `${games}. Word comparisons start at 10.`
  const solved = mine === 6 ? '' : ` ${shareOf(finishes[mine], total)} solved it in ${mine + 1}.`
  return `Norm won ${shareOf(finishes[6], total)} of ${games}.${solved}`
}
