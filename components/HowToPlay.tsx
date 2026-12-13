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
            <li>Use Quickplay to find a waiting group, pick a public room or enter a friend’s code. Try Ranked 1v1 for fixed 2-life duels (15s clock, speeding up to 12s at Furious and 10s at Meltdown). Climb to Heated (1250+), Furious (1450+), and Meltdown (1700+) to unlock a Halo, Gold Tie, and Orbiting Sparks, and win 3+ Ranked matches in a row to light a fire streak on your name tag.</li>
            <li>Hosting a casual room? It starts private. Open Room settings in the lobby to change the rules or choose Public so anyone can join.</li>
            <li>Everyone shares one secret word. When Norm lands on you, enter a new five-letter word to pass him on.</li>
            <li>After two guesses, the star pins the earlier word with the most real greens. Yellows break ties. The newest guess has to wait for the next one.</li>
            <li>Play an angry word like WRATH to put the next player’s keys in ABC order (and reverse direction with 3+ players). Norm also pulls classic tricks like upside-down rows, backwards typing, ink spills, hidden key colors, and rare symbol fonts. In Ranked, higher Elo makes Norm pull tricks more often.</li>
            <li>You get 20 seconds by default. Run out of time and you lose a heart. Lose your last one and you’re out. Rejected guesses don’t reset the clock.</li>
            <li>Below the heart cap, earn 50 Heat per pass, 100 for an angry pass or 250 for a solve. Check Room settings for the Heat needed to earn a heart.</li>
            <li>Waiting or out? Throw something at Norm. The room gets one throw every three seconds.</li>
            <li>Once per round, drop your equipped trap (Duck trap by default, or swap it in Conrad&apos;s Legit Shop for Ink bomb, Cipher hex, or Time thief). Casual-only traps are disabled in Ranked.</li>
            <li>Solve the word to save everyone this round. The last player standing wins.</li>
          </ol>
        ) : <p>In Daily, every guess must be a five-letter word about anger, violence or conflict. Try IRATE, BRAWL or TAUNT. Off-theme guesses cost no tries. Practice accepts any five-letter word.</p>}
        <ul>
          <li><span className="tile" data-mark="hit">R</span> Right letter, right spot</li>
          <li><span className="tile" data-mark="near">A</span> Right letter, wrong spot</li>
          <li><span className="tile" data-mark="miss">G</span> Not in the word</li>
        </ul>
        <h3>Catch Norm lying</h3>
        <p>The first row is honest. After that, Norm fakes one color in the newest row. The next guess makes him fix it.</p>
        <ul>
          <li><span className="tile" data-mark="miss" data-lied="">E</span> Circled tiles show the corrected color.</li>
        </ul>
        {party ? <p>Keep an eye on Norm. When he gets angry enough, he’ll give you a clue.</p> : <>
          <p>Tap a tile in the dashed row to call Norm’s bluff. Your next valid guess reveals the truth. Catch him on row two or three to block his next typing trick. Either fake counts on Friday. A wrong call shakes the board but costs no points.</p>
          <p>Norm changes his tricks with the daily word at midnight UTC. His fake-outs never cost you extra guesses or points.</p>
          <h3>Word rarity</h3>
          <p>Each Daily guess gets a gem. Words heard less often in English subtitles earn rarer gems. Your score stays the same.</p>
          <div className="rarity-scale">
            {['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'].map(name =>
              <b key={name} data-rarity={name}>{name}</b>)}
          </div>
          <h3>Streak rewards</h3>
          <p>Turn on Save my stats in Settings to keep your Daily wins on this device. Win three days in a row for Lightning cuffs. In Hot Head, open Customize player to wear them and see the next unlock.</p>
          <h3>Heat &amp; Conrad&apos;s Legit Shop</h3>
          <p>A first-try win earns 600 Heat. Each extra guess knocks off 100. Every angry word adds 50, even on a miss. A real hint costs 50 if you win. Spend your earned Heat at Conrad&apos;s Legit Shop on 3D Hot Head gear, swappable traps, and Daily power-ups (Truth lens and Prank shield).</p>
          <h3>Weekly events</h3>
          <ul className="events">
            {EVENTS.map(({ name, rule }) => (
              <li key={name}><strong>{name}.</strong> {rule}</li>
            ))}
          </ul>
        </>}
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
