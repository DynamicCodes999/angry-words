import { daysBetween } from './days.ts'
import { rotation } from './trickOrder.ts'
import { judgeCall } from './calls.ts'
import { eventOn, wordBonus } from './events.ts'
import { isKnockout } from './pressure.ts'
import type { Tally } from './tally.ts'
import type { Look, Mark, PartyView, Row, View } from './types.ts'

export const COLORS: Record<Mark, string> = { hit: 'green', near: 'yellow', miss: 'gray' }

/** What Norm says, what that means in plain English, and the face he makes while saying it. */
export type Line = { says: string; means?: string; look?: Look }

/** Where Norm ends up after a guess. Every line is about something the player can see right now. */
export function normSays(view: View, call?: number): Line {
  const { status, rows, answer, day } = view
  const seed = view.id + rows.map((row) => row.word).join('')
  const word = answer?.toUpperCase()

  if (status === 'won') {
    const lines =
      rows.length <= 3
        ? [`who told you it was ${word}?`, `${word} already? i barely got warm.`]
        : [`fine. you got ${word}. happy now?`, `${word}. i want a rematch.`]
    return { says: pick(lines, seed), means: 'You won!', look: 'happy' }
  }
  if (status === 'lost') {
    if (rows.length < 6) return { says: 'who plugged that button back in?', means: 'Rage quit ended this round.', look: 'laughing' }
    const close = rows.findLast(row => row.marks.filter(mark => mark === 'hit').length === 4)
    if (close && word) {
      const at = close.marks.findIndex(mark => mark !== 'hit')
      return {
        says: `${close.word.toUpperCase()}! one letter. one!`,
        means: `Swap the ${close.word[at].toUpperCase()} for ${word[at]} and you had ${word}.`,
        look: 'smug',
      }
    }
    return {
      says: pick([`it was ${word}. want a seventh try?`, `${word}. right under your nose.`], seed),
      means: 'You lost this one.',
    }
  }
  if (rows.length === 0 && !view.daily) {
    return {
      says: pick(["practice? you’ll need it.", "another word? there goes my lunch break."], seed),
      means: "Any five-letter word works in practice. Your streak is safe.",
    }
  }
  const event = eventOn(day)
  if (rows.length === 0 && event) return { says: event.hello, means: 'Try a feeling like IRATE or a fight like BRAWL.' }
  if (rows.length === 0) {
    return {
      says: pick(["i’m norm. try me.", "come on. what gets under your skin?"], seed),
      means: 'Try a feeling like IRATE or a fight like BRAWL.',
    }
  }
  if (rows.length === 1) {
    return {
      says: roast(rows, view.id),
      means: event?.wild
        ? 'No lies on row one, but your secret wild letter still stays gray. 5 guesses left.'
        : 'Those colors are all real. You have 5 guesses left.',
    }
  }

  const left = 6 - rows.length
  const hidden = rows.at(-1)!.hiddenLies
  if (hidden === 0) return { says: roast(rows, view.id), means: `This row is honest. You have ${guesses(left)} left.` }
  if (rows.length === 2 || !rows.at(-2)?.lies.length) {
    const [count, is] = hidden === 1 ? ['one', 'is'] : ['two', 'are']
    return {
      says: pick([`i lied about ${count} of those colors.`, `look again. ${count} of those colors ${is} fake.`], seed),
      means: left > 2 ? 'Tap a fake tile. Catch him on your next guess to block a typing trick.' : 'Tap the tile you suspect before your next guess.',
      look: 'smug',
    }
  }

  // The row before this one just got exposed. Name every tile that lied in it.
  const exposed = rows.at(-2)!
  const fakes = exposed.lies.map(({ at, showed }) => ({ letter: exposed.word[at].toUpperCase(), showed, real: exposed.marks[at] }))
  const lie = fakes.map(({ letter, showed }) => `${COLORS[showed]} ${letter}`).join(' and ')
  const truth = fakes.map(({ letter, real }) => `the ${letter} is really ${COLORS[real]}`).join(' and ')
  const [that, was] = fakes.length > 1 ? ['the', 'were'] : ['that', 'was']
  const confession = `${that} ${lie} ${was} fake.`
  const verdict = judgeCall(exposed, call)
  const caught = left > 1
    ? pick(["fine. no typing trick this turn.", "caught me. i’ll sit out this typing trick."], seed)
    : pick(["who snitched?!", "you caught me.", "how did you know?"], seed)
  const reaction = verdict === 'caught'
    ? caught
    : verdict === 'missed'
      ? pick(["that was the one time i told the truth!", "you fell for it!", "wrong tile. care to try again?"], seed)
      : left === 1 ? confession : `alright, ${confession}`
  return {
    says: left === 1 ? `${reaction} last guess.` : reaction,
    means: `${truth[0].toUpperCase()}${truth.slice(1)}. Your new row has ${hidden === 1 ? 'a wrong color' : 'two wrong colors'} too.`,
    look: verdict === 'caught' ? 'mad' : verdict === 'missed' ? 'laughing' : 'smug',
  }
}

