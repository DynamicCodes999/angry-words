import { REWARDS, rewardProgress } from '@/lib/outfit'
import { usePrivacy } from './Privacy'
import '@/app/wardrobe.css'

// Small versions of the gear, including the same colors as the rooftop models.
const badges = [
  <g key="none" fill="none"><circle cx="24" cy="24" r="15" /><path d="M14 13l20 22" /></g>,
  <g key="cuffs">
    <path fill="#2749ad" d="M3 15l17-6 7 23-17 6zM29 10l16 5-6 22-16-5z" />
    <path stroke="#64efff" d="M7 18l12-4m11 1 11 3M12 33l9-3m8 0 8 2" />
    <path fill="#ffcf30" d="M26 3 10 27l11-1-2 18 17-26-11 2z" />
  </g>,
  <g key="scarf">
    <path fill="#f02c33" d="M18 19Q27 6 44 5l-6 8 6 3-21 9 21 5-8 5 3 8Q14 37 13 25Z" />
    <path stroke="#fff2bb" d="m28 13 3 6m1-8 3 6m-6 12-3 7m7-6-3 7" />
    <path fill="#f02c33" d="M5 13q10 4 23-2l2 11Q14 32 4 24Z" />
    <path stroke="#fff2bb" d="m12 17-1 7m6-7-1 7" />
  </g>,
  <g key="cape">
    <path fill="#9c1740" d="M18 5q6 4 13 0l12 34-12-2q-8 7-17 3L4 42Z" />
    <path fill="#ff6328" d="m7 39 7-16 1 10q7-6 8-14l5 10 4-6 8 14-9-2q-10 6-15 3Z" />
    <path fill="#ffcd38" stroke="none" d="m16 37 6-8 2 4 3-2 2 4q-6 4-13 2" />
    <circle cx="24" cy="10" r="6" fill="#ffcd38" />
  </g>,
  <g key="wings">
    <path fill="#633cd0" d="M24 25Q19 13 2 8q1 13 7 16l-4 1q6 13 19 12 15 0 19-13h-4q6-5 7-16-15 4-22 17Z" />
    <path stroke="#54e6ff" d="m8 16 9 8m23-8-9 8" />
    <path stroke="#c7a9ff" d="m11 27 5 3m21-3-5 3" />
    <path fill="#fff2bb" d="m24 13 4 9 9 2-7 7 2 9-8-5-8 5 2-9-7-7 9-2z" />
  </g>,
  <g key="frost">
    <path fill="#6ad8ff" d="m3 12 15 10 6-19 6 20 15-11-8 26-13 6-15-6Z" />
    <path fill="#257ccd" stroke="none" d="m6 17 11 12-3 9-4-3zm18-8 6 22-6 11-5-6 5-6zm17 10-6 18-7 3z" />
    <path stroke="white" d="m23 12-4 15m13 0 6-6" />
  </g>,
  <g key="flare">
    <path fill="#fb7121" d="m23 2 5 10 11-7-2 13 9 4-10 6 6 11-13-3-6 10-5-10-12 4 6-12L2 23l11-5L7 6l12 6Z" />
    <circle cx="24" cy="24" r="12" fill="#ffd027" />
    <path fill="#ed2d2d" stroke="#fff2bb" strokeWidth="4" d="m24 14 8 9-8 11-8-11z" />
  </g>,
]

function Badge({ id }: { id: number }) {
  return (
    <svg className="gear-badge" aria-hidden="true" viewBox="0 0 48 48" stroke="currentColor"
      strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">{badges[id]}</svg>
  )
}

const items = [{ id: 0, name: 'No gear', days: 0 }, ...REWARDS]

type GearProps = { best: number; selected: number; onSelect: (id: number) => void }

export function StreakGear({ best, selected, onSelect }: GearProps) {
  const { choices, storageAvailable } = usePrivacy()
  const item = items[selected]
  return (
    <fieldset className="streak-gear">
      <legend>
        Daily rewards
        <span>{choices.stats ? `Best · ${best} ${best === 1 ? 'day' : 'days'}` : 'Stats off'}</span>
      </legend>
      <div className="gear-options">
        {items.map(({ id, name, days }) => (
          <label key={id} title={name} data-locked={days > best || undefined}>
            <input type="radio" name="gear" checked={selected === id} onChange={() => onSelect(id)}
              aria-label={days ? `${name}, ${days}-day streak, ${days > best ? 'preview only' : 'unlocked'}` : name} />
            <span><Badge id={id} /></span>
            <small aria-hidden="true">
              {days > best && <svg viewBox="0 0 12 14" fill="currentColor"><path d="M2 6V4a4 4 0 0 1 8 0v2h1v7H1V6Zm2 0h4V4a2 2 0 1 0-4 0Z" /></svg>}
              {days ? days + 'd' : 'Off'}
            </small>
          </label>
        ))}
      </div>
      <p role="status">
        {selected === 0 ? 'Pick gear to try it on.' : <><b>{item.name}</b> · {best < item.days ? `Win ${item.days} days in a row.` : 'Unlocked!'}</>}
        {!choices.stats && <span>{storageAvailable ? 'Turn on saved stats in Settings to earn gear.' : 'Saving stats is unavailable in this browser.'}</span>}
      </p>
    </fieldset>
  )
}

export function DailyReward({ best, streak }: { best: number; streak: number }) {
  const { ready, storageAvailable, choices } = usePrivacy()
  if (!ready || !storageAvailable) return null
  const { current, milestone, next } = rewardProgress(choices.stats ? best : 0, streak)
  const item = milestone ?? next ?? REWARDS[REWARDS.length - 1]
  return (
    <div className="daily-reward" data-earned={!!milestone || !next || undefined} role="status">
      <Badge id={item.id} />
      <div>
        <b>{milestone ? `${item.name} unlocked!` : next ? `Next up · ${item.name}` : 'All six rewards unlocked!'}</b>
        {!choices.stats ? <p>Save your stats and win {item.days} days in a row to earn Hot Head gear.</p>
          : milestone || !next ? <p><a href="/party">Try it on in Hot Head</a></p>
          : <>
            <p>{current} of {item.days} Daily wins in a row</p>
            <progress aria-label={item.name} max={item.days} value={current} />
          </>}
      </div>
    </div>
  )
}
