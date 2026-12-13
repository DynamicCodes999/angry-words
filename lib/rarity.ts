import 'server-only'
import { DICTIONARY } from './dictionary.ts'
import { FREQUENCY_BANDS } from './frequency.ts'
import type { Row } from './types.ts'

const bands: Record<string, NonNullable<Row['rarity']>> = {
  C: 'Common',
  U: 'Uncommon',
  R: 'Rare',
  E: 'Epic',
  L: 'Legendary',
}
const byWord = new Map([...DICTIONARY].map((word, index) => [word, bands[FREQUENCY_BANDS[index]]]))

/** How often this spelling occurred in English subtitles, independent of the puzzle and player. */
export function rarityOf(word: string) {
  return byWord.get(word)
}
