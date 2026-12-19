import { useEffect, useId, useRef } from 'react'
import type { Personality } from '@/lib/personality'
import type { Look } from '@/lib/types'

import { BROW_MIDDLE, expression, FLUSH, HAIR, hairPath, INK, mustachePath, SKIN } from './normArt'

const STRAND = '#6e5546'
const RED_LINE = [210, 210, 210, 98, 76, 0, 0]

type Props = { rage: number; look?: Look; says?: string }
type Reaction = { personality?: Personality; panic?: boolean; outburst?: boolean }

/** Keep the motions on transform so a caught bluff can still spin him independently. */
function gesture({ personality, panic, outburst }: Reaction) {
  if (panic) return { duration: 420, moves: ['translateY(-6px)', 'rotate(3deg)', 'rotate(-3deg)', 'rotate(1deg)'] }
  if (outburst || personality === 'unhinged') {
    return { duration: 400, moves: ['translateY(-8px) rotate(-6deg) scale(1.08)', 'translateY(1px) rotate(4deg)', 'translateY(-4px) rotate(-2deg)'] }
  }
  switch (personality) {
    case 'sleepy': return { duration: 1350, moves: ['rotate(-2deg)', 'translateY(5px) rotate(-8deg)', 'translateY(4px) rotate(-6deg)'] }
    case 'silent': return { duration: 580, moves: ['rotate(3deg)'] }
    case 'passive': return { duration: 540, moves: ['translateX(-2px) rotate(-5deg)'] }
    case 'confident': return { duration: 470, moves: ['translateY(-4px) rotate(4deg)', 'translateY(-3px) rotate(4deg)'] }
    case 'nice': return { duration: 420, moves: ['translateY(3px)', 'translateY(-3px)', 'translateY(2px)'] }
    default: return { duration: 300, moves: ['translateY(-5px) rotate(-2deg)'], offset: [0, .38, 1] }
  }
}

