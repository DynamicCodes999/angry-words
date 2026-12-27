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
            <li>Everyone is trying to find the same angry word.</li>
            <li>On your turn, pass Norm with <b>any five-letter word</b> nobody has used this round.</li>
            <li>Run out of time and you lose a heart. The last player left wins.</li>
          </ol>
        ) : <>
          <p>Find the five-letter word in six tries. Every Daily guess has to fit the theme. Try a feeling like <b>IRATE</b> or a fight like <b>BRAWL</b>.</p>
          <p>In Daily, open <b>Word ideas</b> above the keyboard for examples. Rejected guesses cost nothing.</p>
        </>}
        <ul>
          <li><span className="tile" data-mark="hit">R</span> Right letter, right spot</li>
          <li><span className="tile" data-mark="near">A</span> Right letter, wrong spot</li>
          <li><span className="tile" data-mark="miss">G</span> No match or an extra copy</li>
        </ul>
        <h3>When Norm lies</h3>
        <p>{party
          ? <>The <b>Last</b> guess can have a fake color. After two guesses, <b>Best</b> shows the earlier guess with the most verified greens.</>
          : <>A dashed row means a color is wrong. Tap the tile you suspect before you guess again.</>}</p>
        <ul>
          <li><span className="tile" data-mark="miss" data-lied="">E</span> A red circle marks a corrected tile.</li>
        </ul>
        {party ? <>
          <details className="rule-extra">
            <summary>Rooms and turn times</summary>
            <p>Quickplay finds a public room. If it opens a new room and nobody joins in 10 seconds, bots fill in.</p>
            <p>New rooms are public. For a game with friends, choose Private in Room settings and save before sharing your code. The host can also set the map, timer and lives there.</p>
            <p>Casual turns start at 75 seconds by default. Rejected guesses leave the clock running.</p>
            <p>After the awards, everyone returns to the same lobby. The host can start another game.</p>
          </details>
          <details className="rule-extra">
            <summary>Angry words and fake colors</summary>
            <p>Pass with an angry word like WRATH to put the next player’s keys in alphabetical order. With three or more players, you can also reverse the passing order.</p>
            <p>The next guess reveals the true colors. Norm stops lying after five guesses in a round.</p>
          </details>
          <details className="rule-extra">
            <summary>Traps, clues and hearts</summary>
            <p>Use one trap per round. An angry word or a solve dodges the Duck trap.</p>
            <p>In Casual, use the map instead of a trap to flip a row, shake the keys or cover letters in ink. Knocked out? You get one extra shot at Revenge.</p>
            <p>Spend 75 Heat on a Casual clue or use a power-up.</p>
            <p>In Casual, earn 50 points per pass, 100 for an angry pass or 250 for a solve while below the heart cap.</p>
            <p>From round 3 on, when only two players remain, hearts stop refilling. Solve the word to take a heart from your opponent.</p>
          </details>
          <details className="rule-extra">
            <summary>Ranked 1v1</summary>
            <p>Best of three. You each get two hearts and no refills. A solve costs your opponent a heart. The clock starts at 30 seconds and drops to 25, 20 and 15 as ratings climb.</p>
            <p>Stay together for a private Casual rematch, or leave to find another Ranked opponent.</p>
            <p>Unlock the Halo at 1250 Elo, Gold Tie at 1450 and Orbiting Sparks at 1700. Win three in a row to light up your name tag.</p>
          </details>
        </> : <>
          <details className="rule-extra">
            <summary>Calling a bluff</summary>
            <p>Your next valid guess reveals the truth. Catch Norm on row two or three to block his next typing trick. A wrong call costs nothing.</p>
            <p>
              <a href="/faq#spot-the-lie" target="_blank" rel="noreferrer">
                Practice spotting a lie<span className="sr-only"> (opens in a new tab)</span>
              </a> without using a guess.
            </p>
            <p>Keep typing through his tricks. You’ll see all five letters before you submit. Rage quit has a 50% chance of ending the game.</p>
          </details>
          <details className="rule-extra">
            <summary>Daily and Practice</summary>
            <p>Daily changes at midnight UTC. Everyone gets the same word and the same five tricks. Practice accepts any five-letter word in the dictionary and leaves your streak alone.</p>
          </details>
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
