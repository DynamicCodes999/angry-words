import { useEffect, useState } from 'react'
import { Goals } from './Goals'
import { welcomeBack } from '@/lib/copy'
import { wordNumber } from '@/lib/days'
import { eventOn } from '@/lib/events'
import type { Tally } from '@/lib/tally'
import { HowToPlay } from './HowToPlay'
import { SettingsButton } from './Privacy'
import { Cover, GameTitle, Mark } from './Menu'
import { ShopButton } from './Shop'
import { SoundButton } from './SoundButton'

type Props = { resume: string | null; day: string; tally: Tally | null; onPlay: () => void }

function colorRule(day: string) {
  const today = eventOn(day)
  if (today?.wild) return 'One secret letter stays gray today.'
  if (today?.lies?.[1] === 0) return 'Norm can’t fake colors on Sundays.'
  if (today?.lies?.[1] === 2) return 'Two tiles lie starting on row two.'
  return 'One tile lies starting on row two.'
}

export function Welcome({ day, tally, onPlay, resume }: Props) {
  const greeting = !resume && tally ? welcomeBack(tally, day) : null
  const [showLinks, setShowLinks] = useState(false)
  return (
    <main className="game welcome cover-menu daily-menu">
      <div className="daily-nav">
        <button type="button" className="player-links-toggle" aria-expanded={showLinks}
          aria-controls="player-links" onClick={() => setShowLinks(open => !open)}>
          {showLinks ? <Mark name="close" /> : (
            <svg className="mark" viewBox="0 0 24 24" aria-hidden="true" fill="none"
              stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
              <path d="M3 5Q12 4 21 5M3 12Q12 12 21 11M3 19Q12 18 21 19" />
            </svg>
          )}
          Menu
        </button>
        <nav id="player-links" aria-label="Player and game">
          <a className="daily-return" href="/account">
            <svg className="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 11c-6 0-6-9 0-9s6 9 0 9ZM3 21c0-11 18-11 18 0H3Z" />
            </svg>
            Account
          </a>
          <a className="daily-return" href="/friends"><Mark name="people" /> Friends</a>
          <a className="daily-return" href="/locker">
            <svg className="mark" viewBox="0 0 36 32" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2q6 8 12 0l10 6-4 9-5-2 1 14-18 1 1-15-5 2-3-9Z" />
            </svg>
            Locker
          </a>
          <ShopButton />
        </nav>
        <div className="daily-options" role="group" aria-label="Sound and settings">
          <SoundButton />
          <SettingsButton />
        </div>
      </div>
      <Cover />
      <div className="choices">
        <GameTitle />
        <p className="intro">{greeting ?? <>Guess the angry word in six tries. {colorRule(day)}</>}</p>
        <div className="menu">
          <button type="button" className="primary command" onClick={onPlay}>
            <Mark name="play" />
            {resume ?? `Play Daily #${wordNumber(day)}`}
            <Mark name="arrow" />
          </button>
          <a href="/party" className="friends command">
            <Mark name="people" />
            <span>Hot Head<span className="sr-only"> with friends</span></span>
            <HotHeadCount />
            <Mark name="arrow" />
          </a>
        </div>
        <div className="menu-extras">
          <HowToPlay menu />
          <Goals day={day} menu />
        </div>
      </div>
    </main>
  )
}

/** Poll only while the menu is visible. The room size is useful even offline. */
function HotHeadCount() {
  const [count, setCount] = useState<number | null>(null)

  useEffect(() => {
    let timer: number
    let request: AbortController | undefined

    async function refresh() {
      const current = new AbortController()
      request = current
      const timeout = window.setTimeout(() => current.abort(), 8000)
      let next: number | null = null
      try {
        const response = await fetch('/api/party/active', { credentials: 'omit', signal: current.signal })
        if (response.ok) {
          const { active } = await response.json()
          if (Number.isSafeInteger(active) && active >= 0) next = active
        }
      } catch {
        // Players can still open Hot Head if the public count is unavailable.
      } finally {
        window.clearTimeout(timeout)
      }
      if (request !== current) return
      setCount(next)
      timer = window.setTimeout(refresh, 30_000)
    }

    function stop() {
      window.clearTimeout(timer)
      request?.abort()
      request = undefined
    }
    function visibility() {
      stop()
      if (document.hidden) setCount(null)
      else void refresh()
    }
    visibility()
    document.addEventListener('visibilitychange', visibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])

  return (
    <small className="hot-head-count" data-online={count ? '' : undefined}>
      {!count ? '2–8 players' : <>{count.toLocaleString('en-US')} online<span className="sr-only"> in games and lobbies</span></>}
    </small>
  )
}
