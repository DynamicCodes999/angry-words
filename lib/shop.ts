/** Client-safe catalog and wallet store for Conrad's Legit Shop. */

export type TrapId = 'duck' | 'ink' | 'cipher' | 'steal'
export type PowerupId = 'truth' | 'shield' | 'serum'

export type ShopGearItem = {
  id: number
  name: string
  cost: number
  blurb: string
}

export type ShopTrapItem = {
  id: TrapId
  name: string
  cost: number
  ranked: boolean
  blurb: string
}

export type ShopPowerupItem = {
  id: PowerupId
  name: string
  cost: number
  blurb: string
}

export const SHOP_GEAR: readonly ShopGearItem[] = [
  { id: 1, name: 'Devil horns', cost: 250, blurb: 'Curved red horns right on your head.' },
  { id: 2, name: 'Boxing gloves', cost: 400, blurb: 'Oversized red gloves on both fists.' },
  { id: 3, name: 'Viking helm', cost: 650, blurb: 'Steel horned helmet over your hair.' },
  { id: 4, name: 'Flame shoulders', cost: 900, blurb: 'Spiky flame pauldrons on both shoulders.' },
  { id: 5, name: 'Gold boombox', cost: 1200, blurb: 'Retro golden boombox strapped on your back.' },
]

export const SHOP_TRAPS: readonly ShopTrapItem[] = [
  { id: 'duck', name: 'Duck trap', cost: 0, ranked: true, blurb: 'Next ordinary pass bounces Norm right back with upside-down keys.' },
  { id: 'ink', name: 'Ink bomb', cost: 350, ranked: true, blurb: 'Splashes an ink blot over the active player’s typing row.' },
  { id: 'cipher', name: 'Cipher hex', cost: 550, ranked: false, blurb: 'Scrambles the active player’s keys into unreadable symbols for one turn.' },
  { id: 'steal', name: 'Time thief', cost: 750, ranked: false, blurb: 'Steals 4 seconds off the active player’s clock (5s floor).' },
]

export const POWERUP_CAP = 3
export const PARTY_CLUE_COST = 75

export const SHOP_POWERUPS: readonly ShopPowerupItem[] = [
  { id: 'truth', name: 'Truth lens', cost: 150, blurb: 'Exposes Norm’s hidden lie on the newest dashed row in Daily or Casual Hot Head (max 3).' },
  { id: 'serum', name: 'Truth serum', cost: 175, blurb: 'Removes ALL of Norm’s lies for 2 Daily guesses or 3 Casual Hot Head turns (max 3).' },
  { id: 'shield', name: 'Prank shield', cost: 100, blurb: 'Cancels Norm’s active typing prank in Daily or Casual Hot Head (max 3).' },
]

export const RANKED_TRAPS = new Set<TrapId>(SHOP_TRAPS.filter(t => t.ranked).map(t => t.id))

export function isTrapId(value: unknown): value is TrapId {
  return value === 'duck' || value === 'ink' || value === 'cipher' || value === 'steal'
}

export function trapById(id: TrapId): ShopTrapItem {
  return SHOP_TRAPS.find(t => t.id === id) ?? SHOP_TRAPS[0]
}

export function effectiveTrap(equipped: TrapId, rated: boolean): TrapId {
  if (rated && !RANKED_TRAPS.has(equipped)) return 'duck'
  return equipped
}

export type PartyHeatInput = {
  won: boolean
  rated: boolean
  players: number
  passes: number
  solves: number
  livesLeft: number
  heartCap: number
  rounds: number
  points: number
  ratingDelta?: number
  winStreak?: number
}

/** Dynamic Heat payout based on Hot Head / Ranked match performance. */
export function partyHeatReward(input: PartyHeatInput): number {
  const {
    won, rated, players, passes, solves, livesLeft, heartCap, rounds, points,
    ratingDelta = 0, winStreak = 0,
  } = input
  const field = Math.max(0, players - 2) * (won ? 25 : 8)
  const base = won ? (rated ? 180 : 120) : (rated ? 40 : 25)
  const perf = passes * 22 + solves * 85 + Math.min(200, Math.floor(points * 0.25)) + Math.min(8, Math.max(0, rounds - 1)) * 12
  const survival = won ? livesLeft * 25 + (heartCap > 1 && livesLeft >= heartCap ? 40 : 0) : 0
  const ranked = rated
    ? (ratingDelta > 0 ? Math.min(120, ratingDelta * 3) : 0) + (won && winStreak >= 2 ? Math.min(90, (winStreak - 1) * 20) : 0)
    : 0
  return Math.max(20, Math.round((base + field + perf + survival + ranked) / 5) * 5)
}