/** From 0 (won, or nothing happened yet) to 6 (lost). */
export function rageOf({ status, rows }: View) {
  if (status === 'won') return 0
  return status === 'lost' ? 6 : Math.min(5, rows.length)
}

/** Makes fun of the newest guess, going only by the colors on screen. */
export function roast(rows: Row[], game: string) {
  const { word } = rows.at(-1)!
  const seed = game + word
  const { greens, yellows } = colorsOf(rows)
  const dead = deadLetter(rows)

  if (greens === 5) return 'all green? look again.'
  if (greens === 4) return pick(['four greens? nobody move.', 'one letter between me and a very bad day.', 'one more green and i flip the table.'], seed)
  if (dead) return pick([`${dead} again? you two close?`, `you know that ${dead} was gray, right?`], seed)
  if (greens + yellows === 0) return pick([`${word.toUpperCase()}? five swings, five misses.`, 'a whole row of gray. beautiful.', 'did you aim for the gaps?'], seed)
  if (greens === 0) return pick(['right letters, awful aim.', 'all that yellow. looks like a parking ticket.', 'close. in all the wrong places.'], seed)
  return pick([`${greens} green? i can live with that.`, `fine, keep the green. i’m watching you.`, `${word.toUpperCase()}? now you’re getting on my nerves.`], seed)
}

export function stampFor(rows: Row[]) {
  const { greens, yellows } = colorsOf(rows)
  if (greens === 4) return 'SO CLOSE'
  if (greens + yellows === 0) return 'ZERO'
  return ['NOPE', 'MISS', 'OOPS', 'NAH', 'LAST TRY'][rows.length - 1]
}

function colorsOf(rows: Row[]) {
  const { marks } = rows.at(-1)!
  return { greens: marks.filter((m) => m === 'hit').length, yellows: marks.filter((m) => m === 'near').length }
}

/** A letter the player reused even though it was already gray. Skips the row whose lie is still up. */
function deadLetter(rows: Row[]) {
  const letters = rows.slice(0, -2).flatMap(({ word, marks }) => marks.map((mark, i) => ({ letter: word[i], mark })))
  const dead = [...rows.at(-1)!.word].find((letter) => {
    const seen = letters.filter((l) => l.letter === letter)
    return seen.length > 0 && seen.every((l) => l.mark === 'miss')
  })
  return dead?.toUpperCase()
}

/** Same guesses, same line, so the server and the browser always agree on it. */
const pick = (lines: string[], seed: string) =>
  lines[[...seed].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % lines.length]