/** Somebody's dad, at the end of his rope. Rage 0 is unimpressed and 6 is a full meltdown. */
export function Norm({ rage, look = 'mad', says, personality, panic, outburst }: Props & Reaction) {
  const id = useId()
  const face = useRef<SVGSVGElement>(null)
  const yawn = useRef<SVGGElement>(null)
  const sleepy = personality === 'sleepy' && !outburst && look !== 'happy' && look !== 'laughing'
  const silent = personality === 'silent'
  const smirk = (personality === 'passive' || personality === 'confident') && rage < 4 && look === 'mad'
  const pose = panic || outburst || silent || sleepy ? 'mad' : smirk ? 'smug' : look
  // A shout changes the portrait only. The board and the prank schedule keep their own pace.
  const heat = outburst ? Math.max(4, rage) : personality === 'unhinged' && rage < 5 ? Math.max(2, rage + 1) : rage
  const features = expression(heat, pose)
  const { mad, mood, skin, up } = features
  const grinning = personality === 'confident' && pose === 'smug'
  const jaw = sleepy ? Math.max(10, features.jaw) : features.jaw
  const brow = panic ? [61, 61, 47] : silent ? [54, 54, 56] : sleepy ? [70, 70, 65] : features.brow
  const flushed = mood >= 4
  // The cheeks puff out as the jaw drops.
  const puff = jaw / 5
  const head = `M100 22C128 22 144 42 146 68 148 84 160 96 160 116 ${160 + puff} ${142 + jaw} 134 ${156 + jaw} 100 ${156 + jaw} 66 ${156 + jaw} ${40 - puff} ${142 + jaw} 40 116 40 96 52 84 54 68 56 42 72 22 100 22Z`

  // A stare can last several turns with the same speech, so react to each new rage level too.
  const stare = silent ? rage : undefined
  useEffect(() => {
    if ((!says && stare === undefined) || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const { moves, duration, offset } = gesture({ personality, panic, outburst })
    const nod = face.current?.animate({
      transform: ['none', ...moves, 'none'], offset,
    }, { duration, easing: personality ? 'ease-in-out' : 'ease-out' })
    const mouth = yawn.current?.animate({ transform: ['scaleY(.4)', 'scaleY(1)', 'scaleY(1)', 'scaleY(.4)'] },
      { duration, easing: 'ease-in-out', fill: 'forwards' })
    return () => {
      nod?.cancel()
      mouth?.cancel()
    }
  }, [says, personality, panic, outburst, stare, sleepy])

  const furious = mad && mood >= 5
  const meltdown = mad && mood >= 6
  return (
    <svg
      className="face"
      ref={face}
      viewBox="16 8 168 194"
      aria-hidden="true"
      data-shaking={(furious && !silent && !sleepy) || undefined}
      data-meltdown={meltdown || undefined}
    >
      <defs>
        <clipPath id={`${id}head`}>
          <path d={head} />
        </clipPath>
        {/* The light comes from the top left, so whatever the head would cover if it moved that way stays lit. */}
        <mask id={`${id}shade`}>
          <path fill="#fff" d="M0 0H200V240H0Z" />
          <path transform="translate(-11 -10)" d={head} />
        </mask>
      </defs>
      <g fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        {mood >= 5 && <Fire meltdown={meltdown} />}
        {mood >= 4 && mad && <Steam furious={furious} />}
        {meltdown && <FuryBurst />}
        <Shirt furious={furious} />
        <Both>
          <path fill={skin} d="M54 78C38 68 25 79 28 96 30 111 44 116 54 107" />
          <path fill="#000" opacity=".12" stroke="none" d="M47 85C39 82 33 89 35 97 37 104 43 106 48 103 43 99 42 91 47 85Z" />
          <path strokeWidth="3" d="M45 88c-7-2-10 4-7 12" />
        </Both>

        <path fill={INK} transform="translate(2.5 3.5)" d={head} />
        <path fill={SKIN} stroke="none" d={head} />
        <g clipPath={`url(#${id}head)`} stroke="none">
          <path className="flush" fill={mood === 6 ? '#b81d14' : FLUSH} transform={`translate(0 ${RED_LINE[mood]})`} d={BOIL} />
          {/* The red is darkest where it started, low on the face. */}
          <path className="flush" fill="#8f140c" opacity=".35" transform={`translate(0 ${RED_LINE[mood] + 104})`} d={BOIL} />
          <Both>
            <ellipse cx="57" cy="122" rx="15" ry="12" fill={FLUSH} opacity={Math.min(mood, 3) * 0.13} />
          </Both>
          <path fill="#4a1208" opacity=".16" mask={`url(#${id}shade)`} d="M0 0H200V240H0Z" />
        </g>
        <path d={head} />
        {mood >= 3 && <path stroke="#fff" strokeWidth="6" opacity=".55" d="M73 46Q80 36 92 33" />}

        <Both>
          <path fill={HAIR} strokeWidth="3.5" d={hairPath} />
          <path stroke="#8d7a6e" strokeWidth="2" d="M52 61C47 67 46 75 48 83" />
        </Both>
        {mood < 3 && (
          <g stroke={HAIR}>
            <path strokeWidth="3.2" d="M58 62C64 38 102 24 140 48" />
            <path strokeWidth="2.8" d="M60 54C72 34 106 26 134 38" />
            <path strokeWidth="2.4" d="M64 46C78 32 102 27 124 30" />
            <path strokeWidth="2" d="M72 39C84 31 98 29 110 30" />
            <path strokeWidth="2" d="M95 27C97 15 110 11 112 20" />
          </g>
        )}
        {(mood === 3 || mood === 4) && <path stroke={HAIR} strokeWidth="4" d="M84 25Q80 8 66 12M99 22Q97 2 110 2M114 25Q120 10 132 15" />}

        {mad && mood >= 2 && !panic && !silent && !sleepy && (
          <path strokeWidth="2.5" opacity=".5" d={`M95 ${BROW_MIDDLE[mood] - 9}q-2-5 0-10M105 ${BROW_MIDDLE[mood] - 9}q2-5 0-10`} />
        )}
        {sleepy ? <HeavyEyes /> : <Eyes mood={mood} look={pose} skin={skin} stare={silent || panic} />}
        <Brow left={brow[0]} right={brow[1]} middle={brow[2]} />
        {sleepy ? (
          <g transform="translate(100 136)">
            <g ref={yawn}>
              <ellipse cy="11" rx="14" ry="13" fill="#490e13" />
              <path d="M-9 18Q0 9 9 18Q0 26 -9 18Z" fill="#ff6c59" stroke="none" />
            </g>
          </g>
        ) : silent ? <path strokeWidth="5" d="M81 148H119" /> :
          <Mouth id={`${id}mouth`} mood={mood} look={grinning ? 'happy' : pose} jaw={jaw} />}
        <Mustache up={up || grinning} lifted={mad && mood >= 4} />
        <path fill={flushed ? '#ea6250' : '#e79a78'} d="M91 92C80 101 76 118 88 123 95 126 105 126 112 123 124 118 120 101 109 92" />
        <path fill="#000" opacity=".13" stroke="none" d="M114 101C119 111 117 120 108 123 101 125 95 125 91 124 104 121 113 114 114 101Z" />
        <ellipse cx="93" cy="107" rx="4.5" ry="3" fill="#fff" stroke="none" opacity=".75" />

        {(panic || (mad && (mood === 2 || mood === 3))) && <Sweat />}
        {mad && mood >= 3 && <Vein color={mood >= 5 ? '#4a0604' : '#d42a1e'} double={furious} />}
        {pose === 'laughing' && <Tears />}
      </g>
    </svg>
  )
}

/**
 * Two frames for the 3D model, normal and blinking. Only paint features that
 * sit on the skin. His nose, brows, ears, hair and mustache have real depth.
 */
export function FacePaint({ rage, look = 'mad' }: Props) {
  const id = useId()
  const { mad, mood, jaw, skin } = expression(rage, look)
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="1280" height="640" viewBox="0 0 400 200" aria-hidden="true" className="face-paint">
      {[0, 1].map((frame) => (
        <g key={frame} transform={`translate(${frame * 200} 0)`} fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <g stroke="none">
            <rect width="200" height="200" fill={SKIN} />
            <path fill={mood === 6 ? '#b81d14' : FLUSH} transform={`translate(0 ${RED_LINE[mood]})`} d={BOIL} />
            <path fill="#8f140c" opacity=".3" transform={`translate(0 ${RED_LINE[mood] + 104})`} d={BOIL} />
            <Both><ellipse cx="57" cy="119" rx="15" ry="11" fill={FLUSH} opacity={0.13 + Math.min(mood, 3) * 0.09} /></Both>
          </g>
          {mood >= 3 && <path stroke="#fff" strokeWidth="5" opacity=".55" d="M73 46Q80 36 92 33" />}
          {mad && mood >= 2 && <path strokeWidth="2.5" opacity=".5" d={`M95 ${BROW_MIDDLE[mood] - 9}q-2-5 0-10M105 ${BROW_MIDDLE[mood] - 9}q2-5 0-10`} />}
          {!frame || look === 'happy' || look === 'laughing' ? <Eyes mood={mood} look={look} skin={skin} /> :
            <path strokeWidth="6" d="M66 88Q82 94 96 88M104 88Q118 94 134 88" />}
          <Mouth id={`${id}mouth${frame}`} mood={mood} look={look} jaw={jaw} />
          {mad && mood >= 3 && <Vein color={mood >= 5 ? '#5c0a06' : '#d42a1e'} />}
          {look === 'laughing' && <Tears />}
        </g>
      ))}
    </svg>
  )
}

