'use client'

import { useSyncExternalStore } from 'react'
import { isMuted, onMuteChange, toggleMuted } from './sound'

const serverSnapshot = () => false

/** One-tap cartoon speaker toggle for Daily and Hot Head headers. */
export function SoundButton() {
  const muted = useSyncExternalStore(onMuteChange, isMuted, serverSnapshot)
  return (
    <button
      type="button"
      className="sound-button"
      aria-pressed={muted}
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      title={muted ? 'Sound off' : 'Sound on'}
      onClick={() => toggleMuted()}
    >
      <svg aria-hidden="true" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path fill={muted ? '#e2d8c7' : '#ffcf3e'} d="M4 11h5l6-5v16l-6-5H4Z" />
        {muted ? (
          <path d="M19 11l6 6M25 11l-6 6" stroke="#c0241a" />
        ) : (
          <>
            <path d="M19 10.5c1.6 1.8 1.6 5.2 0 7" />
            <path d="M22.5 7.5c3 3.4 3 9.6 0 13" />
          </>
        )}
      </svg>
    </button>
  )
}