// Pranks that begin as soon as the first letter lands.
export const FIRST_LETTER = {
  keyboard: { says: 'i alphabetized your keyboard.', means: 'The keys go back on letter five.', look: 'laughing' },
  flip: { says: 'better from down here?', means: 'The board flips back on letter five.', look: 'laughing' },
  gravity: { says: 'butterfingers.', means: 'Letter five pulls the letters back up.', look: 'smug' },
  spinner: { says: 'keep typing. i love this part.', means: 'The full word lands upright.', look: 'laughing' },
  timer: { says: 'ten seconds. tick tock.', means: 'Keep typing. Watch the clock.' },
  mirror: { says: 'looks fine from my side.', means: 'Right to left until letter five.', look: 'smug' },
  ink: { says: 'my pen leaked. keep typing.', means: 'The ink clears when you fill all five boxes.', look: 'smug' },
  blackout: { says: 'ran out of paint.', means: 'Check the board for colors.', look: 'laughing' },
  echo: { says: 'stuck key. key. key. key.', means: 'Only the dark letters count. Keep typing.', look: 'laughing' },
  detour: { says: 'here. no, over here.', means: 'Your row jumped down. Letter five brings it home.', look: 'smug' },
  wingdings: { says: 'can you read my handwriting?', means: 'The keys are still in QWERTY order.', look: 'laughing' },
  quake: { says: 'stop rattling my desk!', means: 'The letters shake as you type.', look: 'mad' },
  scramble: { says: 'you weren’t using that key, were you?', means: 'The keys move after each letter.', look: 'laughing' },
  blind: { says: 'i’ll let you see it when you’re done.', means: 'Your letters reappear when you type the fifth one.', look: 'smug' },
  tiny: { says: 'left my glasses at home. you too?', means: 'Letter five brings it all back to size.', look: 'laughing' },
  seesaw: { says: 'who cut my desk leg short?', means: 'Letter five levels the board.', look: 'mad' },
  zipper: { says: 'why start at just one end?', means: 'Fill both ends, then the middle.', look: 'smug' },
  mustache: { says: 'now we match.', means: 'My mustache hides the vowels.', look: 'smug' },
  stamp: { says: 'denied. haven’t read it.', means: 'The stamps lift on letter five.', look: 'laughing' },
} satisfies Record<string, Line>

type TypingPrank = keyof typeof FIRST_LETTER
const ENCORE: Record<TypingPrank, string> = {
  keyboard: 'q before a? ridiculous.',
  flip: 'turn your head. keep going.',
  gravity: 'there goes another one.',
  spinner: 'give it another spin.',
  timer: 'i’ve got a meeting in ten.',
  mirror: 'backwards? you’re backwards.',
  ink: 'that pen cost me a dollar.',
  blackout: 'who turned the colors off?',
  echo: 'hello? hello? hello?',
  detour: 'your row needed some space.',
  wingdings: 'i write in shorthand.',
  quake: 'i barely touched the desk!',
  scramble: 'where’d i put the E?',
  blind: 'no peeking.',
  tiny: 'read the fine print.',
  seesaw: 'lean the other way!',
  zipper: 'meet you in the middle.',
  mustache: 'took me years to grow those.',
  stamp: 'finally, a use for this stamp.',
}

export function prankLine(prank: TypingPrank, index: number): Line {
  const line = FIRST_LETTER[prank]
  return Math.floor(index / 5) % 2 ? { ...line, says: ENCORE[prank] } : line
}

export const AUTOCORRECT = 'relax'
export const AUTOCORRECTING: Line = { says: 'wait. let me fix that.', look: 'smug' }
export const AUTOCORRECTED: Line = {
  says: 'fine. have it your way.',
  means: 'Your word is back. Press Enter to submit it.',
  look: 'smug',
}
export const yoink = (letter: string): Line => ({
  says: `yoink. i’ll take that ${letter.toUpperCase()}.`,
  means: 'Norm took your last letter. Type it again.',
  look: 'smug',
})
export const TIMES_UP: Line = {
  says: "you should’ve seen how fast you typed.",
  means: 'The timer was fake. Take all the time you want.',
  look: 'laughing',
}

