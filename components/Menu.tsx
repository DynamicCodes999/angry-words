import { useEffect, useId, useState } from 'react'
import { Stage } from './Stage'

const icons = {
  erase: <path d="M8 5q6-.5 13 0 1 7 0 14H8l-6-7zM11 9l6 6m0-6-6 6" />,
  check: <path d="M3 13l6 6L21 5" />,
  play: <path fill="currentColor" d="M6 4q0-2 2-.8L21 11q1.6 1 0 2L8 21q-2 1.1-2-1Z" />,
  people: <path d="M10 10c-5 .5-5-8 0-8s5 8 0 8ZM2 21v-2c0-9 15-9 15 0v2H2Zm14-17c4-1 6 5 2 7m.2 3Q23 15 22 21h-1" />,
  arrow: <path d="M3 12q9-.6 18 0M13 4l8 8-8 8" />,
  back: <path d="M21 12q-9-.6-18 0m8-8-8 8 8 8" />,
  help: <path d="M22 12c0 13-20 13.5-20 0S22-1 22 12ZM9 9c.2-4 7-4 6 .3-.4 1.8-3 1.6-3 4m0 3.4v.2" />,
  share: <path d="M12 15V2m-5 5 5-5 5 5m-11 4H4v10h16V11h-2" />,
  close: <path d="M5 5l14 14M19 5Q13 11 5 19" />,
  pencil: <path d="m4 15 12-12q1.3-1.3 2.6 0l2.4 2.4q1.3 1.3 0 2.6L9 20l-6 1 1-6ZM14 5l5 5M4 15l5 5" />,
  target: <g><circle cx="12" cy="12" r="9.8" /><circle cx="12" cy="12" r="5.7" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /></g>,
  bolt: <path fill="#ffd23f" d="M15 1 3 14l8-1-2 10L21 9l-8 2Z" />,
}

export function Mark({ name }: { name: keyof typeof icons }) {
  return (
    <svg className="mark" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      {icons[name]}
    </svg>
  )
}

export function GameTitle({ party = false, onMenu, disabled }: { party?: boolean; onMenu?: () => void; disabled?: boolean }) {
  return (
    <h1 className="game-title">
      <button className="link title-link" type="button" disabled={disabled}
        aria-label={party ? 'Hot Head lobby' : 'Angry Words menu'}
        onClick={() => {
          onMenu?.()
          window.scrollTo(0, 0)
        }}>
        <span>{party ? 'Hot' : 'Angry'}</span>{' '}
        <span>{party ? 'Head' : 'Words'}</span>
      </button>
    </h1>
  )
}

/** The same five inked tiles reveal the word in both modes. */
export function AnswerTiles({ word }: { word: string }) {
  return (
    <span className="answer-tiles" role="img" aria-label={word.toUpperCase()}>
      {[...word].map((letter, i) => <b aria-hidden="true" key={i}>{letter}</b>)}
    </span>
  )
}

const pokes = ['Ow.', 'That’s twice.', 'I can count.', 'Five?']

function CoverNorm() {
  const [poked, setPoked] = useState(0)
  const reply = poked ? pokes[(poked - 1) % pokes.length] : undefined
  useEffect(() => {
    if (!poked) return
    const timer = window.setTimeout(() => setPoked(0), 1650)
    return () => window.clearTimeout(timer)
  }, [poked])

  return (
    <>
      <Stage rage={5} look="mad" says={reply} />
      <button type="button" className="link poke-norm" aria-label="Poke Norm" aria-description="Norm says, “Don’t poke me.”"
        onClick={() => setPoked(n => n + 1)}>
        <span className="poke-line" data-reply={reply ? '' : undefined} aria-hidden="true">
          <svg viewBox="0 0 164 66" preserveAspectRatio="none">
            <path d="M11 9Q14 2 79 3T158 10Q164 28 158 45Q154 52 52 50L21 63L30 49Q9 49 7 43Q3 25 11 9Z"
              fill="#fffdf6" stroke="currentColor" strokeWidth="3.5" strokeLinejoin="round" />
          </svg>
          {reply ?? 'Don’t poke me.'}
        </span>
      </button>
      <div className="sr-only" role="status">{reply}</div>
    </>
  )
}

/** A halftone burst behind the live figure. The tiles use the same ink and marks as the game board. */
export function Cover({ party = false, complaint }: { party?: boolean; complaint?: string }) {
  const id = useId()
  return (
    <div className="cover" aria-hidden={party || undefined}>
      <svg aria-hidden="true" className="burst" viewBox="0 0 480 400" stroke="#261e1a" strokeLinecap="round" strokeLinejoin="round">
        <defs>
          <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(25)">
            <circle cx="3" cy="3" r="1.65" fill="#ed7623" stroke="none" />
          </pattern>
          <path id={id + 'burst'} d="M59 194 5 116l103 19-29-82 81 49 7-79 53 60L271 7l21 84 95-68-21 87 95-24-55 83 68 22-87 38 70 77-90-15 18 66-75-34-14 68-53-53-59 54 1-64-102 43 43-77-109 10 73-69-77-14Z" />
        </defs>
        <use href={'#' + id + 'burst'} fill="#261e1a" transform="translate(2 6)" strokeWidth="4" />
        <use href={'#' + id + 'burst'} fill="#ffd23f" strokeWidth="4" />
        <use href={'#' + id + 'burst'} fill={`url(#${id})`} stroke="none" opacity=".67" />
        <path fill="#ffe98e" stroke="none" d="m141 215-44-46 81 10-41-57 62 27 12-56 36 50 58-50-4 59 73-31-40 69 79 3-76 30 45 41-73-13 21 50-69-34-33 58-13-55-71 28 26-52-84 19Z" />
        <g fill="#261e1a" strokeWidth="2">
          <path d="m116 31 31 39-37-33ZM89 42l43 36-49-31Zm331 186 43 8-2 5Zm-9 11 37 16-3 4ZM53 331l47-30-42 36ZM332 49l12-31 6 3Z" />
        </g>
        <g strokeWidth="3.2" fill="#fffdf6">
          <path d="M39 195q-1 18-17 20 15 1 17 19 1-18 17-19-15-2-17-20ZM385 301q-1 21-19 23 16 1 19 21 2-20 19-21-16-2-19-23Z" />
          {party && <path d="M408 35q0 14-13 16 12 2 13 16 2-14 14-16-13-2-14-16Z" fill="#ffd23f" />}
        </g>
      </svg>
      {party ? <Stage rage={3} look={complaint ? 'mad' : 'smug'} says={complaint} /> : <CoverNorm />}
      <span className="cover-tile" aria-hidden="true">{party ? 'H' : 'A'}</span>
      <span className="cover-tile" aria-hidden="true" data-lied="">{party ? 'O' : 'R'}</span>
      <span className="cover-tile" aria-hidden="true">{party ? 'T' : 'G'}</span>
    </div>
  )
}
