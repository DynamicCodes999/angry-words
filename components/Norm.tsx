import { useEffect, useId, useRef } from 'react'
import type { Look } from '@/lib/types'

const INK = '#241b18'
const HAIR = '#3b2a22'
const SKIN = '#f2c29b'
const FLUSH = '#d8382b'

/** How far the jaw drops, how high the red has climbed, and how hard he frowns, for each mood. */
const JAW = [0, 0, 5, 10, 16, 22, 28]
const RED_LINE = [210, 210, 210, 98, 76, 0, 0]
const BROW_ENDS = [65, 63, 59, 54, 49, 45, 38]
const BROW_MIDDLE = [68, 73, 77, 80, 82, 83, 84]

type Props = { rage: number; look?: Look; says?: string }

/** Somebody's dad, at the end of his rope. Rage 0 is unimpressed and 6 is a full meltdown. */
export function Norm({ rage, look = 'mad', says }: Props) {
  const id = useId()
  const face = useRef<SVGSVGElement>(null)
  const mad = look === 'mad'
  // He cools off while he is laughing at you.
  const mood = mad ? rage : Math.min(rage, 2)
  const jaw = mad ? JAW[mood] : { happy: 14, laughing: 24, smug: 8 }[look]
  const flushed = mood >= 4
  const skin = flushed ? FLUSH : SKIN
  // The cheeks puff out as the jaw drops.
  const puff = jaw / 5
  const head = `M100 22C128 22 144 42 146 68 148 84 160 96 160 116 ${160 + puff} ${142 + jaw} 134 ${156 + jaw} 100 ${156 + jaw} 66 ${156 + jaw} ${40 - puff} ${142 + jaw} 40 116 40 96 52 84 54 68 56 42 72 22 100 22Z`

  // He jumps a little whenever he says something new.
  useEffect(() => {
    if (!says || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    face.current?.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-7px) scale(1.04)' }, { transform: 'translateY(0)' }], 260)
  }, [says])

  return (
    <svg className="face" ref={face} viewBox="16 8 168 194" aria-hidden="true" data-shaking={(mad && mood >= 5) || undefined}>
      <defs>
        <clipPath id={id}>
          <path d={head} />
        </clipPath>
      </defs>
      <g fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        {mood >= 5 && <Fire />}
        {mood >= 4 && mad && <Steam />}
        <Shirt />
        <Both>
          <path fill={skin} d="M54 78C38 68 25 79 28 96 30 111 44 116 54 107" />
          <path strokeWidth="3.5" d="M45 88c-7-2-10 4-7 12" />
        </Both>

        <path fill={INK} transform="translate(2.5 3.5)" d={head} />
        <path fill={SKIN} stroke="none" d={head} />
        <g clipPath={`url(#${id})`} stroke="none">
          <path className="flush" fill={mood === 6 ? '#b81d14' : FLUSH} transform={`translate(0 ${RED_LINE[mood]})`} d="M30 0q12-9 24 0t24 0 24 0 24 0 24 0 24 0V210H30Z" />
          <Both>
            <ellipse cx="57" cy="122" rx="15" ry="12" fill={FLUSH} opacity={Math.min(mood, 3) * 0.13} />
          </Both>
          <path fill="#4a1208" opacity=".15" d="M168 40C158 112 128 148 70 168L120 230 220 200 220 40Z" />
        </g>
        <path d={head} />
        {mood >= 3 && <path stroke="#fff" strokeWidth="6" opacity=".55" d="M73 46Q80 36 92 33" />}

        <Both>
          <path fill={HAIR} strokeWidth="3.5" d="M55 58C45 62 43 74 47 86 52 87 56 81 57 74Z" />
        </Both>
        {mood < 3 && <path stroke={HAIR} strokeWidth="3" d="M59 60C66 36 104 24 138 46M61 52C74 32 108 24 132 37M66 43C80 30 104 25 124 30" />}
        {(mood === 3 || mood === 4) && <path stroke={HAIR} strokeWidth="4" d="M84 25Q80 8 66 12M99 22Q97 2 110 2M114 25Q120 10 132 15" />}

        <Eyes mood={mood} look={look} skin={skin} />
        <Mouth id={`${id}mouth`} mood={mood} look={look} jaw={jaw} />
        <Mustache up={look === 'happy' || look === 'laughing'} lifted={mad && mood >= 4} />
        <path fill={flushed ? '#ea6250' : '#e79a78'} d="M91 92C80 101 76 118 88 123 95 126 105 126 112 123 124 118 120 101 109 92" />
        <ellipse cx="93" cy="107" rx="4.5" ry="3" fill="#fff" stroke="none" opacity=".75" />

        {mad && mood >= 3 && <Vein color={mood >= 5 ? '#5c0a06' : '#d42a1e'} />}
        {mad && mood >= 5 && <Spit jaw={jaw} />}
        {look === 'laughing' && <Tears />}
      </g>
    </svg>
  )
}