/** Rotate the last-guess routine independently of the mid-game tricks. */
const DOUBTS: Line[] = [
  { says: "that's your last guess, you sure?", means: 'Press Enter again to lock it in.', look: 'smug' },
  { says: 'like sure sure?', means: 'Press Enter one more time.', look: 'smug' },
]
const CHECKING: Line[] = [
  { says: 'checking your word... 64%' },
  { says: 'checking your word... 98%' },
  { says: 'checking your word... 99%' },
  { says: 'oops back to 3%', means: "He's just stalling.", look: 'laughing' },
]

const FINALS: { questions: Line[]; stall: Line[] }[] = [
  { questions: DOUBTS, stall: [] },
  { questions: [], stall: CHECKING },
  { questions: [{ says: 'want me to shred that one?', means: 'Press Enter to submit, or edit your word.', look: 'smug' }], stall: [] },
  { questions: [], stall: [] },
]

export const lastGuess = (index: number) => rotation(FINALS, index, 'final:')

const RAGE_QUITS = [
  'denied. try spelling QUITS.',
  'you have to ask nicely.',
  "still here? me too.",
  "you’ll wear out my button.",
  'i should’ve charged per click.',
]

/** Start on a different refusal each day. Save the counting jokes for later. */
export function rageQuit(times: number, index = 0): Line {
  const first = rotation(RAGE_QUITS, index, 'quit:')
  const offset = (RAGE_QUITS.indexOf(first) + times - 1) % RAGE_QUITS.length
  return {
    says: times === 6 ? 'that’s six. you could’ve played a whole game.'
      : times > 6 ? 'fine. best of seventeen.' : RAGE_QUITS[offset],
    means: `You’re still playing. You’ve hit it ${times === 1 ? 'once' : `${times} times`}.`,
    look: 'laughing',
  }
}

// Everything else

export const TOO_SHORT: Line = { says: "count the boxes.", means: 'Type five letters, then press Enter.' }
export const NO_WIFI: Line = { says: 'hello? you still there?', means: "Can't reach the game. Check your internet and try again." }
const FAKE_HINTS = [
  'it has five letters.',
  'starts with a letter.',
  'it rhymes with itself.',
  'no numbers. you’re welcome.',
  'the third letter is in the middle.',
  'i used the english alphabet.',
  'it ends right after the fifth letter.',
  'it’s definitely a word.',
  'try the keys with letters on them.',
  'i circled it in my dictionary. at home.',
  'i wrote it on the back of your screen.',
  'it’s the one that makes me lose.',
]
export const fakeHint = (index: number): Line => ({
  says: rotation(FAKE_HINTS, index, 'hint:'),
  means: 'Tap it again for a real hint.',
  look: 'laughing',
})
export const realHint = (day: string): Line => ({
  says: "fine. one hint.",
  means: `You'll give up ${wordBonus(day)} Heat if you win.`,
})
export const lostStreak = (days: number, answer: string): Line => ({
  says: `there goes your ${days}-day streak.`,
  means: `You lost. The word was ${answer.toUpperCase()}, and your streak is back to 0.`,
  look: 'laughing',
})
export const wonStreak = (days: number): Line => ({
  says: `${days} days in a row? who keeps letting you in?`,
  means: `You won. That's ${days} days in a row.`,
})

/** The welcome screen brings up how the player did last time. Null for someone new. */
export function welcomeBack(tally: Tally, day: string): string | null {
  if (!tally.lastDay) return null
  if (tally.lastDay === day) return "You already finished today's word, so playing it again won't count."
  const missed = daysBetween(tally.lastDay, day) - 1
  if (missed > 0 && tally.streak > 1) return `You skipped a day, so your streak of ${tally.streak} is gone. Norm is thrilled.`
  if (missed > 0) return `You've been gone ${missed} ${missed === 1 ? 'day' : 'days'}. Norm thought you got scared.`
  if (tally.streak > 1) return `You've won ${tally.streak} days in a row. Norm was hoping you'd forget.`
  return tally.lastWon ? "You beat Norm yesterday. He's still mad about it." : "You lost yesterday. Norm hasn't stopped talking about it."
}

