import { judgeCall } from './calls.ts'
import { COLORS, normSays, type Line } from './copy.ts'
import { wordNumber } from './days.ts'
import { hash, rotation } from './trickOrder.ts'
import type { View } from './types.ts'
import { wordIdeas } from './wordIdeas.ts'

const PERSONALITIES = ['passive', 'unhinged', 'nice', 'classic', 'confident', 'sleepy'] as const
export type Personality = typeof PERSONALITIES[number]
export type Reaction = Line & { panic?: boolean; outburst?: boolean; openers?: [string, string] }

// The puzzle owns the date, even on resume. Use a separate shuffle from the pranks.
export const personalityOn = (day: string) => rotation(PERSONALITIES, wordNumber(day) - 1, 'norm:')

// Short enough to leave room for the rules in the same bubble on a phone.
const voices = {
  passive: {
    hello: ['six tries. take all six.', 'i admire your persistence.'],
    first: 'well, you got the length right.',
    second: 'lovely. you’ve filled two rows.',
    third: 'bold choice. very bold.',
    fourth: 'so much for the warm-up.',
    caught: 'look at you paying attention.',
    missed: 'such conviction, too.',
    last: 'saving the good one for last?',
    check: ['let’s give that a chance.', 'interesting spelling.', 'you’re sticking with that?'],
    ready: ['sleep on it if you need to.', 'brave of you.', 'go on. surprise me.'],
    short: 'a promising start to a word.',
    hint: 'nothing wrong with asking for help.',
    idle: ['take your time. i’ve canceled lunch.', 'no, really. i like waiting.'],
    won: ['i knew you’d get there. eventually.', 'well done. all by yourself, too.'],
    lost: ['i liked your enthusiasm.', 'you did your best. i assume.'],
  },
  unhinged: {
    hello: ['WHO GAVE YOU SIX TRIES?!', 'MY DOCTOR SAID NO MORE GAMES.'],
    first: 'WE JUST STARTED AND I’M SWEATING.',
    second: 'THAT’S IT. THE TIE’S COMING OFF.',
    third: 'I CAN FEEL MY PULSE IN MY TEETH.',
    fourth: 'STOP. THINKING. SO LOUD.',
    caught: 'WHO TALKED?!',
    missed: 'YOU PICKED THAT ONE?!',
    last: 'I CAN HEAR MY EYEBROWS.',
    check: ['GIVE ME THAT.', 'WHAT NOW?!', 'EVERYBODY QUIET!'],
    ready: ['HIT IT. I DARE YOU.', 'DON’T YOU DARE.', 'I CAN’T WATCH.'],
    short: 'FIVE. I SAID FIVE!',
    hint: 'FINE! TAKE IT!',
    idle: ['I CAN HEAR YOU THINKING!', 'I’M GOING TO EAT THIS DESK.'],
    won: ['I WANT A DIFFERENT WORD!', 'THAT WAS MY GOOD TIE!'],
    lost: ['I WIN! WHY AM I STILL YELLING?!', 'SOMEBODY WRITE THIS DOWN!'],
  },
  nice: {
    hello: ['hey. we’ve got this.', 'i’m rooting for you today.'],
    first: 'good start. we’re a team, right?',
    second: 'oh, you thought i was on your side.',
    third: 'i love that you believed me.',
    fourth: 'you’re doing great. for me.',
    caught: 'after all i’ve done for you?',
    missed: 'you still trust me. that’s sweet.',
    last: 'go on. i’ll look away.',
    check: ['let me help.', 'fingers crossed.', 'let’s have a look.'],
    ready: ['looks good to me.', 'trust your gut.', 'you’ve got this.'],
    short: 'nearly there. keep going.',
    hint: 'just between us, okay?',
    idle: ['take your time. i’ll wait.', 'you can do this.'],
    won: ['see? i was helping.', 'we won! what do you mean, “we”?'],
    lost: ['i was rooting for me.', 'i did say we’d finish together.'],
  },
  confident: {
    hello: ['calling it now. you lose in six.', 'i’ve already written my victory speech.'],
    first: 'one down. exactly as predicted.',
    second: 'i could do this in my sleep.',
    third: 'halfway to my win.',
    fourth: 'i’ll clear a spot for the trophy.',
    caught: 'i meant to let you catch that.',
    missed: 'called it.',
    last: 'here comes my favorite part.',
    check: ['i know how this ends.', 'watch and learn.', 'here we go again.'],
    ready: ['want to concede now?', 'prove me wrong.', 'i’ve seen this one before.'],
    short: 'this is going to be quick.',
    hint: 'you’ll need more than one.',
    idle: ['i’ll start my victory speech.', 'my trophy goes right here.'],
    won: ['i’m going to need that speech back.', 'nobody saw that. agreed?'],
    lost: ['as i was saying.', 'i’d like to thank myself.'],
  },
  sleepy: {
    hello: ['is it morning already?', 'give me five more minutes.'],
    first: 'mm. did we start?',
    second: 'I’M AWAKE! sorry.',
    third: 'was that the doorbell?',
    fourth: 'i just had a dream you won.',
    caught: 'was i talking in my sleep?',
    missed: 'even i saw that one.',
    last: 'one more and i can go home.',
    check: ['i’m seeing double.', 'where was i?', 'let me rub my eyes.'],
    ready: ['wake me when you hit enter.', 'is that five already?', 'go on, i’m listening.'],
    short: 'wake me when you’ve got five.',
    hint: 'where’d i put my glasses?',
    idle: ['i wasn’t snoring.', 'did we both fall asleep?'],
    won: ['WHAT?! oh. nice one.', 'you won? how long was i out?'],
    lost: ['mm. same time tomorrow?', 'i won? good. lights out.'],
  },
}

