import 'server-only'
import { blockedNickname } from './nickname.ts'
import { WORD_IDEA_GROUPS } from './wordIdeas.ts'

// Keep this list curated. The full dictionary includes insults and obscure words.
// Prefer familiar Word ideas if several words are one letter away.
const neighbors = [
  ...WORD_IDEA_GROUPS.flatMap(group => group.pool),
  ...`
    anger angst annoy barks bites blast blaze boils bossy brash brood burns burst
    chaos crank cruel drama enemy erupt fiery fists flame flare flips grief groan
    growl harsh hated hates havoc howls huffs nasty petty pound pushy rages riled
    riots rival roars rowdy salty scorn shade slams smash smirk snaps snide snort
    spite stamp stomp storm stung surly swore testy toxic vents vexed whine wreck
    alarm arena barge beats blade block bluff blunt blurt boxer brawn break broke
    burnt chain chase cheat claws crash cries crime crush dares dodge dread evade
    fault fears fired fires fling force fraud gloom grabs grunt harms heats hurts
    knock lying moods nerve panic pinch prank quake rebel rough scare shake shame
    sharp shock shush slash smear spark stare steal stern sting stirs swipe tears
    tense theft thorn throw tough traps trick truce warns worry wound wrong
  `.trim().split(/\s+/),
]

const examples = [
  { kind: 'a feeling', words: ['irate', 'angry', 'anger', 'livid', 'upset', 'wrath'] },
  { kind: 'an action', words: ['shove', 'punch', 'shout', 'argue', 'taunt', 'scold'] },
  { kind: 'a reaction', words: ['scowl', 'glare', 'groan', 'frown', 'scoff', 'sneer'] },
]

function oneLetterAway(word: string, candidate: string) {
  let differences = 0
  for (let i = 0; i < word.length; i++) {
    if (word[i] !== candidate[i] && ++differences > 1) return false
  }
  return differences === 1
}

/** Use only the rejected spelling and prior guesses. Even filtering out the answer would leak a clue. */
export function guessSuggestion(word: string, used: readonly string[]) {
  const near = neighbors.find(other => oneLetterAway(word, other) && !used.includes(other))
  if (near && !blockedNickname(word)) return `${word.toUpperCase()}? Try ${near.toUpperCase()}.`

  // When there isn't a close match, teach the theme with a word that shares letters.
  let best = -1
  let suggestion = ''
  for (const { kind, words } of examples) {
    for (const other of words) {
      if (used.includes(other)) continue
      let score = 0
      for (let i = 0; i < other.length; i++) {
        if (word[i] === other[i]) score += 2
        else if (word.includes(other[i])) score++
      }
      if (score > best) {
        best = score
        suggestion = `Try ${kind}, like ${other.toUpperCase()}.`
      }
    }
  }
  return suggestion
}
