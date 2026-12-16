import { daysBetween } from './days.ts'
import { judgeCall } from './calls.ts'
import { eventOn, wordBonus } from './events.ts'
import type { Tally } from './tally.ts'
import type { Look, Mark, PartyView, Row, View } from './types.ts'

const COLORS: Record<Mark, string> = { hit: 'green', near: 'yellow', miss: 'gray' }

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
        ? [`okay nerd, it was ${word}. who leaked it to you?`, `${word}. chill out tryhard, i wasn't even mad yet.`]
        : [`ugh fine, ${word}. took you long enough, punk.`, `${word}. pure luck bro. you're still buns.`]
    return { says: pick(lines, seed), means: 'You won!', look: 'happy' }
  }
  if (status === 'lost') {
    const close = rows.findLast(row => row.marks.filter(mark => mark === 'hit').length === 4)
    if (close && word) {
      const at = close.marks.findIndex(mark => mark !== 'hit')
      return {
        says: `${close.word.toUpperCase()}? one letter off bro, you choked so hard.`,
        means: `Swap the ${close.word[at].toUpperCase()} for ${word[at]} and you had ${word}.`,
        look: 'smug',
      }
    }
    return {
      says: pick([`it was ${word}. ur buns dude, want a 7th try?`, `${word}. massive skill issue, punk.`], seed),
      means: 'You lost this one.',
    }
  }
  if (rows.length === 0 && !view.daily) {
    return {
      says: pick(["practice mode? yeah bro, you desperately need it.", "back in practice? certified buns."], seed),
      means: "Any five-letter word works in practice. Your streak is safe.",
    }
  }
  const event = eventOn(day)
  if (rows.length === 0 && event) return { says: event.hello, means: 'Use five-letter words about anger, fights or getting even.' }
  if (rows.length === 0) {
    return {
      says: pick(["alright punk, i'm norm. drop a guess.", "five letters, something angry. don't embarrass yourself, nerd."], seed),
      means: 'Try five letters about anger or a fight, like IRATE or PUNCH.',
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
  if (hidden === 0) return { says: roast(rows, view.id), means: `Every color is real today. You have ${guesses(left)} left.` }
  if (rows.length === 2) {
    const [count, is] = hidden === 1 ? ['one', 'is'] : ['two', 'are']
    return {
      says: pick([`oh by the way, i lied about ${count} of those. good luck.`, `psst... ${count} of those colors ${is} totally fake.`], seed),
      means: 'Tap a fake tile. Catch him on your next guess to block a typing trick.',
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
    ? pick(["ugh, alright nerd, no typing trick this turn.", "okay punk, you caught me. i'll chill for one turn."], seed)
    : pick(["who snitched?!", "alright nerd, you caught me.", "quit staring at my face, weirdo."], seed)
  const reaction = verdict === 'caught'
    ? caught
    : verdict === 'missed'
      ? pick(["nah bro, i actually told the truth on that one!", "haha fell right for it, ur buns dude.", "wrong tile punk. wanna embarrass yourself again?"], seed)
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

  if (greens === 5) return 'wait, all green? hold up nerd, check again.'
  if (greens === 4) return pick(["four greens?? chill out nerd, back off.", "bro stop sweating so hard.", "one more green and i'm flipping the table, punk."], seed)
  if (dead) return pick([`${dead} again? bro wtf was that answer, it was gray.`, `bro ${dead} is literally dead. ur buns dude.`], seed)
  if (greens + yellows === 0) return pick([`${word.toUpperCase()}?? bro wtf was that answer.`, '0 for 5. ur actually buns dude.', 'not a single hit punk. did you close your eyes?'], seed)
  if (greens === 0) return pick(['right letters, awful aim bro.', 'zero greens? straight up skill issue.', 'all those yellows and zero greens, nerd.'], seed)
  return pick([`${greens} green? ur buns dude, that's it?`, `oh wow, ${greens} green. want a medal, nerd?`, `fine, take your ${greens} green, punk.`], seed)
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
  keyboard: { says: 'oops i dropped your keyboard', means: 'The keys on screen are in ABC order until you guess.', look: 'laughing' },
  flip: { says: 'better from down here?', means: 'The board flips back on letter five.', look: 'laughing' },
  gravity: { says: 'butterfingers.', means: 'Your letters fall to the bottom. Letter five pulls them back up.', look: 'smug' },
  spinner: { says: 'keep typing. i love this part.', means: 'Norm turned the board. The full word lands upright.', look: 'laughing' },
  timer: { says: 'you got 10 seconds hurry up', means: 'Norm started a timer.' },
  mirror: { says: 'looks fine from my side.', means: 'This row reads right to left. Your word still submits normally.', look: 'smug' },
  ink: { says: 'my pen leaked. keep typing.', means: 'The ink clears when you fill all five boxes.', look: 'smug' },
  blackout: { says: 'argue with the paint department.', means: 'Keyboard colors are off for one guess. Check the board.', look: 'laughing' },
  echo: { says: 'stuck key. key. key. key.', means: 'Only the dark letters count. Keep typing.', look: 'laughing' },
  detour: { says: 'here. no, over here.', means: 'Your row jumped down. Letter five brings it home.', look: 'smug' },
  wingdings: { says: 'switched your font. good luck reading that.', means: 'Your guessing font is in symbols for one turn. Keys stay in QWERTY order.', look: 'laughing' },
  quake: { says: 'QUIT POUNDING MY KEYS NERD!!', means: 'Your typing row and keys shake violently until letter five.', look: 'mad' },
  scramble: { says: 'good luck finding the next key, punk.', means: 'On-screen keys re-shuffle after every letter you type.', look: 'laughing' },
  blind: { says: 'lights out punk. memorize your own word.', means: 'Typed letters stay invisible until all 5 boxes are full.', look: 'smug' },
  tiny: { says: 'squint harder nerd, i shrank your letters.', means: 'Your letters and keys shrink to ant size until letter five.', look: 'laughing' },
} satisfies Record<string, Line>

export const AUTOCORRECT = 'relax'
export const AUTOCORRECTING: Line = { says: 'hold up you spelled that wrong', look: 'smug' }
export const AUTOCORRECTED: Line = {
  says: 'fine. have it your way.',
  means: 'Your word is back. Press Enter to submit it.',
  look: 'smug',
}
export const yoink = (letter: string): Line => ({
  says: `yoink, i'll take that ${letter.toUpperCase()}`,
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

export const lastGuess = (index: number) => FINALS[((index % FINALS.length) + FINALS.length) % FINALS.length]

/** What happens when you mash the Rage Quit button. It never quits. */
export const rageQuit = (times: number): Line => ({
  says: RAGE_QUITS[Math.min(times, RAGE_QUITS.length) - 1],
  means: `You’re still playing. You’ve hit it ${times === 1 ? 'once' : `${times} times`}.`,
  look: 'laughing',
})
const RAGE_QUITS = [
  'nice try punk, i glued that button down.',
  'go ahead bro, mash it harder.',
  "it’s not even plugged in, nerd.",
  "keep clicking maybe you'll stop being buns",
  'bro you good?',
  'you STILL clicking it?? actual bot behavior',
  'cry about it, i can do this all day.',
]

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
]
export const fakeHint = (index: number): Line => ({
  says: FAKE_HINTS[Math.abs(index) % FAKE_HINTS.length],
  means: 'Tap it again for a real hint.',
  look: 'laughing',
})
export const realHint = (day: string): Line => ({
  says: "fine. one hint.",
  means: `You'll give up ${wordBonus(day)} Heat if you win.`,
})
export const NO_APOLOGY: Line = { says: 'nah say sorry first', means: 'Tap "Sorry, Norm" to play again.', look: 'smug' }
export const lostStreak = (days: number, answer: string): Line => ({
  says: `there goes your ${days}-day streak.`,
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
  'helloooo? anybody home, nerd?',
  'bro you waiting for the letters to type themselves?',
  'my grandma types faster than this, punk',
  'quit staring at me and guess already bro',
  "no rush, i'm literally on fire over here",
  'BRO JUST GUESS SOMETHING',
  "hurry up dude, ur cooked anyway.",
  'did your brain just lag out?',
  'hello? did your keyboard rage quit before you did?',
  'all that thinking just to guess something buns.',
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

/** Norm in Hot Head, from where one player is sitting. */
export function partyLine(view: PartyView, me: string): Line {
  const name = (id: string | null) => view.players.find((player) => player.id === id)?.name ?? 'someone'
  const holder = name(view.holder)

  if (view.status === 'lobby') {
    if (view.settings.rated) {
      if (view.players.length < 2) {
        return { says: 'Waiting on an opponent…', means: 'Ranked 1v1 is Best of 3. Clock starts at 30s and gets faster as you climb.', look: 'smug' }
      }
      return {
        says: view.host === me ? 'They showed up. Hit start!' : 'Opponent is in. Ready up.',
        means: 'Higher Ranked Elo means faster clocks and nastier Norm tricks.',
        look: 'smug',
      }
    }
    if (view.host === me) {
      if (view.settings.public && view.players.length === 1) {
        return { says: 'Doors open. Who’s feeling brave?', means: 'Players can find this room in Quickplay or join by code.', look: 'smug' }
      }
      return {
        says: view.players.length === 1 ? 'Just us? Call for backup!' : 'Everyone here? Let’s go!',
        means: view.players.length === 1 ? 'Send the room link or code to a friend.' : 'Any five-letter word passes me. Angry words mess with the next player’s keys.',
        look: 'smug',
      }
    }
    return { says: 'Take a seat. Mind the fuse!', means: 'Pass with any five-letter word. An angry one scrambles the next player’s keys.', look: 'smug' }
  }

  if (view.status === 'over') {
    const last = view.ended ? ` The last word was ${view.ended.answer.toUpperCase()}.` : ''
    if (view.winner === me) return { says: 'alright punk, you survived me. this time.', means: `You're the last one left. You win.${last}`, look: 'smug' }
    return { says: 'cooked! run it back, nerd.', means: `${name(view.winner)} is the last one standing.${last}`, look: 'laughing' }
  }

  if (view.ended) {
    const { how, who, answer } = view.ended
    const word = answer.toUpperCase()
    if (how === 'solved' && who === me) {
      return { says: `ugh fine nerd, you got it. ${word}`, means: "You guessed the word, so nobody's out this round. A new word is coming.", look: 'happy' }
    }
    if (how === 'solved') {
      return { says: `${name(who)} actually got it. it was ${word}`, means: `${name(who)} guessed the word, so nobody's out this round. A new word is coming.`, look: 'happy' }
    }
    const survivor = view.players.find(p => p.id === who && !p.out)
    if (survivor) {
      const left = survivor.lives === 1 ? '1 life' : `${survivor.lives} lives`
      return {
        says: who === me ? `BOOM. ur buns dude, ${left} left!` : `BOOM. ${survivor.name} got cooked, ${left} left!`,
        means: `${who === me ? 'You have' : survivor.name + ' has'} ${left} left. The word was ${word}.`,
      }
    }
    if (who === me) return { says: 'BOOM. ur COOKED dude, sit down', means: `Norm blew up while you had him, so you're out. The word was ${word}.` }
    return { says: `BOOM. bye ${name(who)}, skill issue`, means: `${name(who)} had Norm when he blew up, so they're out. The word was ${word}.` }
  }

  const mine = view.holder === me
  if (view.duck?.phase === 'armed') {
    const culprit = view.duck.from === me ? 'You' : name(view.duck.from)
    const kind = view.duck.kind ?? 'duck'
    if (kind === 'ink') {
      return {
        says: `${culprit} threw an ink bomb!`,
        means: mine ? 'Your letters are inked until all 5 are filled!' : `${holder}’s typing row is covered in ink!`,
        look: 'smug',
      }
    }
    if (kind === 'cipher') {
      return {
        says: `${culprit} cast a cipher hex!`,
        means: mine ? 'Symbols on your keys! QWERTY spots still work.' : `${holder} is typing through unreadable symbols!`,
        look: 'laughing',
      }
    }
    if (kind === 'quake') {
      return {
        says: `${culprit} dropped a quake stomp!`,
        means: mine ? 'Your row and keys shake wildly until 5 letters!' : `${holder}’s whole keyboard is rattling!`,
        look: 'laughing',
      }
    }
    if (kind === 'blind') {
      return {
        says: `${culprit} killed the lights!`,
        means: mine ? 'Your typed letters stay hidden until all 5 are filled!' : `${holder} is typing completely blind!`,
        look: 'smug',
      }
    }
    if (kind === 'scramble') {
      return {
        says: `${culprit} scrambled the keys!`,
        means: mine ? 'On-screen keys jump around after every letter!' : `${holder}’s keys are scattering on every tap!`,
        look: 'laughing',
      }
    }
    return {
      says: `${culprit} set a duck trap!`,
      means: mine ? 'Play an angry word or solve it, or you go twice!' : `${holder} goes twice unless they play an angry word or solve it.`,
      look: 'smug',
    }
  }
  if (view.duck?.phase === 'spent' && view.duck.kind === 'steal' && view.heckle?.line === 2) {
    const culprit = view.duck.from === me ? 'You' : name(view.duck.from)
    return {
      says: `${culprit} stole 4 seconds! MOVE IT!`,
      means: mine ? 'Time thief shaved 4 seconds off your clock!' : `${holder} just lost 4 seconds!`,
      look: 'laughing',
    }
  }
  if (view.duck?.phase === 'bounced') {
    return {
      says: mine ? 'Miss me already?' : `Right back to ${holder}!`,
      means: mine ? 'Guess again! Your clock reset and your keys flipped.' : `${holder} has to guess again with upside-down keys!`,
      look: 'laughing',
    }
  }
  if (view.faking) return { says: 'BOOM. made you flinch.', means: "False alarm. Keep playing!", look: 'laughing' }

  const last = view.rows.at(-1)
  if (mine && view.trick) {
    const trickLines = {
      flip: { says: 'upside down turn. good luck.', means: 'Your typing row flips upside down until 5 letters.' },
      mirror: { says: 'backwards turn. keep up.', means: 'Your letters fill right to left this turn.' },
      blackout: { says: 'hid your key colors. hope you paid attention.', means: 'Keyboard hint colors are off this turn.' },
      ink: { says: 'oops, spilled ink on your row.', means: 'Your letters stay covered until all 5 are typed.' },
      echo: { says: 'echo… echo… echo…', means: 'Your newest letter echoes across the empty boxes.' },
      wingdings: { says: 'changed your font. figure it out.', means: 'Keys are still in normal QWERTY spots.' },
      quake: { says: 'QUIT MASHING MY KEYS!!', means: 'Your row and keys shake until all 5 letters are in.' },
      scramble: { says: 'catch your keys, they’re running.', means: 'On-screen keys scramble after every letter you type.' },
      blind: { says: 'lights out. type it from memory.', means: 'Typed letters stay hidden until all 5 are filled.' },
      tiny: { says: 'hope you brought glasses.', means: 'Your letters and keys shrink until 5 letters.' },
    } as const
    return { ...trickLines[view.trick], look: 'smug' }
  }
  if (last?.angry && view.dropped) {
    const pass = view.reversed ? 'Reversed!' : 'Hot pass!'
    return {
      says: `${pass} ${last.word.toUpperCase()} set me off.`,
      means: mine ? 'Your keys are in ABC order. Enter any new five-letter word.' : `${holder}’s keys are in ABC order this turn.`,
    }
  }
  if (mine) {
    if (view.dropped) return { says: 'oops. i dropped your keyboard.', means: 'Your keys are in ABC order. Type a five-letter word.' }
    const says = view.rage >= 5 ? "I’M ABOUT TO BLOW!" : view.rage >= 3 ? "smell something burning?" : 'your turn. tick tock.'
    return { says, means: 'Enter any five-letter word. Angry words mess with the next player’s keys.' }
  }
  if (view.reversed) return { says: 'changed my mind.', means: `Direction reversed. ${holder} has Norm.` }
  if (view.players.find((player) => player.id === me)?.out) {
    return { says: 'still here?', means: 'You’re out, but you can still heckle.' }
  }
  return {
    says: view.rage >= 5 ? `${holder}, my ears are smoking!` : `your move, ${holder}.`,
    means: last
      ? `${last.by === me ? 'You' : name(last.by ?? null)} passed with ${last.word.toUpperCase()}.`
      : 'Watch the letters. Solve the word to save everyone.',
  }
}
