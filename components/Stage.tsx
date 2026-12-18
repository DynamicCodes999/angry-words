'use client'

import { memo, useEffect, useRef, useState } from 'react'
import { PlayerPortrait } from './PlayerPortrait'
import { FacePaint, Norm } from './Norm'
import type { Cue, World } from './world'

export type Stamp = { text: string; happy: boolean; key: string }

// The SVG becomes a texture only when Norm changes expression. Reuse it
// through room updates, including each letter in a spectator's live draft.
const PortraitTexture = memo(FacePaint)

/**
 * One scene per visible stage, shared by the covers, player preview and rooftop.
 * Keep the room and the current outfit mounted through a graphics restart.
 */
export const Stage = memo(function Stage({ stamp, ...cue }: Cue & { stamp?: Stamp | null }) {
  const box = useRef<HTMLDivElement>(null)
  const world = useRef<World | null>(null)
  const latest = useRef(cue)
  const [ready, setReady] = useState(false)

  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (attempt >= 2) {
      // For an interrupted chunk download, try again when the phone reconnects.
      const retry = () => setAttempt(0)
      window.addEventListener('online', retry)
      return () => window.removeEventListener('online', retry)
    }
    let gone = false
    let failed = false
    function fail() {
      if (gone || failed) return
      failed = true
      setReady(false)
      setAttempt(attempt + 1)
    }
    function show() {
      if (!gone && !failed) setReady(true)
    }
    import('./world').then(({ createWorld }) => {
      if (gone || !box.current) return
      world.current = createWorld(box.current, show, fail, attempt === 1)
      world.current.show(latest.current)
    }).catch(fail)
    return () => {
      gone = true
      world.current?.dispose()
      world.current = null
    }
  }, [attempt])

  const { rage, look, says, view, me, outfit, angle } = cue
  useEffect(() => {
    latest.current = { rage, look, says, view, me, outfit, angle }
    world.current?.show(latest.current)
  }, [rage, look, says, view, me, outfit, angle])

  return (
    <div className="stage" data-solo={cue.view ? undefined : ''} data-preview={outfit ? '' : undefined}>
      <div className="world" ref={box}>
        {!outfit && <PortraitTexture rage={rage} look={look} />}
      </div>
      {!ready && (
        <div className="stand-in">
          {outfit ? <PlayerPortrait outfit={outfit} back={Math.abs(angle ?? 0) > 90} /> :
            <Norm rage={rage} look={look} says={says} />}
          {view && <div className="roster">
            {view.players.map(player => (
              <div key={player.id}>
                <PlayerPortrait outfit={player.outfit} />
                <span>{view.settings.heartCap > 1 && view.status === 'playing' && !player.out && `♥${player.lives} `}{player.name}{player.id === me && ' (you)'}{player.out && ' (out)'}</span>
              </div>
            ))}
          </div>}
        </div>
      )}
      {stamp && (
        <p className="stamp" key={stamp.key} data-happy={stamp.happy ? '' : undefined} aria-hidden="true">
          {stamp.text}
        </p>
      )}
    </div>
  )
})
