import type { PartyView } from './types.ts'

type Match = Pick<PartyView, 'status' | 'ended' | 'players' | 'round'>

/** Ranked starts in knockout. Casual gives players two opening rounds to earn
 * hearts, then makes every word cost a life once only two players remain. */
export function isKnockout(match: {
  settings?: { rated?: boolean }
  round: number
  players: readonly { left: boolean; out: boolean }[]
}) {
  return !!match.settings?.rated ||
    (match.round >= 3 && match.players.filter(p => !p.left && !p.out).length === 2)
}

/** A two-seat game needs a rally before the finale. In a larger room,
 * reaching the last two is already an event. */
export function isShowdown(view: Match) {
  if (view.status !== 'playing' || view.ended) return false
  const finalists = view.players.filter(p => !p.left && !p.out)
  return finalists.length === 2 && finalists.every(p => p.lives === 1) &&
    (view.players.length > 2 || finalists[0].passes + finalists[1].passes >= 2)
}

/** Scenery builds over the whole match, independent of Norm's per-turn fuse.
 * Everyone can derive the same intensity (0–1), even on a late reconnect. */
export function arenaIntensity(view: Match) {
  if (view.status !== 'playing' || !view.players.length) return 0
  const passes = view.players.reduce((sum, p) => sum + p.passes, 0)
  const exits = view.players.filter(p => p.out || p.left).length
  const progress = passes / 28 + (view.round - 1) / 12 + exits / (2 * view.players.length)
  return Math.min(1, Math.max(isShowdown(view) ? 0.8 : 0, progress))
}
