// Store only preset indices. The room and the fitting room use the same palette.
export const STYLES = [
  { id: 'cap', name: 'Ball cap', hair: '#50301f' },
  { id: 'puffs', name: 'Double puffs', hair: '#352029' },
  { id: 'quiff', name: 'Glasses', hair: '#bc4821' },
  { id: 'bob', name: 'Daisy clip', hair: '#291e36' },
  { id: 'beanie', name: 'Beanie', hair: '#261c20' },
  { id: 'headphones', name: 'Headphones', hair: '#342333' },
  { id: 'spikes', name: 'Spikes', hair: '#512623' },
  { id: 'pony', name: 'Ponytail', hair: '#f9be40' },
  { id: 'mohawk', name: 'Mohawk', hair: '#312333' },
  { id: 'band', name: 'Sweatband', hair: '#4a2b1d' },
] as const
export const SHIRTS = [
  ['Blue', '#347de1'], ['Gold', '#ffb320'], ['Mint', '#14aa89'], ['Purple', '#9455d5'],
  ['Red', '#eb5242'], ['Teal', '#16b4c9'], ['Orange', '#fa7623'], ['Pink', '#e63f87'],
] as const
export const TONES = ['#ffdac1', '#efb47f', '#d18b59', '#a9613e', '#804830', '#543122']
export const HAIR_COLORS = [
  ['Black', '#261e26'], ['Espresso', '#4a2d1f'], ['Chestnut', '#824929'], ['Ginger', '#c95322'],
  ['Blonde', '#f4bf42'], ['Silver', '#cfd5de'], ['Crimson', '#c92a2e'], ['Cobalt', '#2b67d6'],
] as const
export const ACCENTS = [
  { id: 'none', name: 'Default' },
  { id: 'shades', name: 'Shades' },
  { id: 'glasses', name: 'Glasses' },
  { id: 'bandage', name: 'Bandage' },
] as const

// Keep the IDs stable. Only the equipped item travels to a room, never the streak.
export const REWARDS = [
  { id: 1, days: 3, name: 'Lightning cuffs' },
  { id: 2, days: 5, name: 'Rocket scarf' },
  { id: 3, days: 7, name: 'Ember cape' },
  { id: 4, days: 14, name: 'Comet wings' },
  { id: 5, days: 30, name: 'Frost spikes' },
  { id: 6, days: 60, name: 'Solar flare' },
] as const

export type Outfit = {
  style: number
  shirt: number
  tone: number
  hair?: number
  accent?: number
  reward?: number
  /** Shop-purchased 3D cosmetic ID (1..5). */
  shopGear?: number
}

export function hairColorOf(outfit: Outfit): string {
  if (outfit.hair !== undefined && HAIR_COLORS[outfit.hair]) return HAIR_COLORS[outfit.hair][1]
  return STYLES[outfit.style].hair
}

export function preset(index: number): Outfit {
  const style = index % STYLES.length
  const tones = [1, 3, 0, 2, 4, 0, 2, 1, 3, 4]
  return { style, shirt: style % SHIRTS.length, tone: tones[style] }
}

export const SHOP_GEAR_COUNT = 5

export function readOutfit(input: unknown): Outfit | null {
  if (!input || typeof input !== 'object') return null
  const { style, shirt, tone, hair, accent, reward, shopGear } = input as Outfit
  const valid = (value: number, size: number) => Number.isInteger(value) && value >= 0 && value < size
  if (!valid(style, STYLES.length) || !valid(shirt, SHIRTS.length) || !valid(tone, TONES.length)) return null
  if (hair !== undefined && !valid(hair, HAIR_COLORS.length)) return null
  if (accent !== undefined && !valid(accent, ACCENTS.length)) return null
  if (reward !== undefined && reward !== 0 && !REWARDS.some(item => item.id === reward)) return null
  if (shopGear !== undefined && shopGear !== 0 && (!Number.isInteger(shopGear) || shopGear < 1 || shopGear > SHOP_GEAR_COUNT)) return null
  return {
    style,
    shirt,
    tone,
    ...(hair !== undefined ? { hair } : {}),
    ...(accent ? { accent } : {}),
    ...(reward ? { reward } : {}),
    ...(shopGear ? { shopGear } : {}),
  }
}

export const validStreak = (days: number) => Number.isSafeInteger(days) && days > 0 ? days : 0

/** Apply the local best only to this player's look. Other players have their own records. */
export function unlockedOutfit(outfit: Outfit, best: number): Outfit {
  if (outfit.reward === undefined) return outfit
  const item = REWARDS.find(item => item.id === outfit.reward)
  if (item && validStreak(best) >= item.days) return outfit
  const { reward: _drop, ...rest } = outfit
  return rest
}

/** A broken streak resets the run toward the next item. Earned gear stays available. */
export function rewardProgress(best: number, streak: number) {
  const record = validStreak(best)
  const current = Math.min(validStreak(streak), record)
  return {
    current,
    milestone: REWARDS.find(item => item.days === current && current === record),
    next: REWARDS.find(item => item.days > record),
  }
}