/** The top edge of the red, bubbling unevenly as it climbs. */
const BOIL = 'M30 4C40-6 48 2 56 0S70-8 80-2 94 4 104-4 120-6 128 2 146-6 154 0 166-2 172 4V240H30Z'

/** Draws something on the left, and its mirror image on the right. */
const Both = ({ children }: { children: React.ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 200 0)">{children}</g>
  </>
)

function HeavyEyes() {
  return (
    <Both>
      <path strokeWidth="4" d="M64 88Q80 92 98 88C96 109 66 109 64 88Z" fill="#fffdf6" />
      <path strokeWidth="3" d="M75 91Q79 103 84 91Z" fill={INK} />
      <path strokeWidth="3" d="M67 103Q80 112 93 105M71 110L77 112" opacity=".52" />
    </Both>
  )
}

function Eyes({ mood, look, skin, stare }: { mood: number; look: Look; skin: string; stare?: boolean }) {
  if (stare) return (
    <Both>
      <circle cx="81" cy="85" r="19" strokeWidth="4" fill="#fffdf6" />
      <circle cx="84" cy="86" r="4" fill={INK} stroke="none" />
    </Both>
  )
  if (look === 'happy') {
    return (
      <>
        <path strokeWidth="6" d="M67 88Q82 70 96 88M104 88Q118 70 133 88" />
      </>
    )
  }
  if (look === 'laughing') {
    return (
      <>
        <path strokeWidth="6" d="M66 76L93 87 68 97M134 76L107 87 132 97" />
      </>
    )
  }

  const smug = look === 'smug'
  const pinned = mood >= 5 && !smug
  const left = mood < 4 ? 17 : pinned ? 21.5 : 19
  const right = mood < 4 ? 17 : pinned ? 16 : 16.5
  const pupil = pinned ? 3.35 : 5.3
  const pupils = smug ? [88, 122] : pinned ? [84, 117] : [86, 114]
  return (
    <>
      <path strokeWidth="3" opacity=".45" d="M66 106Q80 115 93 108M134 106Q120 115 107 108" />
      <g className={pinned ? undefined : 'blink'}>
        <g fill={pinned ? '#fff5cf' : '#fffdf6'} strokeWidth="4.5">
          <circle cx="81" cy="85" r={left} />
          <circle cx="119" cy="85" r={right} />
        </g>
        {mood >= 4 && !smug && (
          <Both>
            <path stroke="#dc2f22" strokeWidth={pinned ? '2.4' : '2'} d="M64 81q6 2 9 4M65 92l8-1M72 100l5-6" />
            {pinned && <path stroke="#dc2f22" strokeWidth="2.1" d="M74 68l3 7M87 69l-2 6M89 97l-3-5" />}
          </Both>
        )}
        <g className={pinned ? 'pupils' : undefined}>
          {pupils.map((x) => (
            <g key={x} stroke="none">
              <circle cx={x} cy={pinned ? 86 : 88} r={pupil} fill={INK} />
              <circle cx={x + 1.3} cy={pinned ? 84.9 : 86.2} r={pinned ? 0.95 : 1.7} fill="#fff" />
              {!pinned && <circle cx={x - 1.4} cy="90" r="0.9" fill="#fff" opacity=".8" />}
            </g>
          ))}
        </g>
      </g>
      {(mood < 2 || smug) && (
        <path fill={skin} strokeWidth="4.5" d="M65 84A17 17 0 0 1 99 84ZM101 84A17 17 0 0 1 135 84Z" />
      )}
    </>
  )
}