export type ShopState = {
  /** Spendable Heat earned from Daily, Practice, and Hot Head. */
  rage: number
  /** Owned 3D gear IDs (1..5). */
  gear: number[]
  /** Equipped 3D gear ID (1..5), null if explicitly unequipped, undefined if legacy/unset. */
  equippedGear?: number | null
  /** Owned Hot Head traps ('duck' is always included). */
  traps: TrapId[]
  /** Currently equipped Hot Head 3rd-slot trap. */
  equippedTrap: TrapId
  /** Consumable counts for Daily power-ups. */
  powerups: Record<PowerupId, number>
  /** Recently credited match/puzzle IDs so reloads never double-pay. */
  credited: string[]
  /** Whether legacy tally.total has already been seeded into this wallet. */
  seeded?: boolean
}

export const EMPTY_SHOP: ShopState = {
  rage: 0,
  gear: [],
  traps: ['duck'],
  equippedTrap: 'duck',
  powerups: { truth: 0, shield: 0, serum: 0 },
  credited: [],
}

const SHOP_KEY = 'angry-shop'
const CREDIT_LIMIT = 40
let memoryShop: ShopState = { ...EMPTY_SHOP, gear: [], traps: ['duck'], powerups: { truth: 0, shield: 0, serum: 0 }, credited: [] }
let loadedRaw: string | null = null
const listeners = new Set<() => void>()

function sanitize(raw: unknown): ShopState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_SHOP, gear: [], traps: ['duck'], powerups: { truth: 0, shield: 0, serum: 0 }, credited: [] }
  const data = raw as Partial<ShopState>
  const rage = typeof data.rage === 'number' && Number.isFinite(data.rage) && data.rage >= 0 ? Math.floor(data.rage) : 0
  const gear = Array.isArray(data.gear)
    ? [...new Set(data.gear.filter((id): id is number => typeof id === 'number' && SHOP_GEAR.some(g => g.id === id)))]
    : []
  const equippedGear = data.equippedGear === null
    ? null
    : typeof data.equippedGear === 'number' && gear.includes(data.equippedGear)
      ? data.equippedGear
      : undefined
  const traps: TrapId[] = ['duck']
  if (Array.isArray(data.traps)) {
    for (const id of data.traps) {
      if (isTrapId(id) && !traps.includes(id)) traps.push(id)
    }
  }
  const equippedTrap = isTrapId(data.equippedTrap) && traps.includes(data.equippedTrap) ? data.equippedTrap : 'duck'
  const truth = typeof data.powerups?.truth === 'number' && data.powerups.truth > 0 ? Math.min(POWERUP_CAP, Math.floor(data.powerups.truth)) : 0
  const shield = typeof data.powerups?.shield === 'number' && data.powerups.shield > 0 ? Math.min(POWERUP_CAP, Math.floor(data.powerups.shield)) : 0
  const serum = typeof data.powerups?.serum === 'number' && data.powerups.serum > 0 ? Math.min(POWERUP_CAP, Math.floor(data.powerups.serum)) : 0
  const credited = Array.isArray(data.credited)
    ? data.credited.filter((id): id is string => typeof id === 'string').slice(-CREDIT_LIMIT)
    : []
  return { rage, gear, ...(equippedGear !== undefined ? { equippedGear } : {}), traps, equippedTrap, powerups: { truth, shield, serum }, credited, seeded: !!data.seeded }
}

function notify() {
  for (const fn of listeners) fn()
}

