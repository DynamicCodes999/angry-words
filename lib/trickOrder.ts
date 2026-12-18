/** A repeatable shuffle for comic timing only. Never seed it with the answer. */
export function hash(text: string) {
  let n = 2166136261
  for (const ch of text) n = Math.imul(n ^ ch.charCodeAt(0), 16777619)
  return n >>> 0
}

export function shuffle<T>(list: readonly T[], key: string) {
  const shuffled = [...list]
  let seed = hash(key)
  for (let i = list.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = Math.floor((seed / 4294967296) * (i + 1))
    const item = shuffled[i]
    shuffled[i] = shuffled[j]
    shuffled[j] = item
  }
  return shuffled
}

/**
 * Use every option once per block, in a different order. Reserve the last
 * option first so tomorrow can avoid it without replaying older blocks.
 */
export function rotation<T>(pool: readonly T[], day: number, key: string): T {
  if (pool.length < 3) throw new Error('A shuffled rotation needs at least three options')
  const block = Math.floor(day / pool.length)
  const slot = day - block * pool.length
  const [last, ...rest] = shuffle(pool, key + block)
  if (slot === rest.length) return last
  const yesterday = shuffle(pool, key + (block - 1))[0]
  if (rest[0] === yesterday) [rest[0], rest[1]] = [rest[1], rest[0]]
  return rest[slot]
}
