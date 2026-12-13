import { ACCENTS, hairColorOf, SHIRTS, STYLES, TONES, type Outfit } from '@/lib/outfit'
import { INK } from './normArt'

const sides = [-1, 1]
const cream = '#fff4db'

/** Instant cover while the rooftop loads. Match the model's face origin and feet at y=99. */
export function PlayerPortrait({ outfit, back = false }: { outfit: Outfit; back?: boolean }) {
  const { id } = STYLES[outfit.style]
  const hair = hairColorOf(outfit)
  const accent = ACCENTS[outfit.accent ?? 0]?.id ?? 'none'
  const shades = accent === 'shades'
  const glasses = !shades && (accent === 'glasses' || (accent === 'none' && id === 'quiff'))
  const bandage = accent === 'bandage'
  const shirt = SHIRTS[outfit.shirt][1]
  const skin = TONES[outfit.tone]
  const bold = id === 'cap' || id === 'spikes' || id === 'mohawk' || id === 'band'
  const grin = id === 'puffs' || id === 'pony'
  return (
    <svg className="player-portrait" aria-hidden="true" viewBox="-72 -84 144 192" fill={hair}
      stroke={INK} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cy="98" rx="44" ry="7" fill={INK} opacity=".18" stroke="none" />
      {sides.map(s => <g key={s} transform={`scale(${s} 1)`}>
        <ellipse cx="13" cy="78" rx="11" ry="13" fill="#30334b" />
        <path fill="#fffaf1" d="M1 94Q1 81 12 81C26 81 32 87 31 95Q27 102 5 98Z" />
        <path stroke={shirt} strokeWidth="5" d="M9 86l10 1" />
      </g>)}
      <path fill={shirt} d="M-26 67Q-30 31 0 32Q30 31 26 67Q26 79 18 79Q0 83-18 79Q-26 79-26 67Z" />
      <path fill={INK} opacity=".16" stroke="none" d="M-25 64Q10 85 25 51V70Q22 81 0 79Q-25 80-25 64" />
      {back ? <path fill={cream} d="M0 48L-12 63H-3L-7 75L12 58H3L8 48Z" /> : outfit.style % 2
        ? <path fill="none" stroke={cream} d="M-24 59Q0 65 24 59M-24 66Q0 72 24 66" />
        : <path fill="none" stroke={cream} d="M-12 42L-5 47L-8 58M12 42L5 47L8 58" />}
      {sides.map(s => <g key={s} transform={`scale(${s} 1)`}>
        <path fill={shirt} d="M19 43Q33 36 39 59L19 64" />
        <path stroke={cream} strokeWidth="5" d="M22 64L37 60" />
        <path fill={skin} d="M20 68Q22 60 35 62C45 64 44 78 34 81Q18 84 20 68Z" />
        <path fill="none" strokeWidth="2" opacity=".48" d="M21 68Q31 64 30 71M32 75l1 4M37 74l1 3" />
        <ellipse cx="40" cy="5" rx="10" ry="13" fill={skin} />
        {id === 'puffs' && <>
          <path d="M16-37C7-52 20-64 29-62Q43-80 56-59C71-58 72-41 63-35C66-22 51-10 39-18Z" />
          <path d="M28-54Q34-56 38-62M59-43L57-35" fill="none" stroke="#ffffff47" />
          <ellipse cx="31" cy="-33" rx="17" ry="11" fill={shirt} />
        </>}
      </g>)}
      {id === 'pony' && <g transform={back ? 'scale(-1 1)' : undefined}>
        <path d="M18-49Q58-59 57-23Q57 0 67 7Q33 13 28-25Z" />
        <ellipse cx="22" cy="-42" rx="19" ry="15" fill={shirt} />
      </g>}
      {id === 'bob' && <path d="M-53 23C-50-11-58-52 0-52C58-52 50-11 53 23Q56 43 0 46Q-56 43-53 23Z" />}
      <path fill={back ? hair : skin} d={back
        ? 'M-43 4C-51-68 51-68 43 4C43 31 28 40 0 40S-43 31-43 4Z'
        : 'M-42 4Q-43-41 0-41Q43-41 42 4C43 31 28 40 0 40S-43 31-42 4Z'} />
      <path fill={INK} stroke="none" opacity=".15" d="M-40 10Q-33 33 0 31Q35 30 40-7Q46 38 0 38Q-37 38-40 10" />
      {!back && <>
        {sides.map(s => <g key={s} transform={`scale(${s} 1)`} fill="none">
          <ellipse cx="26" cy="11" rx="9" ry="5" stroke="none" fill={outfit.tone > 2 ? '#ff916c80' : '#ff624a69'} />
          <ellipse cx="15.5" cy="-3" rx="8.2" ry={bold ? 8.2 : 9.4} fill="#fffdf2" strokeWidth="2" />
          <ellipse cx="15" cy="-3" rx="5.9" ry={bold ? 6.6 : 7.8} fill="#22151a" stroke="none" />
          <circle cx={15 - s * 1.9} cy="-6" r="2.2" fill="white" stroke="none" />
          <path d={bold ? 'M7-13Q16-20 24-18' : 'M9-16Q16-21 23-16'} strokeWidth={bold ? 4.5 : 3.3} />
          {shades ? (
            <>
              <path fill="#1f1b24" d="M3-11H30Q32 8 17 8Q3 8 3-11Z" strokeWidth="2.8" />
              <path d="M0-8H3" strokeWidth="2.8" />
              <path stroke="#ffffffb8" strokeWidth="2.4" d="M9-7l6 6M15-7l4 4" />
            </>
          ) : glasses && <><circle cx="16" cy="-3" r="14" /><path d="M0-3H2" /></>}
        </g>)}
        {bandage && (
          <g transform="translate(-22 12) rotate(-14)">
            <rect x="-11" y="-4.5" width="22" height="9" rx="3" fill="#fff5e4" strokeWidth="2.2" />
            <rect x="-3.5" y="-3.5" width="7" height="7" fill="#e8cba8" stroke="none" />
          </g>
        )}
        {grin ? <path fill={cream} d="M-12 12Q-11 26 0 26Q10 26 12 12Q0 15-12 12Z" />
          : <path fill="none" d={bold ? 'M-9 17Q4 24 11 12' : 'M-10 15Q0 27 10 15'} />}
      </>}
      {!back && <path d="M-41 0C-63-65 63-65 41 0L35-22Q-8-15-29-27Z" />}
      {id === 'puffs' && <path d="M-27-31L-15-34M27-31L15-34" stroke="#ffffff36" />}
      {id === 'cap' && <g fill={shirt}>
        <path d="M-46-19Q-52-57 0-58Q52-57 46-19Q0-25-46-19Z" />
        <ellipse cy="-58" rx="6" ry="4" fill={cream} strokeWidth="2.5" />
        {back ? <>
          <path fill="none" stroke={cream} strokeWidth="2" d="M-28-26Q-26-49 0-57Q26-49 28-26" />
          <path fill={hair} d="M-13-21Q0-41 13-21Z" />
        </> : <>
          <circle cx="-4" cy="-39" r="11" fill={cream} stroke="none" />
          <path stroke="none" d="M-3-47L-11-37H-5L-7-31L3-41H-3Z" />
          <path d="M-43-21Q-5-33 49-24Q59-14 36-18Q-8-22-43-21Z" />
        </>}
      </g>}
      {id === 'quiff' && <>
        <path d="M-43-13C-56-58 19-53 30-64Q58-45 36-26Q21-12-6-21Q-31-30-43-13Z" />
        <path fill="none" stroke="#e6793e" d="M-26-32Q-9-38 7-42M-26-39Q-9-45 7-49" />
      </>}
      {id === 'bob' && <>
        <path fill="none" stroke={shirt} strokeWidth="7" d="M-46-7C-42-65 42-65 46-7" />
        <g transform={back ? 'translate(-33 -25)' : 'translate(33 -25)'}>
          {[0, 72, 144, 216, 288].map(a => <ellipse key={a} transform={`rotate(${a})`} cy="-7" rx="5" ry="6" fill={cream} stroke="none" />)}
          <circle r="5" fill="#ffce44" strokeWidth="1" />
        </g>
      </>}
      {id === 'beanie' && <g fill={shirt}>
        <path d="M-46-32Q-43-66 0-66Q43-66 46-32Z" />
        <circle cy="-68" r="12" fill={cream} />
        <path d="M-48-22V-37Q0-43 48-37V-22Q0-26-48-22Z" />
        <path stroke={cream} strokeWidth="2" d="M-28-27V-35M-18-27V-35M-8-27V-35M7-31L13-36L19-31L13-26Z" />
      </g>}
      {id === 'headphones' && <>
        <path strokeWidth="9" fill="none" d="M-47 0C-48-72 48-72 47 0" />
        {sides.map(s => <ellipse key={s} cx={s * 49} rx="13" ry="20" fill={shirt} strokeWidth="6" />)}
      </>}
      {id === 'spikes' && <path d="M-41-13L-56-42L-29-33L-35-57L-9-44L10-69L15-44L39-60L33-34L56-42L41-13L31-22Q4-31-29-23Z" />}
      {id === 'mohawk' && <path d="M-12-26L-16-56L-4-47L0-75L6-47L16-58L12-26Q0-31-12-26Z" />}
      {id === 'band' && (
        <g fill={shirt}>
          <path d="M-44-18V-31Q0-36 44-31V-18Q0-22-44-18Z" />
          <path fill="none" stroke={cream} strokeWidth="2.4" d="M-38-24Q0-28 38-24" />
          {back && <>
            <circle cy="-24" r="7" />
            <path d="M-5-21L-24-8L-19-1L-2-14ZM5-21L24-8L19-1L2-14Z" />
          </>}
        </g>
      )}
    </svg>
  )
}