/** Draws something on the left, and its mirror image on the right. */
const Both = ({ children }: { children: React.ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 200 0)">{children}</g>
  </>
)

function Eyes({ mood, look, skin }: { mood: number; look: Look; skin: string }) {
  if (look === 'happy') {
    return (
      <>
        <path strokeWidth="6" d="M67 88Q82 70 96 88M104 88Q118 70 133 88" />
        <Brow left={52} right={52} middle={54} />
      </>
    )
  }
  if (look === 'laughing') {
    return (
      <>
        <path strokeWidth="6" d="M66 76L93 87 68 97M134 76L107 87 132 97" />
        <Brow left={50} right={50} middle={70} />
      </>
    )
  }

  const smug = look === 'smug'
  const left = mood < 4 ? 17 : 15 + mood
  const right = mood < 4 ? 17 : 12 + mood
  const pupil = mood >= 5 && !smug ? 3 : 5
  return (
    <>
      <path strokeWidth="3.5" opacity=".45" d="M66 106Q80 115 93 108M134 106Q120 115 107 108" />
      <g className="blink">
        <g fill="#fffdf6" strokeWidth="4.5">
          <circle cx="82" cy="85" r={left} />
          <circle cx="118" cy="85" r={right} />
        </g>
        {mood >= 4 && !smug && (
          <Both>
            <path stroke="#dc2f22" strokeWidth="2.5" d="M67 84q4 1 6 3M68 93l6-1M74 99l4-5" />
          </Both>
        )}
        <g fill={INK} stroke="none">
          <circle cx={smug ? 88 : 86} cy="88" r={pupil} />
          <circle cx={smug ? 122 : 114} cy="88" r={pupil} />
        </g>
      </g>
      {(mood < 2 || smug) && (
        <path fill={skin} strokeWidth="4.5" d="M65 84A17 17 0 0 1 99 84ZM101 84A17 17 0 0 1 135 84Z" />
      )}
      {smug ? <Brow left={66} right={46} middle={70} /> : <Brow left={BROW_ENDS[mood]} right={BROW_ENDS[mood]} middle={BROW_MIDDLE[mood]} />}
    </>
  )
}

const Brow = ({ left, right, middle }: { left: number; right: number; middle: number }) => (
  <path
    fill={HAIR}
    strokeWidth="4"
    d={`M60 ${left}C74 ${left - 4} 88 ${middle - 11} 100 ${middle - 5} 112 ${middle - 11} 126 ${right - 4} 140 ${right} 147 ${right + 4} 145 ${right + 12} 138 ${right + 13} 124 ${right + 13} 112 ${middle + 5} 100 ${middle + 9} 88 ${middle + 5} 76 ${left + 13} 62 ${left + 13} 55 ${left + 12} 53 ${left + 4} 60 ${left}Z`}
  />
)

const Mustache = ({ up, lifted }: { up: boolean; lifted: boolean }) => (
  <path
    transform={lifted ? 'translate(0 -5)' : undefined}
    fill={HAIR}
    strokeWidth="4"
    d={
      up
        ? 'M100 121C88 114 66 122 48 108 48 128 62 140 80 139 89 138 95 136 100 131 105 136 111 138 120 139 138 140 152 128 152 108 134 122 112 114 100 121Z'
        : 'M100 119C88 112 60 114 49 138 60 144 66 136 73 141 82 146 93 142 100 133 107 142 118 146 127 141 134 136 140 144 151 138 140 114 112 112 100 119Z'
    }
  />
)

