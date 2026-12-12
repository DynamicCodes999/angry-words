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
] as const
export const SHIRTS = [
  ['Blue', '#347de1'], ['Gold', '#ffb320'], ['Mint', '#14aa89'], ['Purple', '#9455d5'],
  ['Red', '#eb5242'], ['Teal', '#16b4c9'], ['Orange', '#fa7623'], ['Pink', '#e63f87'],
] as const
export const TONES = ['#ffdac1', '#efb47f', '#d18b59', '#a9613e', '#804830', '#543122']

export type Outfit = { style: number; shirt: number; tone: number }

export function preset(index: number): Outfit {
  const style = index % STYLES.length
  return { style, shirt: style, tone: [1, 3, 0, 2, 4, 0, 2, 1][style] }
}

export function readOutfit(input: unknown): Outfit | null {
  if (!input || typeof input !== 'object') return null
  const { style, shirt, tone } = input as Outfit
  const valid = (value: number, size: number) => Number.isInteger(value) && value >= 0 && value < size
  if (!valid(style, STYLES.length) || !valid(shirt, SHIRTS.length) || !valid(tone, TONES.length)) return null
  return { style, shirt, tone }
}
