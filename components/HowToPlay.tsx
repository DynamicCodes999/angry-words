import { useRef } from 'react'
import { Mark } from './Menu'
import { EVENTS } from '@/lib/events'

export function HowToPlay({ menu = false, party = false }: { menu?: boolean; party?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)

  function open() {
    dialog.current?.showModal()
    // Otherwise the button at the bottom gets the focus, and a short screen opens scrolled down to it.
    dialog.current?.focus()
    dialog.current?.scrollTo(0, 0)
  }

  return (
    <>
      <button type="button" className={menu ? 'daily-return how-to-play-btn' : 'link'} onClick={open} aria-label={menu ? undefined : 'Rules'}>
        <Mark name="help" />{menu && ' How to play'}
      </button>
      <dialog ref={dialog} tabIndex={-1} aria-labelledby="how-to-play">
        <button type="button" className="link close" aria-label="Close rules" onClick={() => dialog.current?.close()}><Mark name="close" /></button>
        <h2 id="how-to-play">{party ? 'How Hot Head works' : 'How to play'}</h2>
        {party ? (
          <ol className="rules">
            <li>Quickplay finds a public room. If nobody joins your new Casual room in 10 seconds, bots fill in.</li>
            <li>For a private game, create a room and share its code. The host can change the clock, lives and visibility inside the lobby.</li>
            <li>Type a new five-letter word to pass Norm. Casual turns start at 75 seconds by default. Invalid guesses don’t reset the clock.</li>
            <li>An angry word like WRATH scrambles the next player’s keys and reverses direction with three or more players.</li>
            <li>Watch Best for the strongest verified guess. Last can still have a fake tile. Your own guesses stay on your board.</li>
            <li>Run out of time and you lose a heart. Lose the last one and you’re out. The last player standing wins.</li>
          </ol>
        ) : <>
          <p>Guess the five-letter word in six tries. Think about a feeling (IRATE), a fight (BRAWL) or an insult (TAUNT).</p>
          <p>Stuck? Open <b>Word ideas</b> above the keyboard. Pick an opener, then press Enter to play it. Rejected words cost no tries.</p>
          <p>Practice accepts any five-letter dictionary word. Daily only accepts words about anger or conflict.</p>
        </>}
        <ul>
          <li><span className="tile" data-mark="hit">R</span> Right letter, right spot</li>
          <li><span className="tile" data-mark="near">A</span> Right letter, wrong spot</li>
          <li><span className="tile" data-mark="miss">G</span> Not in the word</li>
        </ul>
        <h3>Catch Norm lying</h3>
        <p>Watch the dashed row. Norm fakes a tile color until your next guess reveals the truth.</p>
        <ul>
          <li><span className="tile" data-mark="miss" data-lied="">E</span> Circled tiles show the corrected color.</li>
        </ul>
        {party ? <>
          <p>Norm stops lying after five guesses in a round.</p>
          <details className="rule-extra">
            <summary>Traps, clues and hearts</summary>
            <p>Throw a trap at another player once per round. An angry word or a solve dodges the Duck trap. In Casual, spend 75 Heat on a clue or use a power-up.</p>
            <p>Below the heart cap, earn 50 points per pass, 100 for an angry word or 250 for a solve. A solve ends the Casual round.</p>
          </details>
          <details className="rule-extra">
            <summary>Ranked 1v1</summary>
            <p>Best of three. A solve costs your opponent a heart. The clock starts at 30 seconds and drops to 25, 20 and 15 as ratings climb.</p>
            <p>Unlock the Halo at 1250 Elo, Gold Tie at 1450 and Orbiting Sparks at 1700. Win three in a row to light up your name tag.</p>
          </details>
        </> : <>
          <p>Tap a tile in the dashed row to call Norm’s bluff. Your next valid guess reveals the truth. Catch him on row two or three to block his next typing trick. Friday has two fakes. Sunday has none. A wrong call shakes the board but costs no points.</p>
          <p>Norm leaves your first guess alone. If he scrambles the keys or hides your letters, keep typing. You’ll see your word before you send it. His fake-outs never cost a guess or Heat.</p>
          <p>At midnight UTC, everyone gets a new word and five different tricks. Each trick gets at least two days off.</p>
          <p>Rage quit has a 50% chance of ending your game immediately.</p>
          <details className="rule-extra">
            <summary>Word rarity</summary>
            <p>Each Daily guess gets a gem. Words heard less often in English subtitles earn rarer gems. Your score stays the same.</p>
            <div className="rarity-scale">
              {['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'].map(name =>
                <b key={name} data-rarity={name}>{name}</b>)}
            </div>
          </details>
          <details className="rule-extra">
            <summary>Streak rewards and Heat</summary>
            <p>Turn on <b>Save local stats &amp; shop</b> in Settings to keep your Daily wins here. Win three days in a row for Lightning cuffs. Open the Locker to wear them and see the next unlock.</p>
            <p>A win earns 600 Heat on the first try, then 100 less per extra guess. Angry guesses earn 50 each. A real hint costs 50 if you win. Complete goals in Daily or Practice for more Heat. Spend it in the Shop on gear, traps and power-ups.</p>
          </details>
          <details className="rule-extra">
            <summary>Weekly events</summary>
            <ul className="events">
              {EVENTS.map(({ name, rule }) => (
                <li key={name}><strong>{name}.</strong> {rule}</li>
              ))}
            </ul>
          </details>
        </>}
        <p>
          <a href={party ? '/hot-head-guide' : '/five-letter-angry-words'} target="_blank" rel="noreferrer">
            {party ? 'Hot Head rules and strategy' : 'Find a five-letter angry word'}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </p>
        <form method="dialog"><button className="primary">Got it</button></form>
        {!party && <details className="about">
          <summary>Where this came from</summary>
          <p>
            My father came up with this idea when Wordle first came out. He turned it into a game that tries to make you
            rage, where every answer is an angry word.
          </p>
          <p>
            Word rarity uses counts adapted from <a href="https://github.com/hermitdave/FrequencyWords" rel="noreferrer">FrequencyWords by Hermit Dave</a>, based on <a href="https://opus.nlpl.eu/datasets/OpenSubtitles/v2018" rel="noreferrer">OpenSubtitles 2018</a>. The frequency data and adapted bands are licensed under <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer">CC BY-SA 4.0</a>.
          </p>
        </details>}
      </dialog>
    </>
  )
}
