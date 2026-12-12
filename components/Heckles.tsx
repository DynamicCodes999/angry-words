import { HECKLES } from '@/lib/copy'
import type { PartyView } from '@/lib/types'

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

type Props = { view: PartyView; busy: boolean; onThrow: (line: number) => void; out: boolean }

export function Heckles({ view, busy, onThrow, out }: Props) {
  return (
    <div className="heckles" role="group" aria-label="Heckle Norm">
      <p>{view.heckle ? 'Let him catch his breath…' : out ? 'You’re out. Get even!' : 'Throw something at Norm!'}</p>
      {HECKLES.map(({ item }, i) => (
        <button type="button" key={item} onClick={() => onThrow(i)} disabled={busy || !!view.heckle}>
          <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round">
            {drawings[i]}
          </svg>
          {item}
        </button>
      ))}
    </div>
  )
}
