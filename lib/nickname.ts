import 'server-only'

/** Keep the player's spelling separate from the comparison used for moderation. */
export function displayNickname(typed: string) {
  const clean = typed.normalize('NFKC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/[^\p{L}\p{M}\p{N} '._-]/gu, '')
    .replace(/ +/g, ' ').trim()
  const name = Array.from(clean).slice(0, 12).join('').trimEnd()
  return /[\p{L}\p{N}]/u.test(name) ? name : ''
}

// A small English filter. These patterns are built once, only from the lists
// below. A stretched spelling can add letters, but never drop a required double.
const letters: Record<string, string> = {
  a: '[a4]', b: '[b8]', e: '[e3]', g: '[g69]', i: '[i1]', o: '[o0]', s: '[s5]', t: '[t7]',
}

function spellings(words: string) {
  return words.trim().split(/\s+/).map(word => word.replace(/([a-z])\1*/g, run => {
    const letter = letters[run[0]] ?? run[0]
    return letter + (run.length === 1 ? '+' : `{${run.length},}`)
  })).join('|')
}

const embedded = new RegExp(spellings(`
  fuck fvck bitch bastard asshole arsehole jackass dumbass asswipe asshat assface
  bullshit horseshit dogshit shithead shitface shitbag shitty shitshow shitlord
  dickhead dickwad dickface dickweed cocksuck douchebag goddamn motherfuk
  nigger nigga faggot
`))

// Shorter terms can occur inside ordinary names like Cassidy or Scunthorpe.
// Match whole words, allowing decorative Xs and numbers around a gamer tag.
const whole = new RegExp(`^[x0-9]*(?:${spellings(`
  fck fuk fuc fuq fucc btch biatch ass arse shit shits shite sht crap piss pissed
  damn dammit hell dick cock prick cunt twat wank wanker bollocks slut whore
  pussy porn sex penis vagina tits boobs cum fag retard stfu wtf
`)})[x0-9]*$`)

const substitutes: Record<string, string> = {
  '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't',
  'а': 'a', 'е': 'e', 'і': 'i', 'о': 'o', 'р': 'p', 'с': 'c', 'ѕ': 's', 'һ': 'h', 'к': 'k',
  'α': 'a', 'ι': 'i', 'κ': 'k', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'ı': 'i',
}

export function blockedNickname(value: string) {
  const folded = value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
    .replace(/./gu, char => substitutes[char] ?? char)
  // Recognize explicit censoring without treating initials like FK as profanity.
  if (/f\*{2}k|s\*{2}t|b\*{3}h|c\*{2}t/.test(folded)) return true
  const parts = folded.match(/[a-z0-9]+/g) ?? []
  if (embedded.test(parts.join(''))) return true

  // Check across separators too, e.g. a word spelled out after a first name.
  // The request parser caps the input at 40 characters.
  for (let start = 0; start < parts.length; start++) {
    let word = ''
    for (let end = start; end < parts.length; end++) {
      word += parts[end]
      if (whole.test(word)) return true
    }
  }
  return false
}
