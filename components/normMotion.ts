import type { Look } from '../lib/types.ts'

// Offsets from the sculpt's expression. Positive dip lowers the chin.
// Lead lifts one fist and drops the other. The shoes stay planted.
const rest = {
  dip: 0, nod: 0, roll: 0, brow: 0, fists: 0, lead: 0, tie: 0,
  turn: 0, lean: 0, bow: 0, twist: 0, punch: 0, whiskers: 0, blink: 0,
}

const routines = ['shadowbox', 'doubleTake', 'sneeze'] as const
export type Routine = { name: typeof routines[number]; side: number }
export const routineDuration = 1.8

/** Draw without replacement, including across the boundary between two bags. */
export function coverRoutines(random = Math.random) {
  const bag: Routine['name'][] = []
  let previous: Routine['name'] | undefined
  return (): Routine => {
    if (!bag.length) bag.push(...routines)
    const choices = bag.filter(name => name !== previous)
    const name = choices[Math.floor(random() * choices.length)]
    bag.splice(bag.indexOf(name), 1)
    previous = name
    return { name, side: random() < 0.5 ? -1 : 1 }
  }
}

// Ease into a gesture and back out with zero velocity at each end.
function pulse(t: number, start: number, peak: number, end: number, holdUntil = peak) {
  if (t <= start || t >= end) return 0
  if (t >= peak && t <= holdUntil) return 1
  const u = t < peak ? (t - start) / (peak - start) : (end - t) / (end - holdUntil)
  return u * u * (3 - 2 * u)
}

// The hook, second look and sneeze land at different times. Hold the first
// burst long enough to read even at 15 fps, then let out a smaller one.
const blastAt = { shadowbox: 0.96, doubleTake: 0.49, sneeze: 0.74 }
const quiet = { pressure: 0, delayed: 0, tremor: 0 }
function burst(t: number) {
  return pulse(t, 0, 0.11, 0.51, 0.19) + 0.68 * pulse(t, 0.4, 0.51, 0.82)
}

export function normSteam(elapsed: number | null, routine?: Routine) {
  if (elapsed === null) return quiet
  const beat = elapsed % 1.9 - (routine ? blastAt[routine.name] : 0.22)
  if (beat <= 0 || beat >= 0.89) return quiet
  const pressure = burst(beat)
  return { pressure, delayed: burst(beat - 0.07), tremor: pressure * Math.sin(beat * 32) }
}

