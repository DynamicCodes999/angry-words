import 'server-only'
import { DICTIONARY } from './dictionary.ts'
import { rarityOf } from './rarity.ts'
import { roll } from './secret.ts'
import { BOT_CLOCK, type Draft, type Mark } from './types.ts'
import { ANSWERS } from './words.ts'

const OPENERS = ['stare', 'slate', 'crane', 'train', 'stone', 'raise', 'heart', 'roast', 'anger', 'irate', 'fight', 'shout'].filter(w => DICTIONARY.has(w))
const FAMILIAR = [
  'apple', 'bread', 'chair', 'crane', 'flame', 'ghost', 'grape', 'house', 'juice', 'knife',
  'lemon', 'light', 'mango', 'music', 'night', 'ocean', 'paint', 'party', 'peach', 'piano',
  'pizza', 'plant', 'plate', 'power', 'pride', 'queen', 'radio', 'river', 'robot', 'salad',
  'shark', 'shirt', 'skate', 'smile', 'smoke', 'snake', 'spark', 'spoon', 'stage', 'stone',
  'storm', 'sugar', 'sweet', 'table', 'tiger', 'toast', 'train', 'truck', 'water', 'world',
  'beach', 'charm', 'chase', 'chess', 'chill', 'dance', 'drink', 'drive', 'dream', 'earth',
  'early', 'every', 'flour', 'fresh', 'fruit', 'green', 'happy', 'horse', 'lucky', 'money',
  'mouth', 'north', 'phone', 'price', 'quick', 'ready', 'right', 'round', 'sharp', 'south',
  'sound', 'spare', 'start', 'story', 'think', 'three', 'today', 'touch', 'watch', 'white',
].filter(w => DICTIONARY.has(w))
const THEMED = ANSWERS.filter(w => DICTIONARY.has(w) && rarityOf(w) !== 'Legendary')

/** No access to the secret word. A row with a possible lie only counts as used. */
export function botWord(seed: string, round: number, rows: { word: string; marks?: Mark[] }[]) {
  const draw = (label: string) => roll(seed, round, rows.length, label)
  if (!rows.length) return OPENERS[draw('opener') % OPENERS.length]
  const used = new Set(rows.map(r => r.word))
  const greens: string[] = []
  const found = new Set<string>()
  const tried = new Set<string>()
  for (const { word, marks } of rows) {
    marks?.forEach((mark, i) => {
      tried.add(word[i])
      if (mark === 'hit') greens[i] = word[i]
      if (mark !== 'miss') found.add(word[i])
    })
  }

  // A bot remembers good letters but doesn't solve an exhaustive word puzzle.
  // Sample a different handful of words each turn, even with identical clues.
  const themed = draw('bot-angry') % 100 < (rows.length >= 4 ? 48 : 28)
  for (const pool of themed ? [THEMED, FAMILIAR] : [FAMILIAR, THEMED]) {
    const start = draw('bot-word') % pool.length
    // Step across alphabetical sections rather than sampling 24 words
    // beginning with the same letter. Visit every slot if the round runs long.
    const stride = pool.length % 43 === 0 ? 1 : 43
    let best: string | undefined
    let high = -Infinity
    let considered = 0
    for (let i = 0; i < pool.length && considered < 24; i++) {
      const candidate = pool[(start + i * stride) % pool.length]
      if (used.has(candidate)) continue
      considered++
      let score = 0
      for (let j = 0; j < candidate.length; j++) {
        const ch = candidate[j]
        if (greens[j] === ch) score += 8
        else if (candidate.indexOf(ch) === j) score += found.has(ch) ? 2 : tried.has(ch) ? -1 : 0
      }
      if (score > high) {
        high = score
        best = candidate
      }
    }
    if (best) return best
  }
  return null
}

export type BotInput = { word: string; start: number }

/** Read the same prefix on every connection. Never put the sequence in a PartyView. */
export function botTyping(input: BotInput, by: string, round: number, row: number, submit: number | undefined, deadline: number) {
  const { word, start } = input
  const draw = (label: string) => roll(by, round, row, start, label)
  const keys = Array.from(word, (_, i) => word.slice(0, i + 1))
  if (!submit) {
    // Hesitate, change course, run out of time short of a complete word.
    keys.splice(3, 2, keys[1], keys[0], keys[1], keys[2], keys[3])
  } else if (draw('typo') % 5 === 0) {
    // Get one letter ahead, backspace, then finish the word.
    const i = 1 + draw('slip') % 2
    if (word[i] !== word[i + 1]) keys.splice(i, 0, keys[i - 1] + word[i + 1], keys[i - 1])
  }
  const span = (submit ?? start + BOT_CLOCK) - start
  const first = start + Math.round(span * (30 + draw('think') % 15) / 100)
  const last = start + span - 340 - draw('check') % 310
  const weights = keys.map((_, i) => i === 0 ? 0 : 7 + draw('gap' + i) % 10)
  const total = weights.reduce((a, b) => a + b, 0)
  let elapsed = 0
  const times = weights.map(w => {
    elapsed += w
    return first + Math.round((last - first) * elapsed / total)
  })

  return (now: number): { draft: Draft | null; nextAt?: number } | null => {
    if (now >= (submit ?? deadline) || now >= deadline) return null
    const next = times.findIndex(time => time > now)
    const letters = keys[next < 0 ? keys.length - 1 : next - 1]
    return { draft: letters ? { by, round, row, letters } : null, nextAt: times[next] }
  }
}
