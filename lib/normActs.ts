import type { Personality, Reaction } from './personality.ts'

/** Only the portrait heats up early. The page, pranks and score still use the actual round. */
export function normPortrait(rage: number, line: Reaction, personality: Personality) {
  const { look = 'mad', panic, outburst } = line
  // First miss: clenched teeth. Second: steam. Last playable row: meltdown.
  const heat = rage > 0 ? Math.min(6, rage + 1) : 0
  if (outburst || panic) return { rage: Math.max(5, heat), look: 'mad' } as const
  return { rage: personality === 'unhinged' && look !== 'happy' ? Math.min(6, heat + 1) : heat, look }
}
