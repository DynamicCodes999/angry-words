import { addDays } from './days.ts'

/** A day of the week with its own rules. Everyone gets the same one, so they can compare. */
export type Event = {
  /** 0 is Sunday, like Date.getUTCDay. */
  weekday: number
  name: string
  /** One sentence for the welcome screen and the rules. */
  rule: string
  /** What Norm says before the first guess. */
  hello: string
  /** Replaces how many tiles lie in each row. */
  lies?: number[]
  winBonus?: number
  /** Every point counts twice. */
  double?: boolean
  /** One per-player secret letter stays gray on every non-winning guess. */
  wild?: boolean
}

export const EVENTS: Event[] = [
  {
    weekday: 3,
    name: 'Wild Wednesday',
    rule: 'One secret letter stays gray all game, even if it is in the word. Each player gets their own.',
    hello: "one letter is playing dead today. stays gray no matter what.",
    wild: true,
  },
  {
    weekday: 5,
    name: 'Petty Friday',
    rule: 'Two tiles lie after the first guess. Win for 200 extra points.',
    hello: "i get to lie twice today. my favorite day.",
    lies: [0, 2, 2, 2, 2, 0],
    winBonus: 200,
  },
  {
    weekday: 6,
    name: 'Double Points Saturday',
    rule: 'Every point counts twice.',
    hello: "double points today. not that you'll get any",
    double: true,
  },
  {
    weekday: 0,
    name: 'No Lies Sunday',
    rule: 'Every color is real. Norm still pulls his other tricks.',
    hello: "fine. i'll tell the truth about the colors.",
    lies: [0, 0, 0, 0, 0, 0],
  },
]

export const eventOn = (day: string) => EVENTS.find((event) => event.weekday === new Date(day).getUTCDay())

/** Both the hint deduction and angry word bonus are doubled on Saturday. */
export const WORD_VALUE = 50
export const wordBonus = (day: string) => WORD_VALUE * (eventOn(day)?.double ? 2 : 1)

/** The next day with an event, and how many days away it is. */
export function nextEvent(day: string) {
  for (let ahead = 1; ahead <= 7; ahead++) {
    const event = eventOn(addDays(day, ahead))
    if (event) return { event, ahead }
  }
}
