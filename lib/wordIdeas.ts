import { wordNumber } from './days.ts'

// Different pool lengths keep the three pairs from repeating together each week.
export const WORD_IDEA_GROUPS = [
  {
    theme: 'Feeling angry',
    pool: ['irate', 'frown', 'scowl', 'upset', 'livid', 'wrath', 'angry', 'fumes', 'glare', 'moody', 'cross', 'steam', 'raged'],
  },
  {
    theme: 'Picking a fight',
    pool: ['brawl', 'punch', 'shove', 'clash', 'fight', 'swing', 'kicks', 'smack', 'bully', 'thump', 'scrap', 'whack', 'blows', 'slaps', 'elbow'],
  },
  {
    theme: 'Talking back',
    pool: ['taunt', 'argue', 'scold', 'shout', 'jeers', 'snark', 'mocks', 'curse', 'sneer', 'roast', 'gripe', 'tease', 'yells', 'scoff', 'blame', 'rants', 'swear'],
  },
]

/** Rotate by the public puzzle number alone. Never consult the answer or tile colors. */
export function wordIdeas(day: string, used: readonly string[]) {
  const offset = (wordNumber(day) - 1) * 2
  return WORD_IDEA_GROUPS.map(({ theme, pool }) => {
    const start = offset % pool.length
    const rotated = [...pool.slice(start), ...pool.slice(0, start)]
    return { theme, words: rotated.filter(word => !used.includes(word)).slice(0, 2) }
  })
}