export type Cue = keyof typeof voices.passive | 'prank' | 'miss' | 'aside'

const rattled: Partial<Record<Cue, string>> = {
  first: 'hold on. that’s a lot of green.',
  second: 'stop looking at the green ones.',
  third: 'i’d like to change my prediction.',
  fourth: 'why is it so hot in here?',
  last: 'please miss.',
  ready: 'let’s put that back down.',
  check: 'wait. WAIT.',
  idle: 'take all the time you want. please.',
  hint: 'you still need a hint? good.',
  caught: 'that was my last good trick!',
  missed: 'oh, thank goodness.',
}

/** Only react to visible greens. Even a fake green can make him lose his nerve. */
export function inCharacter(view: View, cue: Cue, line: Line): Reaction {
  const personality = personalityOn(view.day)
  // Classic Norm responds to the actual guess, prank or bluff in the original line.
  if (personality === 'classic') return line
  const n = view.rows.length
  const voice = voices[personality]
  const choices = cue === 'aside' || cue === 'prank' || cue === 'miss' ? line.says : voice[cue]
  const cycle = view.daily ? Math.floor((wordNumber(view.day) - 1) / PERSONALITIES.length) : hash(view.id)
  const index = Math.abs(cycle + n)
  let says = typeof choices === 'string' ? choices : choices[index % choices.length]
  // Mix in the original taunts between signature lines.
  if (n > 1 && index % 2 === 0 && (cue === 'ready' || cue === 'check' || cue === 'idle')) says = line.says
  let look = line.look
  if (personality === 'unhinged') {
    says = says.toUpperCase()
    if (look === 'smug') look = 'mad'
  } else if (personality === 'confident') {
    const panic = view.status === 'playing' && view.rows.some(row => row.marks.filter(mark => mark === 'hit').length >= 3)
    if (panic) return { ...line, says: rattled[cue] ?? says, look: 'mad', panic }
  } else if (personality === 'nice') {
    if (n < 2 && view.status === 'playing' && cue !== 'aside') {
      look = 'happy'
      if (cue === 'prank') says = 'here, i fixed it for you.'
      if (cue === 'miss') says = 'we can work with that.'
    } else if (cue === 'second') {
      look = 'smug'
    } else if (n >= 2 && cue === 'idle') says = index % 2 ? 'still waiting for me to help?' : 'oh, you’re on your own now.'
  } else if (personality === 'sleepy') {
    if (cue === 'second' || (cue === 'won' && index % 2 === 0)) return { ...line, says, look: 'mad', outburst: true }
    if (cue === 'prank' && n === 3) return { ...line, says: 'WHO MOVED MY DESK?!', look: 'mad', outburst: true }
  }
  // Once the first bluff arrives, let his temper show between taunts.
  if (!look && n < 2 && view.status === 'playing' && (personality === 'passive' || personality === 'confident')) look = 'smug'
  return { ...line, says, look }
}

/** Keep rule changes, revealed colors and bluff rewards visible under every taunt. */
export function boardReply(view: View, call?: number, base = normSays(view, call)): Reaction {
  if (view.status !== 'playing') return inCharacter(view, view.status, base)
  const n = view.rows.length
  const last = view.rows.at(-1)
  if (!last) {
    const hello = inCharacter(view, 'hello', base)
    if (!view.daily) return hello
    const [feeling, fight] = wordIdeas(view.day, [])
    return { ...hello, openers: [feeling.words[0], fight.words[0]] }
  }
  const exposed = view.rows.at(-2)
  const verdict = exposed && judgeCall(exposed, call)
  const parts: string[] = []
  if (verdict === 'caught') parts.push(n < 5 ? 'Caught! Typing trick blocked.' : 'Caught!')
  if (verdict === 'missed') parts.push('Wrong tile.')
  if (exposed?.lies.length) {
    for (const { at, showed } of exposed.lies) {
      parts.push(`${exposed.word[at].toUpperCase()} went from ${COLORS[showed]} to ${COLORS[exposed.marks[at]]}.`)
    }
  }
  if (last.hiddenLies) {
    parts.push(last.hiddenLies === 1 ? 'One fake color in this row.' : 'Two fake colors in this row.')
    if (!exposed?.lies.length && n < 5) parts.push(n < 4 ? 'Tap a fake tile to block a typing trick.' : 'Tap the tile you suspect.')
    if (n === 5) parts.push('Last guess.')
  } else if (base.means) parts.push(base.means)
  const replies = ['first', 'second', 'third', 'fourth', 'last'] as const
  const cue = verdict === 'caught' || verdict === 'missed' ? verdict : replies[n - 1]
  return inCharacter(view, cue, { ...base, means: parts.join(' ') })
}
