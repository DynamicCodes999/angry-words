import { daysBetween } from './days.ts'
import { eventOn } from './events.ts'
import type { Tally } from './tally.ts'
import type { Look, Mark, Row, View } from './types.ts'

const COLORS: Record<Mark, string> = { hit: 'green', near: 'yellow', miss: 'gray' }

/** What Norm says, what that means in plain English, and the face he makes while saying it. */
export type Line = { says: string; means?: string; look?: Look }

/** Where Norm ends up after a guess. Every line is about something the player can see right now. */
export function normSays(view: View): Line {
  const { status, rows, answer, day } = view
  const seed = rows.map((row) => row.word).join('') || day
  const word = answer?.toUpperCase()

  if (status === 'won') {
    const lines =
      rows.length <= 3
        ? [`nah jk it was ${word}. you cooked`, `jk it's ${word}. how'd you get that so fast`]
        : [`nah jk it was ${word}. took you long enough`, `jk you got it, it was ${word}. finally bro`]
    return { says: pick(lines, seed), means: 'You won!', look: 'happy' }
  }
  if (status === 'lost') {
    return {
      says: pick([`it was ${word}. wtf were those guesses`, `it was ${word} bro, you sold so bad`, `how did you not get ${word}`], seed),
      means: 'You lost this one.',
    }
  }
  if (rows.length === 0 && !view.daily) {
    return {
      says: pick(["practice round. this one don't count lol", 'another one? you must love losing'], seed),
      means: "Practice words don't change your streak. Type a word and press Enter.",
    }
  }
  const event = eventOn(day)
  if (rows.length === 0 && event) return { says: event.hello, means: `${event.name}: ${event.rule}` }
  if (rows.length === 0) {
    return {
      says: pick(["yo i'm norm. guess the angry word", "yo it's norm. go ahead, guess something"], seed),
      means: 'Type any five-letter word, then press Enter.',
    }
  }
  if (rows.length === 1) return { says: roast(rows), means: 'Those colors are all real. You have 5 guesses left.' }

  const left = 6 - rows.length
  const hidden = rows.at(-1)!.hiddenLies
  if (hidden === 0) return { says: roast(rows), means: `Every color is real today. You have ${guesses(left)} left.` }
  if (rows.length === 2) {
    const [count, is] = hidden === 1 ? ['one', 'is'] : ['two', 'are']
    return {
      says: pick([`btw i lied about ${count} of those lol`, `lol ${count} of those colors ${is} fake`], seed),
      means: `${hidden === 1 ? 'One color' : 'Two colors'} in that row ${is} wrong. Guess again and he'll show you which.`,
      look: 'smug',
    }
  }

  // The row before this one just got exposed. Name every tile that lied in it.
  const exposed = rows.at(-2)!
  const fakes = exposed.lies.map(({ at, showed }) => ({ letter: exposed.word[at].toUpperCase(), showed, real: exposed.marks[at] }))
  const lie = fakes.map(({ letter, showed }) => `${COLORS[showed]} ${letter}`).join(' and ')
  const truth = fakes.map(({ letter, real }) => `the ${letter} is really ${COLORS[real]}`).join(' and ')
  const [that, was] = fakes.length > 1 ? ['the', 'were'] : ['that', 'was']
  const lines =
    left === 1
      ? [`${that} ${lie} ${was} fake too. last guess bro`, `the ${lie} ${was} cap. you got one guess left`]
      : [`yeah ${that} ${lie} ${was} fake lol`, `nah ${that} ${lie} ${was} cap`]
  return {
    says: pick(lines, seed),
    means: `${truth[0].toUpperCase()}${truth.slice(1)}. Your new row has ${hidden === 1 ? 'a wrong color' : 'two wrong colors'} too.`,
    look: 'smug',
  }
}

/** From 0 (won, or nothing happened yet) to 6 (lost). */
export function rageOf({ status, rows }: View) {
  if (status === 'won') return 0
  return status === 'lost' ? 6 : Math.min(5, rows.length)
}

/** Makes fun of the newest guess, going only by the colors on screen. */
export function roast(rows: Row[]) {
  const { word } = rows.at(-1)!
  const { greens, yellows } = colorsOf(rows)
  const dead = deadLetter(rows)

  if (greens === 5) return rows.at(-1)!.hiddenLies > 1 ? 'five greens but two of em are fake lol' : "five greens but one of em's fake lol"
  if (greens === 4) return pick(['one letter off bro', 'damn that was close. still wrong tho'], word)
  if (dead) return pick([`bro there's no ${dead}. we been knew that`, `why you still using ${dead}, it's gray`], word)
  if (greens + yellows === 0) return pick(['wtf kinda guess was that', 'not even one letter? you buggin'], word)
  if (greens === 0) return pick(['no greens? you just guessing', 'zero greens bro come on'], word)
  return pick([`${greens} green, that's it?`, `wow ${greens} green. want a cookie?`], word)
}

