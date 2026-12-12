'use client'

import { useEffect, useRef, useState } from 'react'
import { SHIRTS, STYLES } from '@/lib/outfit'
import { FacePaint, Norm } from './Norm'
import type { Cue, World } from './world'

export type Stamp = { text: string; happy: boolean; key: string }

/**
 * One scene per visible stage, shared by the covers, player preview and rooftop.
 * The 3D code loads after the page, and if the browser can't do WebGL he stays a drawing.
 */
export function Stage({ stamp, typing, ...cue }: Cue & { stamp?: Stamp | null; typing?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const world = useRef<World | null>(null)
  const latest = useRef(cue)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let gone = false
    import('./world').then(({ createWorld }) => {
      if (gone || !box.current) return
      const svg = box.current.querySelector('svg')!
      world.current = createWorld(box.current, svg, setReady)
      world.current.show(latest.current)
    }).catch(() => {
      // Keep the portrait and the HTML roster usable without WebGL.
      world.current?.dispose()
      world.current = null
    })
    return () => {
      gone = true
      world.current?.dispose()
      world.current = null
    }
  }, [])

  const { rage, look, says, view, me, outfit, back, companion } = cue
  useEffect(() => {
    latest.current = { rage, look, says, view, me, outfit, back, companion }
    world.current?.show(latest.current)
  }, [rage, look, says, view, me, outfit, back, companion])

  return (
    <div className="stage" data-solo={cue.view ? undefined : ''} data-preview={outfit ? '' : undefined}>
      <div className="world" ref={box}>
        <FacePaint rage={cue.rage} look={cue.look} />
      </div>
      {!ready && (
        <div className="stand-in">
          {outfit ? <p>{STYLES[outfit.style].name}<br />{SHIRTS[outfit.shirt][0]} jersey</p> :
            <Norm rage={cue.rage} look={cue.look} says={cue.says} />}
          {cue.view && <p>{cue.view.players.map((p) => p.name + (p.id === cue.me ? ' (you)' : '') + (p.out ? ' (out)' : '')).join(', ')}</p>}
        </div>
      )}
      {typing && cue.view?.holder !== cue.me && !cue.view?.ended && (
        <p className="typed" aria-hidden="true">{typing.toUpperCase().padEnd(5, '·')}</p>
      )}
      {stamp && (
        <p className="stamp" key={stamp.key} data-happy={stamp.happy ? '' : undefined} aria-hidden="true">
          {stamp.text}
        </p>
      )}
    </div>
  )
}
