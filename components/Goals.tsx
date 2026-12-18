import { useRef, useSyncExternalStore } from 'react'
import { activeChallenges, readGoalProgress, subscribeGoals } from '@/lib/challenges'
import { Mark } from './Menu'
import { usePrivacy } from './Privacy'

export function useGoalProgress(day: string) {
  const { choices, ready, storageAvailable } = usePrivacy()
  const persist = choices.stats && storageAvailable
  const progress = useSyncExternalStore(
    subscribeGoals,
    () => ready ? readGoalProgress(day, persist) : null,
    () => null,
  )
  return { progress, persist }
}

export function Goals({ day, menu, disabled }: { day: string; menu?: boolean; disabled?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { progress } = useGoalProgress(day)
  const goals = activeChallenges(day, progress ?? undefined)
  const done = progress?.doneCount ?? 0
  return (
    <>
      <button type="button" className="goals-trigger" disabled={disabled} aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        {menu && <Mark name="target" />}{menu ? 'Today’s goals' : 'Goals'}
      </button>
      <dialog ref={dialog} className="round-tools" aria-labelledby="goals-title">
        <button className="link close" type="button" aria-label="Close goals" onClick={() => dialog.current?.close()}>
          <Mark name="close" />
        </button>
        <h2 id="goals-title">Today’s goals</h2>
        <p>{done > 0 ? `${done} completed today. ` : ''}Earn extra Heat in Daily or Practice.</p>
        <ul>
          {goals.map(item => <li key={item.id}>
            <span>{item.goal}</span>
            <b>+{item.reward} Heat</b>
          </li>)}
        </ul>
        <p>Each goal you finish gets replaced for the next round. A new pair arrives at midnight UTC.</p>
        <form method="dialog"><button className="primary">Got it</button></form>
      </dialog>
    </>
  )
}