export function subscribeShop(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function readShop(persist: boolean): ShopState {
  if (persist && typeof window !== 'undefined') {
    try {
      const saved = localStorage.getItem(SHOP_KEY)
      if (saved && saved !== loadedRaw) {
        loadedRaw = saved
        memoryShop = sanitize(JSON.parse(saved))
      }
    } catch { /* Storage may be blocked. */ }
  }
  return memoryShop
}

export function writeShop(next: ShopState, persist: boolean) {
  memoryShop = sanitize(next)
  if (persist && typeof window !== 'undefined') {
    try {
      const raw = JSON.stringify(memoryShop)
      loadedRaw = raw
      localStorage.setItem(SHOP_KEY, raw)
    } catch { /* Storage may be blocked. */ }
  }
  notify()
  return memoryShop
}

/** Seed wallet once from pre-existing saved tally total so returning players keep their earned Heat. */
export function seedShopFromTally(total: number, persist: boolean) {
  const current = readShop(persist)
  if (current.seeded || total <= 0) return current
  return writeShop({ ...current, rage: current.rage + Math.floor(total), seeded: true }, persist)
}

export function creditRage(id: string, amount: number, persist: boolean): ShopState {
  const current = readShop(persist)
  if (amount <= 0 || current.credited.includes(id)) return current
  const next: ShopState = {
    ...current,
    rage: current.rage + Math.floor(amount),
    credited: [...current.credited, id].slice(-CREDIT_LIMIT),
  }
  return writeShop(next, persist)
}

export function buyGear(id: number, persist: boolean): { ok: boolean; state: ShopState } {
  const item = SHOP_GEAR.find(g => g.id === id)
  const current = readShop(persist)
  if (!item) return { ok: false, state: current }
  if (current.gear.includes(id)) {
    return { ok: true, state: writeShop({ ...current, equippedGear: id }, persist) }
  }
  if (current.rage < item.cost) return { ok: false, state: current }
  const next = writeShop({ ...current, rage: current.rage - item.cost, gear: [...current.gear, id], equippedGear: id }, persist)
  return { ok: true, state: next }
}

export function equipGear(id: number | undefined | null, persist: boolean): ShopState {
  const current = readShop(persist)
  if (!id) return writeShop({ ...current, equippedGear: null }, persist)
  if (!current.gear.includes(id)) return current
  return writeShop({ ...current, equippedGear: id }, persist)
}

export function buyTrap(id: TrapId, persist: boolean): { ok: boolean; state: ShopState } {
  const item = SHOP_TRAPS.find(t => t.id === id)
  const current = readShop(persist)
  if (!item) return { ok: false, state: current }
  if (current.traps.includes(id)) {
    return { ok: true, state: writeShop({ ...current, equippedTrap: id }, persist) }
  }
  if (current.rage < item.cost) return { ok: false, state: current }
  const next = writeShop({
    ...current,
    rage: current.rage - item.cost,
    traps: [...current.traps, id],
    equippedTrap: id,
  }, persist)
  return { ok: true, state: next }
}

export function equipTrap(id: TrapId, persist: boolean): ShopState {
  const current = readShop(persist)
  if (!current.traps.includes(id)) return current
  return writeShop({ ...current, equippedTrap: id }, persist)
}

export function buyPowerup(id: PowerupId, persist: boolean): { ok: boolean; state: ShopState } {
  const item = SHOP_POWERUPS.find(p => p.id === id)
  const current = readShop(persist)
  const owned = current.powerups[id] ?? 0
  if (!item || owned >= POWERUP_CAP || current.rage < item.cost) return { ok: false, state: current }
  const next = writeShop({
    ...current,
    rage: current.rage - item.cost,
    powerups: { ...current.powerups, [id]: Math.min(POWERUP_CAP, owned + 1) },
  }, persist)
  return { ok: true, state: next }
}

export function consumePowerup(id: PowerupId, persist: boolean): boolean {
  const current = readShop(persist)
  if ((current.powerups[id] ?? 0) <= 0) return false
  writeShop({
    ...current,
    powerups: { ...current.powerups, [id]: current.powerups[id] - 1 },
  }, persist)
  return true
}

export function spendHeat(amount: number, persist: boolean): boolean {
  const cost = Math.floor(amount)
  if (cost <= 0) return false
  const current = readShop(persist)
  if (current.rage < cost) return false
  writeShop({ ...current, rage: current.rage - cost }, persist)
  return true
}