// The cover has room for a wind-up, a punchline and a recovery. Keep the
// action in model space so the two renderers see exactly the same pose.
function perform({ name, side }: Routine, hot: boolean, t: number) {
  switch (name) {
    case 'shadowbox': {
      // Two quick punches. Stop to aim the big one. Regret the effort.
      const guard = pulse(t, 0, 0.18, 1.26)
      const wind = pulse(t, 0.5, 0.85, 1.05)
      const hook = pulse(t, 0.86, 1.04, 1.33)
      const jab = side * (0.82 * pulse(t, 0.05, 0.23, 0.43) - 0.92 * pulse(t, 0.32, 0.48, 0.72) + hook)
      const gasp = pulse(t, 1.15, 1.39, 1.8)
      return {
        ...rest, punch: jab, twist: 0.34 * side * wind - 0.53 * jab, turn: 0.36 * jab - 0.23 * side * wind,
        lean: 0.15 * jab - 0.13 * side * wind, bow: 0.12 * hook + 0.17 * gasp,
        fists: (hot ? 0.36 : 1.25) * guard - 0.83 * gasp, lead: 0.58 * side * wind,
        nod: -0.16 * hook + 0.22 * gasp, brow: 9 * wind, blink: gasp,
        tie: -0.55 * jab + 0.25 * side * pulse(t, 1.11, 1.31, 1.61),
      }
    }
    case 'doubleTake': {
      // A glance, a much bigger second look and a long, skeptical eyebrow.
      const glance = side * (pulse(t, 0, 0.19, 0.44) - 1.22 * pulse(t, 0.32, 0.57, 0.97))
      const lean = side * (pulse(t, 0.04, 0.22, 0.5) - pulse(t, 0.4, 0.65, 1.02))
      const stare = pulse(t, 0.77, 1.04, 1.8)
      return {
        ...rest, turn: 0.76 * glance, twist: 0.27 * lean, lean: -0.19 * lean, roll: 0.31 * side * stare,
        nod: -0.19 * Math.abs(glance) + 0.16 * stare, bow: 0.18 * stare,
        fists: (hot ? -0.67 : 0.4) * stare, lead: -0.8 * lean, tie: 0.48 * lean,
        brow: 14 * pulse(t, 0.92, 1.13, 1.67),
      }
    }
    case 'sneeze': {
      // A false start. His mustache flies up over his eyes, then slaps back.
      const breath = 0.58 * pulse(t, 0, 0.19, 0.43) + pulse(t, 0.28, 0.62, 0.82)
      const achoo = pulse(t, 0.62, 0.82, 1.16)
      const recoil = pulse(t, 0.92, 1.16, 1.54)
      const whiskers = pulse(t, 0.74, 1, 1.28) + 0.22 * pulse(t, 1.28, 1.39, 1.59)
      return {
        ...rest, whiskers, blink: breath + achoo, brow: 10 * breath,
        bow: -0.15 * breath + 0.38 * achoo - 0.12 * recoil,
        nod: -0.37 * breath + 0.46 * achoo - 0.24 * recoil, roll: side * (0.15 * breath - 0.22 * achoo),
        dip: 8 * achoo, fists: 0.63 * breath - 1.08 * achoo + 0.4 * recoil,
        tie: side * (0.8 * pulse(t, 0.7, 0.94, 1.22) - 0.36 * pulse(t, 1.21, 1.37, 1.73)),
      }
    }
  }
}

/** Room reactions leave the root, seat targeting and airborne turns alone. */
export function normGesture(look: Look, hot: boolean, t: number | null, routine?: Routine) {
  if (t === null || t <= 0) return rest
  if (routine) return t < routineDuration ? perform(routine, hot, t) : rest
  if (t >= 0.8) return rest
  switch (look) {
    case 'mad': {
      const flinch = pulse(t, 0, 0.11, 0.29)
      const glare = pulse(t, 0.13, 0.32, 0.7)
      const clench = pulse(t, 0.06, 0.24, 0.62)
      return {
        ...rest, dip: 3 * glare - 5 * flinch, nod: 0.07 * glare - 0.13 * flinch, roll: 0.08 * flinch - 0.035 * glare,
        bow: 0.07 * glare - 0.06 * flinch, brow: 4 * flinch - 2 * glare,
        fists: (hot ? 0.31 : 0.23) * clench, lead: 0.16 * clench,
        tie: -0.08 * pulse(t, 0.1, 0.28, 0.56) + 0.03 * pulse(t, 0.35, 0.53, 0.8),
      }
    }
    case 'smug': {
      const tilt = pulse(t, 0.07, 0.33, 0.8)
      return { ...rest, dip: -2 * tilt, nod: -0.07 * tilt, roll: -0.06 * tilt, lean: -0.07 * tilt, brow: 8 * pulse(t, 0, 0.17, 0.72), lead: -0.24 * tilt }
    }
    case 'laughing': {
      const laugh = pulse(t, 0, 0.12, 0.31) + 0.65 * pulse(t, 0.29, 0.43, 0.73)
      return { ...rest, dip: -4 * laugh, nod: -0.16 * laugh, bow: -0.1 * laugh, fists: 0.3 * laugh, tie: -0.14 * laugh }
    }
    case 'happy': {
      const cheer = pulse(t, 0, 0.24, 0.74)
      return { ...rest, dip: -3 * cheer, nod: -0.09 * cheer, roll: 0.06 * cheer, lean: 0.08 * cheer, lead: -0.29 * cheer }
    }
  }
}
