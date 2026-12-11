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
}

export const EVENTS: Event[] = [
  {
    weekday: 5,
    name: 'Petty Friday',
    rule: 'Two colors lie in every row instead of one. Win anyway for 200 extra points.',
    hello: "it's petty friday. two lies a row, good luck lol",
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
    hello: "it's sunday so no lies today. i promise",
    lies: [0, 0, 0, 0, 0, 0],
  },
]

export const eventOn = (day: string) => EVENTS.find((event) => event.weekday === new Date(day).getUTCDay())

/** The next day with an event, and how many days away it is. */
export function nextEvent(day: string) {
  for (let ahead = 1; ahead <= 7; ahead++) {
    const event = eventOn(addDays(day, ahead))
    if (event) return { event, ahead }
  }
}
