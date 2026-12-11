import { useRef } from 'react'
import { EVENTS } from '@/lib/events'

export function HowToPlay() {
  const dialog = useRef<HTMLDialogElement>(null)

  function open() {
    dialog.current?.showModal()
    // Otherwise the button at the bottom gets the focus, and a short screen opens scrolled down to it.
    dialog.current?.focus()
    dialog.current?.scrollTo(0, 0)
  }

  return (
    <>
      <button type="button" className="link" onClick={open}>
        Rules
      </button>
      <dialog ref={dialog} tabIndex={-1} aria-labelledby="how-to-play">
        <h2 id="how-to-play">How to play</h2>
        <p>Guess the angry word in six tries.</p>
        <ul>
          <li>
            <span className="tile" data-mark="hit">R</span> Right letter, right spot
          </li>
          <li>
            <span className="tile" data-mark="near">A</span> Right letter, wrong spot
          </li>
          <li>
            <span className="tile" data-mark="miss">G</span> Not in the word
          </li>
        </ul>
        <h3>The annoying part</h3>
        <p>
          After your first guess, your newest row always has one wrong color in it. When you guess again, Norm circles the
          fake one and fixes it.
        </p>
        <ul>
          <li>
            <span className="tile" data-mark="miss" data-lied="">E</span> This was fake, it's really gray
          </li>
        </ul>
        <p>If something weird happens, read the small print under what Norm says.</p>
        <h3>Fridays and weekends</h3>
        <ul className="events">
          {EVENTS.map(({ name, rule }) => (
            <li key={name}>
              <strong>{name}.</strong> {rule}
            </li>
          ))}
        </ul>
        <h3>Points</h3>
        <p>
          You get 600 for a first-try win, 500 if it takes two, and so on. Every angry word you guess is worth 50, even the
          wrong ones.
        </p>
        <form method="dialog">
          <button className="primary">Bet</button>
        </form>
      </dialog>
    </>
  )
}
