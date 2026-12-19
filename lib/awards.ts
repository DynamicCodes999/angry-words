import type { PartyPlayer, PartyView } from './types.ts'

type Score = Pick<PartyPlayer, 'id' | 'passes' | 'solves' | 'left'>

/** One title per seat, with shared honors for ties. The scores stay visible beside it. */
export function matchAwards(players: readonly Score[], winner: string | null,
  { usedRevenge, ended }: Pick<PartyView, 'usedRevenge' | 'ended'> = { ended: null }) {
  const titles = new Map<string, string>()
  const mostSolves = Math.max(0, ...players.map(p => p.solves))
  const mostPasses = Math.max(0, ...players.map(p => p.passes))
  for (const { id, passes, solves, left } of players) {
    if (left) continue
    const won = id === winner
    if (usedRevenge?.includes(id)) titles.set(id, 'Grudge of the match')
    else if (!won && ended?.how === 'boom' && id === ended.who) titles.set(id, 'Human fuse')
    else if (solves && !passes) titles.set(id, 'No small talk')
    else if (solves && solves === mostSolves) titles.set(id, won ? 'Norm’s nightmare' : 'Won the spelling bee')
    else if (won && !passes && !solves) titles.set(id, 'Paid to watch')
    else if (won && !solves) titles.set(id, 'Dodged the homework')
    else if (passes && passes === mostPasses) titles.set(id, 'Hot potato pro')
    else if (won) titles.set(id, 'Fireproof')
    else if (solves) titles.set(id, 'Knows too much')
    else if (passes >= 3) titles.set(id, 'Return to sender')
    else titles.set(id, ['Still warming up', 'One and done', 'Double take'][passes])
  }
  return titles
}
