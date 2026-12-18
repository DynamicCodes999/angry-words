'use client'

import Link from 'next/link'
import { useCallback, useSyncExternalStore } from 'react'
import { preset, SHIRTS, validStreak, type Outfit } from '@/lib/outfit'
import {
  readPlayerOutfit,
  SAVED_OUTFIT,
  subscribePlayerOutfit,
} from '@/lib/outfitStore'
import { readTally } from '@/lib/tally'
import { usePrivacy } from './Privacy'
import { Stage } from './Stage'

export { SAVED_OUTFIT }

type Props = {
  onNavigate?: () => void
  outfit?: Outfit
  showPlayer?: boolean
  disabled: boolean
  onSave: (outfit: Outfit) => void
}

const noOutfit = () => null

/** Reactive customized outfit shared across Locker, Shop, and Hot Head (even before localStorage opt-in). */
export function useSavedOutfit(persistLocal: boolean): Outfit | null {
  const subscribe = useCallback((notify: () => void) => {
    const offStore = subscribePlayerOutfit(notify)
    const onStorage = (event: StorageEvent) => {
      if (event.key === SAVED_OUTFIT || event.key === null) notify()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', notify)
    return () => {
      offStore()
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', notify)
    }
  }, [])
  return useSyncExternalStore(subscribe, () => readPlayerOutfit(persistLocal), noOutfit)
}

function watchBest(refresh: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key === 'angry-words' || event.key === null) refresh()
  }
  window.addEventListener('storage', sync)
  window.addEventListener('pageshow', refresh)
  window.addEventListener('focus', refresh)
  return () => {
    window.removeEventListener('storage', sync)
    window.removeEventListener('pageshow', refresh)
    window.removeEventListener('focus', refresh)
  }
}

const readBest = () => validStreak(readTally().best)
const noStreak = () => 0

/** A Daily win in another tab can unlock gear while the wardrobe is open. */
export function useBestStreak() {
  const { ready, storageAvailable, choices } = usePrivacy()
  const allowed = ready && storageAvailable && choices.stats
  return useSyncExternalStore(watchBest, allowed ? readBest : noStreak, noStreak)
}

export function Customize({ outfit, showPlayer, disabled, onNavigate }: Props) {
  const href = '/locker?from=party'
  const content = (
    <>
      {showPlayer ? (
        <span className="profile-figure" aria-hidden="true"><Stage rage={0} outfit={outfit ?? preset(0)} /><b>You</b></span>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 36 32" stroke="currentColor" strokeLinejoin="round" strokeWidth="2.4">
          <path fill={outfit ? SHIRTS[outfit.shirt][1] : '#ffbf21'} d="M12 2q6 8 12 0l10 6-4 9-5-2 1 14-18 1 1-15-5 2-3-9Z" />
          <path strokeWidth="1.3" fill="white" d="m17 10-5 8 4-1-1 7 8-10-5 1 3-5Z" />
        </svg>
      )}
      <span>{showPlayer ? 'Locker' : 'Open locker'}</span>
    </>
  )
  const classes = showPlayer ? 'link customize' : 'daily-return customize'
  if (disabled) {
    return (
      <span className={classes} aria-disabled="true">
        {content}
      </span>
    )
  }
  return (
    <Link className={classes} href={href} onNavigate={onNavigate} aria-label="Open player locker">
      {content}
    </Link>
  )
}