/** For players who stop typing. */
export const NAGS = [
  'i can hear you thinking.',
  'i’ve finished my coffee. twice.',
  'how long can five letters take?',
  'quit staring at my mustache.',
  'no rush, i’m only on fire over here.',
  'i could grow my hair back in this time.',
  'shall i come back tomorrow?',
  'i can see you counting on your fingers.',
  'stuck? think of the last thing that made you mad.',
  'i’ve got a meeting in five minutes.',
]

export const guesses = (n: number) => (n === 1 ? '1 guess' : `${n} guesses`)

export const totalOf = (view: View) => view.score.reduce((sum, line) => sum + line.points, 0)

/** 1204 becomes "1,204" and -50 becomes "−50", with a real minus sign. */
export const points = (n: number) => n.toLocaleString('en-US').replace('-', '−')

// Hot Head

/** The server sends an index, never free-form chat. */
export const HECKLES = [
  { item: 'Tomato', shout: 'Boooo!' },
  { item: 'Cream pie', shout: 'Catch!' },
  { item: 'Rubber duck', shout: 'DUCK!' },
] as const

export const HAZARDS = {
  rooftop: { name: 'Steam blast', effect: 'Flip row', says: 'opened the vents!' },
  volcano: { name: 'Eruption', effect: 'Shake keys', says: 'woke the volcano!' },
  boardroom: { name: 'Paper jam', effect: 'Ink row', says: 'broke the printer!' },
} as const