export function stampFor(rows: Row[]) {
  const { greens, yellows } = colorsOf(rows)
  if (greens === 4) return 'SO CLOSE'
  if (greens + yellows === 0) return 'ZERO'
  return ['NOPE', 'LOL NO', 'BRUH', 'NAH', 'TRASH'][rows.length - 1]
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

// Pranks

export const AUTOCORRECT = 'relax'
export const AUTOCORRECTING: Line = { says: 'hold up you spelled that wrong', look: 'smug' }
export const AUTOCORRECTED: Line = {
  says: 'there, you meant RELAX',
  means: 'Norm changed your word. Delete it and type yours again.',
  look: 'smug',
}
export const yoink = (letter: string): Line => ({
  says: `yoink, i'll take that ${letter.toUpperCase()}`,
  means: 'Norm took your last letter. Type it again.',
  look: 'smug',
})
export const DROPPED_KEYBOARD: Line = {
  says: 'oops i dropped your keyboard',
  means: 'The keys on screen are in ABC order until you guess.',
  look: 'laughing',
}
export const FLIPPED_BOARD: Line = {
  says: 'lemme fix this screen for you',
  means: 'Norm flipped the board. It goes back after this guess.',
  look: 'laughing',
}
export const TIMER: Line = { says: 'you got 10 seconds hurry up', means: 'Norm started a timer.' }
export const TIMES_UP: Line = {
  says: "lol why you rushing, it's not even real",
  means: 'The timer was fake. Take all the time you want.',
  look: 'laughing',
}

/** Asked before the last guess. */
export const DOUBTS: Line[] = [
  { says: "that's your last guess, you sure?", means: 'Press Enter again to lock it in.', look: 'smug' },
  { says: 'like sure sure?', means: 'Press Enter one more time.', look: 'smug' },
]
export const CHECKING: Line[] = [
  { says: 'checking your word... 64%' },
  { says: 'checking your word... 98%' },
  { says: 'checking your word... 99%' },
  { says: 'oops back to 3%', means: "He's just stalling.", look: 'laughing' },
]

/** What happens when you mash the Rage Quit button. It never quits. */
export const rageQuit = (times: number): Line => ({
  says: RAGE_QUITS[Math.min(times, RAGE_QUITS.length) - 1],
  means: `That button doesn't do anything. You've hit it ${times === 1 ? 'once' : `${times} times`}.`,
  look: 'laughing',
})
const RAGE_QUITS = [
  'nah you not leaving',
  "lol that don't do nothing",
  "bro it's not even plugged in",
  "keep going maybe it'll work",
  'you good?',
  'you STILL clicking it',
  'ok now you just embarrassing yourself',
]

// Everything else

export const TOO_SHORT: Line = { says: "bro that's not even five letters", means: 'Type five letters, then press Enter.' }
export const NO_WIFI: Line = { says: 'your wifi buggin', means: "Can't reach the game. Check your internet and try again." }
export const FAKE_HINT: Line = { says: 'it has 5 letters lol', means: 'Tap it again for a real hint.', look: 'laughing' }
export const REAL_HINT: Line = { says: "fine but that's weak", means: 'Your hint is right below. It costs 50 points if you win.' }
export const NO_APOLOGY: Line = { says: 'nah say sorry first', means: 'Tap "Sorry, Norm" to play again.', look: 'smug' }
export const lostStreak = (days: number, answer: string): Line => ({
  says: `there goes your ${days} day streak LMAOOO`,
  means: `You lost. The word was ${answer.toUpperCase()}, and your streak is back to 0.`,
  look: 'laughing',
})
export const wonStreak = (days: number): Line => ({
  says: `${days} days in a row?? who keeps letting you in`,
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
  'helloooo',
  'bro what are you thinking about',
  'my grandma guesses faster than this',
  'stop staring at me and guess',
  "take your time i'm only on fire",
  'BRO GUESS SOMETHING',
]

export const guesses = (n: number) => (n === 1 ? '1 guess' : `${n} guesses`)

export const totalOf = (view: View) => view.score.reduce((sum, line) => sum + line.points, 0)

/** 1204 becomes "1,204" and -50 becomes "−50", with a real minus sign. */
export const points = (n: number) => n.toLocaleString('en-US').replace('-', '−')
