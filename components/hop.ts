const grounded = { progress: 1, lift: 0, tuck: 0, squash: 1, swing: 0 }

/** One handoff. Progress moves the root across the deck, while lift and
 * squash act on the body so the contact shadow stays on the ground. */
export function hop(seconds: number, height: number) {
  if (height <= 0 || seconds >= 1) return grounded
  const windup = 0.09
  const flight = Math.sqrt(8 * height / 2600)
  const time = Math.max(0, seconds - windup)
  if (time >= flight + 0.22) return grounded
  const p = Math.min(1, time / flight)
  const progress = p * p * (3 - 2 * p)
  const lift = 4 * p * (1 - p) * height
  const tuck = lift / Math.max(45, height)
  // Crouch, unfold on takeoff, absorb the landing, then spring back to rest.
  const strength = Math.min(1, height / 48)
  const prep = seconds < windup ? Math.sin(Math.PI * Math.max(0, seconds / windup)) : 0
  const impact = Math.max(0, Math.min(1, (time - flight) / 0.22))
  const settle = Math.sin(impact * Math.PI * 2) * (1 - impact)
  const squash = 1 - strength * (0.1 * prep + 0.18 * settle) + 0.045 * tuck
  const swing = tuck * (1 - 2 * p) - strength * (prep * 0.27 + settle * 0.35)
  return { progress, lift, tuck, squash, swing }
}
