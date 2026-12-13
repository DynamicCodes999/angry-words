# Angry Words

![Norm with his head on fire, next to the word WRATH](app/opengraph-image.png)

Angry Words has 1,000 five-letter answers about anger, violence and conflict. Each word has its own clue. Norm’s job is to make you as mad as the word.

See the [Vercel and AdSense launch guide](LAUNCH.md) for setup, placement testing and the notes on the video.

## Privacy

Open the **Settings** gear in either game to change what this browser saves. Only the current puzzle and room seat use essential game storage by default. Local stats and Hot Head profiles are opt-in. Signing in separately saves Daily results to your account. The [privacy page](app/privacy/page.tsx) explains how the game uses cookies, room data and the leaderboard. For the public contact fields and optional ad controls see [launch setup](LAUNCH.md#3-set-up-privacy).

## Accounts, friends and game stats

See [Firebase, Neon, Stripe and admin setup](ACCOUNTS.md). Guest games work without an account. Firebase verifies Google sign-in, Neon keeps account history and friendships, and Upstash runs Hot Head and aggregate counts. Reminders, additional analytics and $5 ad removal each have separate controls. See [post ideas](social/IDEAS.md) and the [Instagram avatar](social/norm-instagram.png).

## How to play

You have six tries. In Daily, every guess has to fit the theme. Try WRATH, BRAWL or TAUNT. If Norm rejects a word, you keep the try. Type to replace it or use Backspace to fix a letter. Practice accepts any five-letter word in the dictionary.

Each Daily guess gets a rarity gem based on its spelling's frequency in English subtitles. Common, Uncommon, Rare and Epic begin at 3, 0.5, 0.1 and 0.01 occurrences per million words respectively. Legendary covers the rest, including words missing from the sample. This is an estimate of everyday usage. Rarity does not affect points or reveal any player activity.

The frequency bands in `lib/frequency.ts` are adapted from [Hermit Dave’s FrequencyWords](https://github.com/hermitdave/FrequencyWords) using [OpenSubtitles 2018 via OPUS](https://opus.nlpl.eu/datasets/OpenSubtitles/v2018). The data and derived bands are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). After changing dictionary order or membership, regenerate the lookup with `node --conditions=react-server scripts/generate-frequency.ts`.

Turn on **Save my stats** to earn Hot Head accessories at best Daily win streaks of 3, 5, 7, 14, 30 and 60 days. Open **Customize player** in Hot Head to preview or equip one. Missing a day keeps earned items available. Clearing saved stats resets the unlocks. Only the selected look is shared with a room. Unlocks use the local best streak and are not verified by a server.

The tiles change color after each guess.

- Green: right letter in the right spot.
- Yellow: the letter is in the word, but in a different spot.
- Gray: the letter isn't in the word.

## The lie

On most days, after your first guess, one tile in your newest row shows the wrong color. When you guess again, that tile gets circled in red and flips to its real color. Every row above your newest one can be trusted.

Tap a tile in the dashed row to call Norm's bluff. Tap again to clear your pick or choose another tile. The next accepted guess reveals whether you caught him. On Friday either lie counts. On Sunday all tiles are honest. The optional tally appears in results and shared text, lasts until you refresh or start a new puzzle, and leaves points and streaks alone.

## Norm

Norm is the guy at the top of the screen. He gets angrier with every guess you miss. First he goes red, then steam comes out of his ears, then his head catches fire, and the fire climbs up the page behind the board.

At midnight UTC, everyone gets the same new word and the same new set of tricks. Consecutive days share no typing tricks or fake-outs. Reloading keeps the schedule. Each practice round gets its own draw.

The first guess is safe. While you type guesses two through five, Norm might flip the board, rearrange the keys, steal a letter, start a fake timer or briefly autocorrect your word to RELAX. He can also make a row read backwards, spill ink on it, hide keyboard colors, echo the last letter or move the row to the bottom of the board.

On two of the middle turns, a miss can prompt a fake win, loss, erased board, score deduction, extra guess or resignation. Norm comes clean in a couple of seconds. Your saved guesses and points are safe.

- The final guess can go straight through, get a second opinion from Norm or get stuck on his fake progress bar.
- When you win, he might congratulate you, demand a recount or briefly turn the winning row gray. Every color stays real on Sunday.
- The first hint is a different useless tip each day. Ask again for a real one.
- The Rage quit button doesn't do anything. It just counts how many times you pressed it.
- If you lose, you have to say sorry to Norm before you can play again.
- If you take too long, he nags you.

Whatever Norm says, the small print under his speech bubble tells you what really happened.

## Points

A win on your first guess is worth 600 points, and each extra guess is worth 100 less, down to 100 on your sixth. Every guess that is itself an angry word earns 50 more, even if it's wrong. Using the real hint costs 50 if you win.

## The daily word

Everyone gets the same word each day, and a new one comes out at midnight UTC. When you finish it you see your streak, a countdown to the next word, and today's leaderboard, which shows how many guesses everyone needed and what share of players you beat. After that you can keep playing practice words, which don't touch your streak.

Fridays and weekends change the rules:

| Day | What changes |
| --- | --- |
| Petty Friday | Two tiles lie in every row instead of one. Winning pays 200 extra points. |
| Double Points Saturday | Every point counts twice. |
| No Lies Sunday | Every color is real. Norm still pulls his other tricks. |

## Hot Head

Hot Head is the party mode, for 2 to 8 people on their own phones or computers. One person starts a room and sends the others the link or the four-letter room code. You see the rooftop from behind your own character. The other players line the edges in passing order. The server checks nicknames for common profanity when players create or join a room. With **Remember my player** enabled, only an accepted nickname gets saved.

Choose **Customize player** beside your name or in the lobby to try eight styles, six skin tones and eight jersey colors. You can turn around in the preview. Turn on **Remember my player** in Settings to keep your pick on this device. If you skip it, the room assigns an available style. Looks lock when play starts.

- Everyone shares one board and one secret angry word.
- Whoever has Norm can pass him with any five-letter word in the dictionary that nobody has tried this round. The whole room sees each letter as it's typed.
- An angry guess that misses sends a hot pass. The next player’s on-screen keyboard switches to ABC order for one turn. With three or more players left, Norm also reverses direction.
- Every turn gives the holder 20 seconds. The clock resets on a pass, a new round or a handoff when the holder leaves. Heat builds across the round, independently of the clock. If Norm blows up while you have him, you're out.
- If someone guesses the secret word, nobody goes out that round.
- Tiles still lie, one per row after the first. Once Norm is mad enough, he lets the meaning slip.
- He also fakes blowing up, sometimes turns around and goes the other way, and now and then drops your keyboard into ABC order.
- While you wait or after you're out, you can throw a tomato, cream pie or rubber duck at Norm. The room gets one throw every three seconds. Throws leave the fuse and board alone.
- Between rounds, the countdown names the next player. The last one standing wins. The scoreboard shows passes and solves for the whole match.