/** Norm in Hot Head, from where one player is sitting. */
export function partyLine(view: PartyView, me: string, shielded = false): Line {
  const name = (id: string | null) => view.players.find((player) => player.id === id)?.name ?? 'someone'
  const holder = name(view.holder)

  if (view.status === 'lobby') {
    if (view.settings.rated) {
      if (view.players.length < 2) {
        return { says: 'i’ve got one chair left.', means: 'Waiting for a ranked opponent. First to two wins takes the match.', look: 'smug' }
      }
      return {
        says: view.host === me ? 'They showed up. Hit start!' : 'both here? good. i hate waiting.',
        means: 'The higher your ratings, the less time you get and the more tricks Norm plays.',
        look: 'smug',
      }
    }
    if (view.host === me) {
      if (view.settings.public && view.players.length === 1) {
        return { says: 'door’s open. i’ll watch the stairs.', means: 'Players can find this room in Quickplay or join by code.', look: 'smug' }
      }
      return {
        says: view.players.length === 1 ? 'just us? call for backup!' : 'everyone here? light the fuse.',
        means: view.players.length === 1 ? 'Send the room link or code to a friend.' : 'Pass with a new five-letter word. Angry words put the next player’s keys in ABC order.',
        look: 'smug',
      }
    }
    return { says: 'pick a spot. mind the fuse.', means: 'Pass with a new five-letter word. Angry words put the next player’s keys in ABC order.', look: 'smug' }
  }

  if (view.status === 'over') {
    const last = view.ended ? ` The last word was ${view.ended.answer.toUpperCase()}.` : ''
    if (view.winner === me) return { says: 'you won. best of nineteen?', means: `You're the last one left. You win.${last}`, look: 'smug' }
    return { says: 'one more round. i’ll get you this time.', means: `${name(view.winner)} is the last one standing.${last}`, look: 'laughing' }
  }

  if (view.ended) {
    const { how, who, answer, lostHeart } = view.ended
    const word = answer.toUpperCase()
    if (how === 'solved') {
      const outcome = lostHeart ? `${lostHeart === me ? 'You' : name(lostHeart)} lost a heart.`
        : view.settings.rated ? 'Each opponent lost a heart.' : 'Everyone keeps their hearts.'
      return {
        says: who === me ? `how’d you get ${word} so fast?` : `${name(who)} got it. ${word}!`,
        means: `${who === me ? 'You' : name(who)} solved it. ${outcome}`,
        look: 'happy',
      }
    }
    const survivor = view.players.find(p => p.id === who && !p.out)
    if (survivor) {
      const left = survivor.lives === 1 ? '1 life' : `${survivor.lives} lives`
      return {
        says: who === me ? `BOOM. still standing?` : `BOOM. ${survivor.name}, you’ve got ${left} left.`,
        means: `${who === me ? 'You have' : survivor.name + ' has'} ${left} left. The word was ${word}.`,
      }
    }
    if (who === me) return { says: 'BOOM. save me a seat.', means: `Norm blew up while you had him, so you're out. The word was ${word}.` }
    return { says: `BOOM. see you next round, ${name(who)}!`, means: `${name(who)} had Norm when he blew up, so they're out. The word was ${word}.` }
  }

  const mine = view.holder === me
  if (view.mapAction && !shielded) {
    const { arena, from, revenge } = view.mapAction
    const culprit = from === me ? 'You' : name(from)
    const hazard = HAZARDS[arena]
    return {
      says: `${revenge ? 'Revenge! ' : ''}${culprit} ${hazard.says}`,
      means: mine
        ? arena === 'rooftop' ? 'Your row flips back at five letters.'
          : arena === 'volcano' ? 'Five letters stop the shaking.' : 'Fill all five tiles to clear the ink.'
        : `${hazard.name} on ${holder} until the fifth letter.`,
      look: 'laughing',
    }
  }
  // The shield blocks typing tricks. Duck bounces and clock penalties still apply.
  if (view.duck?.phase === 'armed' && (!shielded || (view.duck.kind ?? 'duck') === 'duck')) {
    const culprit = view.duck.from === me ? 'You' : name(view.duck.from)
    const kind = view.duck.kind ?? 'duck'
    if (kind === 'ink') {
      return {
        says: `${culprit} threw an ink bomb.`,
        means: mine ? 'Your letters are inked until all 5 are filled.' : `${holder}’s typing row is covered in ink.`,
        look: 'smug',
      }
    }
    if (kind === 'cipher') {
      return {
        says: `${culprit} cast a cipher hex.`,
        means: mine ? `The symbols stand for letters in ${view.dropped ? 'ABC' : 'QWERTY'} order.` : `${holder} is typing through symbols.`,
        look: 'laughing',
      }
    }
    if (kind === 'quake') {
      return {
        says: `${culprit} dropped a quake stomp.`,
        means: mine ? 'Your row and keys shake until all 5 letters are in.' : `${holder}’s keyboard is shaking.`,
        look: 'laughing',
      }
    }
    if (kind === 'blind') {
      return {
        says: `${culprit} killed the lights.`,
        means: mine ? 'Your typed letters stay hidden until all 5 are filled.' : `${holder} is typing blind.`,
        look: 'smug',
      }
    }
    if (kind === 'scramble') {
      return {
        says: `${culprit} scrambled the keys.`,
        means: mine ? 'On-screen keys jump around after every letter.' : `${holder}’s keys are scrambling on every tap.`,
        look: 'laughing',
      }
    }
    return {
      says: `${culprit} set a duck trap!`,
      means: mine ? 'Play an angry word or solve it, or you go twice!' : `${holder} goes twice unless they play an angry word or solve it.`,
      look: 'smug',
    }
  }
  if (view.duck?.phase === 'spent' && view.duck.kind === 'steal' && view.duck.target === view.holder && view.heckle?.line === 2) {
    const culprit = view.duck.from === me ? 'You' : name(view.duck.from)
    return {
      says: `${culprit} used Time thief!`,
      means: 'It takes up to four seconds off the clock and leaves the last five alone.',
      look: 'laughing',
    }
  }
  if (view.duck?.phase === 'bounced') {
    return {
      says: mine ? 'miss me already?' : `back to you, ${holder}!`,
      means: mine ? 'Guess again! Your clock reset and your keys flipped.' : `${holder} has to guess again with upside-down keys!`,
      look: 'laughing',
    }
  }
  if (view.faking) return { says: 'BOOM. made you flinch.', means: "False alarm. The clock is still running.", look: 'laughing' }

  const last = view.rows.at(-1)
  // Letters and clock ticks shouldn't change the line mid-sentence.
  const beat = view.code + view.round + ':' + view.rows.length + holder + (last?.word ?? '')
  if (mine && view.trick) {
    if (shielded) return { says: 'who sold you that shield?', means: 'Trick blocked. Keep typing.', look: 'smug' }
    const trick = FIRST_LETTER[view.trick]
    const aside = {
      flip: 'tilt your head. more. keep going.',
      mirror: 'start at the other end.',
      blackout: 'what color was that key again?',
      ink: 'that pen was in my good shirt.',
      echo: 'do i hear an echo? echo?',
      wingdings: 'my printer does that too.',
      quake: 'it’s the desk. my hands are steady.',
      scramble: 'i swear the E was just there.',
      blind: 'you were keeping track, right?',
      tiny: 'that’s what we call fine print.',
    }
    const means = view.trick === 'flip' ? 'Your row turns upright on the fifth letter.'
      : view.trick === 'wingdings' && view.dropped ? 'The symbols stand for letters in ABC order.'
      : trick.means
    return { ...trick, says: pick([trick.says, aside[view.trick]], beat), means }
  }
  if (last?.angry && view.dropped) {
    const pass = view.reversed ? 'Reversed!' : 'Hot pass!'
    return {
      says: `${pass} ${last.word.toUpperCase()} set me off.`,
      means: mine ? 'Your keys are in ABC order. Enter any new five-letter word.' : `${holder}’s keys are in ABC order this turn.`,
    }
  }
  const knockoutTip = !last && isKnockout(view) ? 'Solve to take a heart. No refills.' : null
  if (mine) {
    if (view.dropped) return { says: 'i tidied up your keyboard.', means: 'Your keys are in ABC order. Type a five-letter word.' }
    const lines = view.rage >= 5 ? ['MY TIE’S ON FIRE.', 'WHO TURNED UP THE HEAT?', 'THAT’S MY LAST GOOD SHIRT!']
      : view.rage >= 3 ? ['is that smoke coming from me?', 'i can feel my ears getting hot.', 'hurry up. i smell burnt hair.']
      : last ? ['your turn. make it quick.', 'got a better word?', 'go on. pass me back.']
      : ['you go first. i’m on break.', 'five letters. let’s hear it.', 'go on, light the fuse.']
    return { says: pick(lines, beat), means: knockoutTip ?? (last ? 'Pass with a word nobody’s tried this round.' : 'Type any five-letter word. An angry one puts the next player’s keys in ABC order.') }
  }
  if (view.reversed) return { says: 'we’re going the other way.', means: `Direction reversed. ${holder} has Norm.` }
  if (view.players.find((player) => player.id === me)?.out) {
    return { says: 'you in the back. behave.', means: 'You’re out, but you can still heckle.' }
  }
  const bot = view.players.find(player => player.id === view.holder)?.bot
  const lines = bot
    ? [`${holder}, use both hands.`, `easy on the keys, ${holder}.`, 'i can hear the gears turning.', 'how long can five letters take?', 'i miss playing against the toaster.']
    : [`your move, ${holder}.`, `${holder}, i’m on my lunch break.`, `any day now, ${holder}.`]
  return {
    says: pick(lines, beat),
    means: last
      ? `${last.by === me ? 'You' : name(last.by ?? null)} passed with ${last.word.toUpperCase()}.`
      : knockoutTip ?? 'Watch the letters. Solve the word to save everyone.',
  }
}
