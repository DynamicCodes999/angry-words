import { memo } from 'react'
import { HECKLES } from '@/lib/copy'
import { effectiveLoadout, RANKED_TRAPS, trapById, type TrapId } from '@/lib/shop'
import { DUCK, type PartyView } from '@/lib/types'

/** Match the things that fly across the table. */
const drawings = [
  <g key="tomato">
    <path fill="#ed3822" d="M31 19C1 4-6 52 23 57c12 5 39-4 35-25-1-13-13-20-27-13Z" />
    <path fill="#54a13d" d="M30 16 15 10l5 10-8 5 15-1 7 8 2-9 13-1-12-6 3-11-7 1Z" />
    <path stroke="white" strokeWidth="4" d="M13 39q-1-4 2-7" />
  </g>,
  <g key="pie">
    <path fill="#d78739" d="m4 35 55 2-10 16q-16 6-34 0Z" />
    <path fill="#ffe694" d="M7 35Q3 17 17 20q-2-8 10-9 8-6 15 2 11-1 11 10 10 4 4 14Q30 45 7 35Z" />
    <path fill="#fffcf2" d="M8 36q-9-10 5-14 1-9 13-8 5-10 14-5-4 5 2 8 10-2 11 7 7 1 5 13l-12 1q-4 11-9 0l-14-1q-2 16-9 0Z" />
    <path d="M22 30q0-6 7-6m4-6q8-1 10 5" stroke="#cbae92" />
  </g>,
  <g key="duck">
    <path fill="#ffd341" d="M24 34C11 27 17 5 33 7c15 2 16 18 10 23l13-6q4 20-11 29C18 66 0 44 24 34Z" />
    <path fill="#ff881c" d="M21 23q-15 5-16-1 2 14 19 8Z" />
    <circle fill="#261e1a" cx="28" cy="18" r="2.5" />
    <path d="M25 42q11 7 18-5" />
  </g>,
]

const trapIcons: Record<TrapId, React.ReactNode> = {
  duck: drawings[2],
  ink: (
    <g>
      <path fill="#26211f" d="M32 10c7 8 18 15 20 26 2 11-7 20-20 20S10 47 12 36c2-11 13-18 20-26Z" />
      <circle cx="52" cy="18" r="4.5" fill="#26211f" />
      <circle cx="13" cy="20" r="3.5" fill="#26211f" />
      <path stroke="#fffdf6" strokeWidth="3.5" d="M24 34q-2 6 3 10" />
    </g>
  ),
  cipher: (
    <g>
      <rect x="10" y="10" width="44" height="44" rx="10" fill="#a268f0" />
      <path stroke="#fffdf6" strokeWidth="4" d="M22 24l10-6 10 6-10 6-10-6Zm0 16h20M32 30v14" />
    </g>
  ),
  steal: (
    <g>
      <circle cx="32" cy="35" r="20" fill="#ff6b35" />
      <circle cx="32" cy="35" r="14" fill="#fffaf0" />
      <path d="M24 10h16M32 10v5M32 27v8l7 4" />
      <path stroke="#d42a1e" strokeWidth="4" d="M46 16l8-6" />
    </g>
  ),
  quake: (
    <g>
      <path fill="#ff8f24" d="M12 44 20 14h24l8 30H12Z" />
      <path stroke="#26211f" strokeWidth="4" d="M8 52h48M16 58l8-6 8 6 8-6 8 6" />
      <path fill="#ffe066" d="m32 19-6 12h7l-3 9 11-14h-7l4-7Z" />
    </g>
  ),
  blind: (
    <g>
      <path fill="#31243d" d="M10 32q22-20 44 0-22 20-44 0Z" />
      <circle cx="32" cy="32" r="9" fill="#ffd954" />
      <path stroke="#d42a1e" strokeWidth="5" d="M12 52 52 12" />
    </g>
  ),
  scramble: (
    <g>
      <rect x="8" y="14" width="20" height="20" rx="4" fill="#ffcf43" transform="rotate(-10 18 24)" />
      <rect x="36" y="14" width="20" height="20" rx="4" fill="#ff8f3a" transform="rotate(11 46 24)" />
      <rect x="22" y="34" width="20" height="20" rx="4" fill="#fffaf0" transform="rotate(-5 32 44)" />
      <path stroke="#26211f" strokeWidth="3.2" d="M28 24h8M32 24v10" />
    </g>
  ),
}

