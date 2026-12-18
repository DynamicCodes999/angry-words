/** Only record decisions a player actually made. Independently date each one so
 * saving a nickname never renews an old permission to show ads. */
export const PREFERENCES = 'aw-privacy-v1'
export const LIFETIME = 180 * 24 * 60 * 60 * 1000
const kinds = ['stats', 'player', 'analytics', 'ads'] as const
export type Kind = (typeof kinds)[number]
export type Choices = Record<Kind, boolean>
export type Decisions = Partial<Record<Kind, { allowed: boolean; at: number }>>
export type Availability = 'available' | 'signal' | 'region' | 'off'

export function decisionsFrom(raw: string | null, now: number): Decisions {
  if (!raw) return {}
  const decisions: Decisions = {}
  try {
    const parsed = JSON.parse(raw)
    for (const kind of kinds) {
      const entry = parsed?.[kind]
      if (typeof entry?.allowed !== 'boolean' || !Number.isSafeInteger(entry.at)) continue
      if (entry.at <= now && now - entry.at < LIFETIME) decisions[kind] = { allowed: entry.allowed, at: entry.at }
    }
  } catch { /* Missing or unreadable permissions mean no optional storage or ads. */ }
  return decisions
}

export function allowed(decisions: Decisions, availability: Availability): Choices {
  return {
    stats: decisions.stats?.allowed === true,
    player: decisions.player?.allowed === true,
    analytics: availability !== 'signal' && decisions.analytics?.allowed === true,
    ads: availability === 'available' && decisions.ads?.allowed === true,
  }
}

export function updateDecisions(current: Decisions, patch: Partial<Choices>, now: number): Decisions {
  const next = { ...current }
  for (const kind of kinds) {
    const choice = patch[kind]
    if (typeof choice === 'boolean' && current[kind]?.allowed !== choice) next[kind] = { allowed: choice, at: now }
  }
  return next
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** Merge the latest choices from other tabs. Don't extend a permission on read. */
export function syncChoices(store: Store, availability: Availability, patch: Partial<Choices>, now: number): Decisions {
  const raw = store.getItem(PREFERENCES)
  const current = decisionsFrom(raw, now)
  const changes = { ...patch }
  if (availability === 'signal') {
    if (current.analytics?.allowed) changes.analytics = false
    else delete changes.analytics
  }
  // Drop old ad permissions after an opt-out or a change of eligibility.
  if (availability !== 'available') {
    if (current.ads?.allowed) changes.ads = false
    else delete changes.ads
  }
  const decisions = updateDecisions(current, changes, now)
  if (!raw && !Object.keys(decisions).length) return decisions

  // Drop only data the player has explicitly turned off.
  if (changes.stats === false && current.stats?.allowed) {
    store.removeItem('angry-words')
    store.removeItem('angry-goals')
  }
  if ((current.stats?.allowed || current.player?.allowed) && !decisions.stats?.allowed && !decisions.player?.allowed) {
    store.removeItem('angry-shop')
  }
  if (changes.player === false && current.player?.allowed) {
    store.removeItem('hot-head-name')
    store.removeItem('hot-head-outfit')
  }

  try {
    if (!Object.keys(decisions).length) store.removeItem(PREFERENCES)
    // An unchanged write doesn't dispatch a storage event. It also checks that
    // this browser still lets us change a grant before we rely on it.
    else store.setItem(PREFERENCES, JSON.stringify(decisions))
  } catch (error) {
    // A full store may reject the extra byte in "false". Never restore a
    // stale grant on reload just because the browser couldn't save a refusal.
    if (Object.values(changes).includes(false)) store.removeItem(PREFERENCES)
    throw error
  }
  return decisions
}