function Brow({ left, right, middle }: { left: number; right: number; middle: number }) {
  // A few lighter hairs along each brow, following its slope toward the middle.
  const hairs = [70, 81, 91].map((x) => {
    const along = (end: number) => end + 6 + ((middle - 4 - end) * (x - 60)) / 40
    return `M${x - 3} ${along(left) + 2}l6-4M${203 - x} ${along(right) + 2}l-6-4`
  })
  return (
    <>
      <path
        fill={HAIR}
        strokeWidth="4"
        d={`M60 ${left}C74 ${left - 4} 88 ${middle - 11} 100 ${middle - 5} 112 ${middle - 11} 126 ${right - 4} 140 ${right} 147 ${right + 4} 145 ${right + 12} 138 ${right + 13} 124 ${right + 13} 112 ${middle + 5} 100 ${middle + 9} 88 ${middle + 5} 76 ${left + 13} 62 ${left + 13} 55 ${left + 12} 53 ${left + 4} 60 ${left}Z`}
      />
      <path stroke={STRAND} strokeWidth="1.8" d={hairs.join('')} />
    </>
  )
}

const Mustache = ({ up, lifted }: { up: boolean; lifted: boolean }) => (
  <g transform={lifted ? 'translate(0 -5)' : undefined}>
    <path
      fill={HAIR}
      strokeWidth="4"
      d={mustachePath(up)}
    />
    <Both>
      <path stroke={STRAND} strokeWidth="2" d="M92 125C84 124 76 127 70 132M91 129C86 130 82 132 79 135" />
    </Both>
  </g>
)