function Mouth({ id, mood, look, jaw }: { id: string; mood: number; look: Look; jaw: number }) {
  if (look === 'smug') return <path strokeWidth="6" d="M82 151Q112 156 130 144" />
  if (look === 'mad' && mood < 2) return <path strokeWidth="6" d={mood === 0 ? 'M82 149Q100 145 117 151' : 'M80 152Q100 141 120 152'} />
  if (look === 'mad' && mood < 4) {
    const bottom = 146 + jaw
    return (
      <>
        <path fill="#fffdf6" d={`M72 136H128L${124 + jaw / 3} ${bottom}Q100 ${bottom - 5} ${76 - jaw / 3} ${bottom}Z`} />
        <path strokeWidth="3.5" d={`M86 140V${bottom - 2}M100 138V${bottom - 3}M114 140V${bottom - 2}`} />
      </>
    )
  }
  const bottom = 149 + jaw
  if (look === 'mad') {
    const yell = `M100 130C124 130 137 ${bottom - 28} 135 ${bottom - 8} 134 ${bottom + 1} 124 ${bottom + 1} 116 ${bottom - 4} 108 ${bottom - 9} 92 ${bottom - 9} 84 ${bottom - 4} 76 ${bottom + 1} 66 ${bottom + 1} 65 ${bottom - 8} 63 ${bottom - 28} 76 130 100 130Z`
    return (
      <>
        <clipPath id={id}>
          <path d={yell} />
        </clipPath>
        <g clipPath={`url(#${id})`} strokeWidth="3.5">
          <path fill="#5a100c" d="M50 120H150V220H50Z" />
          <path fill="#e8584c" d={`M70 ${bottom}Q76 ${bottom - 24} 100 ${bottom - 24} 124 ${bottom - 24} 130 ${bottom}Z`} />
          <path fill="#fffdf6" d="M60 120H140V146Q100 137 60 146Z" />
          <path fill="#fffdf6" d={`M60 ${bottom - 11}Q100 ${bottom - 25} 140 ${bottom - 11}V${bottom + 10}H60Z`} />
        </g>
        <path d={yell} />
      </>
    )
  }
  return (
    <>
      <path fill="#5a100c" d={`M67 134Q100 128 133 134C138 ${bottom - 12} 122 ${bottom} 100 ${bottom} 78 ${bottom} 62 ${bottom - 12} 67 134Z`} />
      <path fill="#e8584c" stroke="none" d={`M76 ${bottom - 6}Q84 ${bottom - 19} 100 ${bottom - 15} 116 ${bottom - 19} 124 ${bottom - 6} 112 ${bottom - 2.5} 100 ${bottom - 2.5} 88 ${bottom - 2.5} 76 ${bottom - 6}Z`} />
      <path fill="#fffdf6" strokeWidth="3.5" d="M68 138H132L129 149Q100 156 71 149Z" />
    </>
  )
}

const Shirt = () => (
  <>
    <path fill="#fff" d="M22 206C24 182 50 172 74 164H126C150 172 176 182 178 206Z" />
    <path fill="#3a8745" d="M91 182H109L106 193 113 208H87L94 193Z" />
    <Both>
      <path fill="#fff" d="M70 160L100 184 84 200 60 172Z" />
    </Both>
  </>
)

/** His head is on fire. It sits behind the head, so only the tips show. */
const Fire = () => (
  <g className="flames">
    <path
      fill="#ff7a1a"
      d="M46 100C34 84 30 60 40 44 44 36 40 28 34 20 48 24 56 36 56 50 56 30 60 12 70-2 74 8 80 14 84 20 86 0 94-16 102-28 106-14 116 2 122 16 126 8 134 6 138 0 144 12 148 30 148 48 152 40 162 32 168 24 172 44 170 76 156 100Z"
    />
    <path fill="#ffd23f" strokeWidth="4" d="M58 96C54 72 60 50 74 16 78 24 84 30 90 32 90 16 96 2 103-10 108 2 114 16 116 30 120 24 126 20 131 17 140 40 146 70 142 96Z" />
  </g>
)

/** Steam shooting out of his ears. The puffs are drawn twice so they share one outline. */
const PUFFS = [[30, 79, 5], [23, 68, 7.5], [15, 55, 10], [27, 51, 7.5]]
const Steam = () => (
  <g className="steam">
    <Both>
      {PUFFS.map(([x, y, r]) => <circle key={y} cx={x} cy={y} r={r} strokeWidth="9" />)}
      {PUFFS.map(([x, y, r]) => <circle key={y} cx={x} cy={y} r={r} fill="#f4f1ef" stroke="none" />)}
    </Both>
  </g>
)

/** The cartoon sign for a popping vein. */
const Vein = ({ color }: { color: string }) => (
  <path stroke={color} strokeWidth="4.5" d="M114 38Q121 38 121 31M127 31Q127 38 134 38M134 44Q127 44 127 51M121 51Q121 44 114 44" />
)

/** Spit flying out of the corners of his mouth. */
const DROP = 'M0 0C-4-4-9-5-14-5A5 5 0 0 0-14 5C-9 5-4 4 0 0Z'
const Spit = ({ jaw }: { jaw: number }) => (
  <g fill="#bfe6fb" strokeWidth="3" transform={`translate(0 ${jaw - 22})`}>
    <Both>
      <path transform="translate(46 143) rotate(-14) scale(1.15)" d={DROP} />
      <path transform="translate(44 159) rotate(18) scale(.9)" d={DROP} />
      <circle cx="21" cy="136" r="3" />
      <circle cx="24" cy="168" r="2.5" />
    </Both>
  </g>
)

const Tears = () => (
  <g fill="#8ccdf2" strokeWidth="3">
    <path d="M56 92q-16 2-16 12 11 4 16-12ZM144 92q16 2 16 12-11 4-16-12Z" />
  </g>
)
