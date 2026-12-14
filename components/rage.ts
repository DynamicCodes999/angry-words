/** Rage 3 becomes "1 2 3", so in CSS [data-rage~='2'] means "rage 2 or more". */
export const levelsUpTo = (rage: number) => [1, 2, 3, 4, 5, 6].slice(0, rage).join(' ')

const moving = new WeakMap<Element, Animation>()
const reducedMotion = () => typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches

// Replace only our own motion. Norm's expressions and the tile reveals run independently.
function play(target: Element, frames: Keyframe[], duration: number, delay = 0) {
  if (!target.animate) return
  moving.get(target)?.cancel()
  moving.set(target, target.animate(frames, { duration, delay }))
}

/** Norm hits the table. Harder every time. */
export function slam(screen: HTMLElement | null, force: number) {
  if (!screen || reducedMotion()) return
  const jolts = [0, -1, 1, -0.8, 0.6, -0.3, 0]
  const frames = jolts.map((jolt) => ({
    transform: `translate(${jolt * force * 2}px, ${jolt * force}px) rotate(${jolt * force * 0.25}deg)`,
  }))
  play(screen, frames, 450)
  if (force) {
    try { navigator.vibrate?.(force * 50) } catch { /* Ignore blocked vibration on mobile browsers. */ }
  }
}

/** A ripple from the top center. Leave the clickable bluff row in place. */
export function scatterBoard(screen: HTMLElement | null, strength: number) {
  if (!screen?.matches('.game[data-rage]:not(.party)') || reducedMotion()) return
  const power = Math.min(6, Math.max(1, strength))
  screen.querySelectorAll('.table .board > .row').forEach((row, y) => {
    if (row.hasAttribute('data-lying')) return
    const edge = !y || !row.nextElementSibling || row.previousElementSibling?.hasAttribute('data-lying')
    row.querySelectorAll(':scope > .tile').forEach((tile, x) => {
      if (tile.hasAttribute('data-lied')) return // Let the color correction finish flipping.
      const jump = (edge ? 3 + power : 8 + 2 * power) + (x % 2) * 2
      const twist = ((x + y) % 2 ? 1 : -1) * (3 + power)
      play(tile, [
        { transform: 'none' },
        { transform: 'translateY(4%) scale(1.06, .88)', offset: .12, easing: 'ease-out' },
        { transform: `translateY(-${jump}%) rotate(${twist}deg) scale(.94, 1.03)`, offset: .4, easing: 'ease-in' },
        { transform: 'translateY(3%) scale(1.05, .91)', offset: .68, easing: 'ease-out' },
        { transform: `translateY(-4%) rotate(${-twist / 3}deg)`, offset: .82, easing: 'ease-in' },
        { transform: 'none' },
      ], 350 + 10 * power, y * 24 + Math.abs(x - 2) * 19)
    })
  })
}

/** A caught lie sends Norm through one backward somersault inside his portrait. */
export function tossNorm(screen: HTMLElement | null) {
  if (!screen?.matches('.game[data-rage]:not(.party)') || reducedMotion()) return
  const face = screen.querySelector('.norm > .face')
  if (!face) return
  // Separate properties let Norm keep his normal speaking animation on transform.
  play(face, [
    { translate: '0 0', rotate: 'x 0deg', scale: '1' },
    { translate: '0 6%', rotate: 'x -10deg', scale: '1.05 .84', offset: .12, easing: 'ease-out' },
    { translate: '0 -8%', rotate: 'x 80deg', scale: '.85', offset: .25, easing: 'ease-out' },
    { translate: '0 -13%', rotate: 'x 180deg', scale: '.72', offset: .43, easing: 'ease-in' },
    { translate: '0 -8%', rotate: 'x 275deg', scale: '.85', offset: .60, easing: 'ease-in' },
    { translate: '0 5%', rotate: 'x 360deg', scale: '1.05 .86', offset: .72, easing: 'ease-out' },
    { translate: '0 -3%', rotate: 'x 360deg', scale: '.97 1.02', offset: .86, easing: 'ease-in' },
    { translate: '0 0', rotate: 'x 360deg', scale: '1' },
  ], 640)
}
