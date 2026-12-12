/** Rage 3 becomes "1 2 3", so in CSS [data-rage~='2'] means "rage 2 or more". */
export const levelsUpTo = (rage: number) => [1, 2, 3, 4, 5, 6].slice(0, rage).join(' ')

/** Norm hits the table. Harder every time. */
export function slam(screen: HTMLElement | null, force: number) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const jolts = [0, -1, 1, -0.8, 0.6, -0.3, 0]
  const frames = jolts.map((jolt) => ({
    transform: `translate(${jolt * force * 2}px, ${jolt * force}px) rotate(${jolt * force * 0.25}deg)`,
  }))
  screen?.animate(frames, { duration: 450 })
  if (force) navigator.vibrate?.(force * 50)
}