type Props = {
  view: PartyView
  me: string
  busy: boolean
  equippedTrap: TrapId
  trapLoadout?: TrapId[]
  onThrow: (line: number, trap?: TrapId) => void
  out: boolean
}

const THROW_HELP: readonly string[] = [
  'Splat Norm with a tomato to distract whoever has him.',
  'Smash a cream pie in Norm’s face to rattle the active player.',
]

type Slot =
  | { kind: 'throw'; index: number; label: string; help: string }
  | { kind: 'trap'; id: TrapId; label: string; help: string }

export const Heckles = memo(function Heckles({ view, me, busy, equippedTrap, trapLoadout, onThrow, out }: Props) {
  const rated = !!view.settings.rated
  const rawLoadout = trapLoadout && trapLoadout.length > 0 ? trapLoadout : [equippedTrap]
  const activeTraps = effectiveLoadout(rawLoadout, rated)
  const hadBannedTrap = rated && rawLoadout.some(id => !RANKED_TRAPS.has(id))
  const armed = view.duck?.phase === 'armed'
  const usedMine = Boolean(view.usedTraps?.includes(me))
  const period = rated ? 'round' : 'word'

  const slots: Slot[] = []
  if (!usedMine && activeTraps.length >= 3) {
    for (const id of activeTraps.slice(0, 3)) {
      const meta = trapById(id)
      slots.push({
        kind: 'trap',
        id,
        label: armed ? 'Trap set' : meta.name,
        help: `${meta.blurb} (Pick 1 trap per ${period}.)`,
      })
    }
  } else if (!usedMine && activeTraps.length === 2) {
    slots.push({ kind: 'throw', index: 0, label: HECKLES[0].item, help: THROW_HELP[0] })
    for (const id of activeTraps) {
      const meta = trapById(id)
      slots.push({
        kind: 'trap',
        id,
        label: armed ? 'Trap set' : meta.name,
        help: `${meta.blurb} (Pick 1 trap per ${period}.)`,
      })
    }
  } else {
    slots.push({ kind: 'throw', index: 0, label: HECKLES[0].item, help: THROW_HELP[0] })
    slots.push({ kind: 'throw', index: 1, label: HECKLES[1].item, help: THROW_HELP[1] })
    const primary = activeTraps[0]
    const meta = trapById(primary)
    slots.push({
      kind: 'trap',
      id: primary,
      label: usedMine ? 'Trap used' : armed ? 'Trap set' : meta.name,
      help: hadBannedTrap
        ? `Casual-only traps are disabled in Ranked, so ${meta.name} is active: ${meta.blurb}`
        : `${meta.blurb} (Your own trap, 1 per ${period}.)`,
    })
  }

  const prompt = armed
    ? `${trapById(view.duck?.kind ?? 'duck').name} set!`
    : view.heckle
      ? 'Let him catch his breath…'
      : !usedMine
        ? (activeTraps.length > 1 ? `Pick a trap to drop! (1 per ${period})` : `Drop your ${trapById(activeTraps[0]).name.toLowerCase()}!`)
        : out
          ? 'You’re out. Get even!'
          : 'Throw something at Norm!'

  return (
    <div className="heckles" role="group" aria-label="Throws and traps">
      <p>{prompt}</p>
      {slots.map((slot) => {
        const isTrap = slot.kind === 'trap'
        const key = isTrap ? `trap:${slot.id}` : `throw:${slot.index}`
        return (
          <div className="throw-slot" key={key}>
            <button
              type="button"
              onClick={() => onThrow(isTrap ? DUCK : slot.index, isTrap ? slot.id : undefined)}
              className={isTrap ? 'duck-trap' : undefined}
              disabled={busy || !!view.heckle || (isTrap && (usedMine || armed))}
            >
              <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
                {isTrap ? trapIcons[slot.id] : drawings[slot.index]}
              </svg>
              {slot.label}
            </button>
            <span className="throw-help" tabIndex={0} role="note" aria-label={`About ${slot.label}: ${slot.help}`}>
              ?
              <span className="throw-tip" role="tooltip">{slot.help}</span>
            </span>
          </div>
        )
      })}
    </div>
  )
})