function Mouth({ id, mood, look, jaw }: { id: string; mood: number; look: Look; jaw: number }) {
  if (look === 'smug') return <path strokeWidth="6" d="M82 151Q112 156 130 144" />
  if (look === 'mad' && mood < 2) return <path strokeWidth="6" d={mood === 0 ? 'M82 149Q100 145 117 151' : 'M80 152Q100 141 120 152'} />
  if (look === 'mad' && mood < 4) {
    const bottom = 146 + jaw
    return (
      <>
        <path fill="#fffdf6" d={`M72 136H128L${124 + jaw / 3} ${bottom}Q100 ${bottom - 5} ${76 - jaw / 3} ${bottom}Z`} />
        <path strokeWidth="3" d={`M86 140V${bottom - 2}M100 138V${bottom - 3}M114 140V${bottom - 2}`} />
      </>
    )
  }
  const raging = look === 'mad' && mood >= 5
  // Leave room for a strip of chin beneath the mouth, even at the sides
  // where the painted face wraps under the curved jaw.
  const bottom = (raging ? 146 : 147) + jaw
  if (look === 'mad') {
    const width = raging ? 36 : 31
    const left = 100 - width, right = 100 + width
    const yell = `M100 126 C${right - 12} 126 ${right} ${bottom - 25} ${right} ${bottom - 10}
      Q${right} ${bottom + 2} ${right - 12} ${bottom - 2}
      Q100 ${bottom - 6} ${left + 12} ${bottom - 2}
      Q${left} ${bottom + 2} ${left} ${bottom - 10}
      C${left} ${bottom - 25} ${left + 12} 126 100 126Z`
    return (
      <>
        <clipPath id={id}><path d={yell} /></clipPath>
        <g clipPath={`url(#${id})`} strokeWidth="2.7">
          <path fill="#490e13" d="M56 118H144V200H56Z" />
          <path fill="#fff8de" d={raging ? 'M58 119H142V149Q100 145 58 149Z' : 'M58 119H142V145Q100 140 58 145Z'} />
          {raging && <path strokeWidth="2" d="M78 136L79 148M92 136V147M108 136V147M122 136L121 148" />}
          <path fill="#ff6c59" d={`M68 ${bottom + 3} Q77 ${bottom - 18} 99 ${bottom - 13}
            Q120 ${bottom - 20} 134 ${bottom + 3}Z`} />
          <path stroke="#af3832" strokeWidth="2" d={`M99 ${bottom - 12}l4 4`} />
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

const SHIRT = 'M22 206C24 182 50 172 74 164H126C150 172 176 182 178 206Z'

/** White shirt with the tie pulled loose, flying crooked when Norm is in full rage. */
const Shirt = ({ furious }: { furious?: boolean }) => (
  <>
    <path fill="#fff" stroke="none" d={SHIRT} />
    <path fill="#e6e2df" stroke="none" d="M128 168C150 176 172 186 174 206H146C146 190 140 178 128 168Z" />
    <path stroke="#b9b2ae" strokeWidth="2.5" d="M58 184Q66 192 66 206M144 190Q136 196 136 206" />
    <path d={SHIRT} />
    <path fill="#d79d79" stroke="none" d="M74 160H126L100 186Z" />
    <g transform={furious ? 'rotate(-11 100 186)' : undefined}>
      <path fill="#3a8745" d="M94 193L87 208H113L106 193Z" />
      <path fill="#9ddb75" stroke="none" d="M91 198L108 193.5 109.5 197 90 202ZM88.5 204L111 199 112.5 202.5 87.5 207Z" />
      <path fill="#2b6a35" stroke="none" d="M101 195H105L110 206H101Z" />
      <path fill="#ffc441" strokeWidth="2.4" d="M92 200.5H105" />
      <path fill="#3a8745" d="M91 181H109L106 193H94Z" />
    </g>
    <Both>
      <path fill="#fff" d="M70 160L100 184 84 200 60 172Z" />
    </Both>
  </>
)

/** One lick of flame standing on 0 0. The first hooks its tip to the left, the second is tall and thin. */
const LICK = [
  'M-18 0C-26-14-20-30-10-42-4-50-6-60-14-70 2-66 14-54 16-40 18-30 14-22 16-14 18-8 16-2 14 0Z',
  'M-16 0C-22-16-16-34-2-48 6-56 8-66 4-78 18-66 24-48 20-32 18-20 22-10 16 0Z',
]

/** Where each lick stands: x, y, size, tilt, which lick, and -1 to flip it so it leans the other way. */
const FLAMES = [
  { fill: '#e83414', licks: [[32, 86, 1.12, -24, 0, 1], [58, 70, 1.42, -11, 1, 1], [100, 68, 1.56, 2, 1, 1], [142, 70, 1.42, 12, 1, -1], [168, 86, 1.12, 24, 0, -1]] },
  { fill: '#ff7f18', licks: [[46, 78, 1.04, -15, 0, 1], [78, 64, 1.24, -6, 1, 1], [122, 64, 1.26, 6, 1, -1], [154, 78, 1.04, 15, 0, -1]] },
  { fill: '#ffe147', licks: [[84, 58, 1.02, -5, 0, -1], [104, 52, 0.96, 3, 1, 1], [118, 60, 0.9, 9, 0, 1]] },
]

/** His head is a roaring cartoon inferno with flying embers. */
const Fire = ({ meltdown }: { meltdown?: boolean }) => (
  <>
    <ellipse className="heat-aura" cx="100" cy="76" rx={meltdown ? 84 : 74} ry={meltdown ? 72 : 62} fill="#ff5a14" opacity={meltdown ? '.32' : '.2'} stroke="none" />
    <g className="flames" strokeWidth="4">
      {FLAMES.map(({ fill, licks }) => (
        <g key={fill} fill={fill}>
          {licks.map(([x, y, size, tilt, lick, flip]) => (
            <path key={x} transform={`translate(${x} ${y}) rotate(${tilt}) scale(${size * (meltdown ? 1.12 : 1) * flip} ${size * (meltdown ? 1.14 : 1)})`} d={LICK[lick]} />
          ))}
        </g>
      ))}
    </g>
    <g className="embers" stroke="none">
      <circle cx="48" cy="18" r="4.5" fill="#ffdf47" />
      <circle cx="150" cy="14" r="4" fill="#ff7f18" />
      <circle cx="84" cy="4" r="3.5" fill="#ff4814" />
      <circle cx="122" cy="8" r="4.2" fill="#ffe663" />
      {meltdown && <circle cx="30" cy="34" r="3.8" fill="#ff661c" />}
      {meltdown && <circle cx="170" cy="30" r="3.8" fill="#ffdf47" />}
    </g>
  </>
)

/** Pressurized steam blasting out of his ears. */
const PUFFS = [[28, 79, 5.5], [19, 68, 8.5], [9, 55, 11.5], [24, 50, 8.5]]
const Steam = ({ furious }: { furious?: boolean }) => (
  <g className="steam" data-furious={furious || undefined}>
    <Both>
      {furious && <path strokeWidth="3.2" d="M34 84L10 74M32 76L6 60" opacity=".75" />}
      {PUFFS.map(([x, y, r]) => <circle key={y} cx={x} cy={y} r={furious ? r * 1.15 : r} strokeWidth="9" />)}
      {PUFFS.map(([x, y, r]) => <circle key={y} cx={x} cy={y} r={furious ? r * 1.15 : r} fill="#d9d3cf" stroke="none" />)}
      {PUFFS.map(([x, y, r]) => <circle key={y} cx={x - r * 0.22} cy={y - r * 0.22} r={(furious ? r * 1.15 : r) * 0.78} fill="#ffffff" stroke="none" />)}
    </Both>
  </g>
)

/** Jagged cartoon fury lightning / burst lines at full meltdown. */
const FuryBurst = () => (
  <g className="fury-burst" stroke="#d92418" strokeWidth="4.2">
    <path d="M22 36L38 48M18 112L34 106M178 36L162 48M182 112L166 106" />
    <path stroke="#ffae1a" strokeWidth="3.5" d="M100 0L97 14L105 12L101 24" />
  </g>
)

/** The cartoon sign for a popping vein (plus a smaller temple vein at full rage). */
const Vein = ({ color, double }: { color: string; double?: boolean }) => (
  <g className="vein" stroke={color} strokeWidth="4.5">
    <path d="M114 38Q121 38 121 31M127 31Q127 38 134 38M134 44Q127 44 127 51M121 51Q121 44 114 44" />
    {double && (
      <path strokeWidth="3.6" transform="translate(-54 10) scale(0.68)" d="M114 38Q121 38 121 31M127 31Q127 38 134 38M134 44Q127 44 127 51M121 51Q121 44 114 44" />
    )}
  </g>
)

/** A nervous cartoon sweat drop before Norm hits full steam. */
const Sweat = () => (
  <g className="sweat">
    <path fill="#9de2ff" strokeWidth="3.2" d="M143 52C149 62 151 69 143 72 135 69 137 62 143 52Z" />
    <circle cx="141.5" cy="64" r="1.8" fill="#fff" stroke="none" />
  </g>
)

const Tears = () => (
  <g fill="#8ccdf2" strokeWidth="3">
    <path d="M56 92q-16 2-16 12 11 4 16-12ZM144 92q16 2 16 12-11 4-16-12Z" />
  </g>
)
