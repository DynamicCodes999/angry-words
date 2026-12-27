import { WORD_IDEA_GROUPS } from './wordIdeas.ts'

function includesLetters(word: string, letters: string) {
  // Match each copy once. A green L still counts toward a request for LL.
  for (const letter of letters) {
    if (!word.includes(letter)) return false
    word = word.replace(letter, '')
  }
  return true
}

/** Only search the public starter words. An empty green box accepts any letter. */
export function findWords(letters: string, greens: readonly string[]) {
  return WORD_IDEA_GROUPS.map(({ theme, pool }) => ({
    theme,
    words: pool.filter(word =>
      greens.every((green, i) => !green || word[i] === green) && includesLetters(word, letters)
    ).sort(),
  }))
}
