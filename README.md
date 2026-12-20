# Angry Words

![Norm with his head on fire, next to the word WRATH](app/opengraph-image.png)

Angry Words has 1,000 five-letter answers about anger, violence and conflict, plus nearly 1,000 extra themed guesses (including everyday cuss words). Each answer has its own clue. Norm’s job is to make you as mad as the word.

See the [Vercel and AdSense launch guide](LAUNCH.md) for setup, placement testing and the notes on the video.

## Privacy

Open the **Settings** gear in either game to change what this browser saves. The current puzzle, room seat and this tab’s goal progress use game storage by default. Local stats and Hot Head profiles are opt-in. Signing in separately saves Daily results to your account. Use the speaker toggle in the header or menu to mute the built-in Web Audio cartoon sound effects (kept per tab in session storage). The [privacy page](app/privacy/page.tsx) explains how the game uses cookies, room data and the leaderboard. For the public contact fields and optional ad controls see [launch setup](LAUNCH.md#3-set-up-privacy).

## Accounts, friends and game stats

See [Firebase, Neon, Stripe and admin setup](ACCOUNTS.md). Guest games work without an account. Firebase verifies Google sign-in, Neon keeps account history and friendships, and Upstash runs Hot Head and aggregate counts. Reminders, additional analytics and $5 ad removal each have separate controls. See [post ideas](social/IDEAS.md) and the [Instagram avatar](social/norm-instagram.png).

## How to play

You have six tries. In Daily, every guess has to fit the theme. Try WRATH, BRAWL or TAUNT. If a real word misses the theme, Norm suggests an unused example, favoring a one-letter edit. Suggestions never use the secret answer or tile colors. Rejections cost no tries. Type to replace it or use Backspace to fix a letter. Practice accepts any five-letter word in the dictionary.

**Word ideas** offers six examples from three groups each day. Pick an opener to fill the first row, edit it if you like, then press Enter. Later examples are read-only. They skip guesses you already made and never use the answer or your tile colors to choose words.

Each Daily guess gets a rarity gem based on its spelling's frequency in English subtitles. Common, Uncommon, Rare and Epic begin at 3, 0.5, 0.1 and 0.01 occurrences per million words respectively. Legendary covers the rest, including words missing from the sample. This is an estimate of everyday usage. Rarity does not affect points or reveal any player activity.

The frequency bands in `lib/frequency.ts` are adapted from [Hermit Dave’s FrequencyWords](https://github.com/hermitdave/FrequencyWords) using [OpenSubtitles 2018 via OPUS](https://opus.nlpl.eu/datasets/OpenSubtitles/v2018). The data and derived bands are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). After changing dictionary order or membership, regenerate the lookup with `node --conditions=react-server scripts/generate-frequency.ts`.

Turn on **Save local stats & shop** to earn Hot Head accessories at best Daily win streaks of 3, 5, 7, 14, 30 and 60 days. Open **Locker** in Hot Head to preview or equip one. Missing a day keeps earned items available. Clearing saved stats resets the unlocks. Only the selected look is shared with a room. Unlocks use the local best streak and are not verified by a server.

The tiles change color after each guess.

- Green: right letter in the right spot.
- Yellow: the letter is in the word, but in a different spot.
- Gray: the letter isn't in the word.

## The lie

On most days, after your first guess, one tile in your newest row shows the wrong color. When you guess again, that tile gets circled in red and flips to its real color. Every row above your newest one can be trusted.

Tap a tile in the dashed row to call Norm's bluff. Tap again to clear your pick or choose another tile. Your next accepted guess reveals whether you caught him. Catch a lie on row two or three and Norm does a somersault and loses his next typing trick. Miss and he bounces your tiles. On Friday either lie counts. On Sunday all tiles are honest. The optional tally appears in results and shared text, lasts until you refresh or start a new puzzle, and leaves points and streaks alone.

## Norm

Norm is the guy at the top of the screen. He gets angrier with every guess you miss. First he goes red, then steam comes out of his ears, then his head catches fire, and the fire climbs up the page behind the board.

At midnight UTC, everyone gets the same new word and trick schedule. Reloading keeps the schedule. Practice uses a fresh draw for each puzzle.

Norm also changes personality at midnight UTC. Daily and Practice share his mood for the day. All six personalities appear once per shuffled six-day block, with no repeats on consecutive days. His expressions and comments respond to the colors you can see, including fake greens. His mood leaves the rules, score and guess timing alone.

The first guess is safe. Guesses two through six each get a different trick. Norm can tip the board, zip a word in from both ends, put his mustache on the vowels or stamp each letter NOPE. The symbols prank changes the key labels but keeps QWERTY positions. A full word always reads normally before submission. If he steals a letter, type it again. If he tries to autocorrect, your word comes back and waits for Enter.

The opening type and the two turns for fake-outs change each day. No typing trick or fake-out repeats from either of the previous two Dailies. Counting from puzzle #1, each five-day block uses all 20 regular tricks, each four-day block uses all eight fake-outs, and one puzzle per ten-day block gets symbols.

On two of turns three through five, Norm can bluff after a miss. He might fake a win, hide the board, write you up for shouting in all caps or claim he counted your guess twice. Your saved guesses and points stay safe.

- The final guess can go straight through, get a second opinion from Norm or get stuck on his fake progress bar.
- When you win, he might congratulate you, demand a recount or briefly turn the winning row gray. Every color stays real on Sunday.
- The first hint is a different useless tip each day. Ask again for a real one.
- Rage quit has a 50% chance of forfeiting the round immediately. Otherwise the board shakes and you keep playing.
- After a loss, you can go straight into Practice or start the next practice word.
- If you take too long, he nags you.

Whatever Norm says, the small print under his speech bubble tells you what really happened.

## Points

A win on your first guess is worth 600 points, and each extra guess is worth 100 less, down to 100 on your sixth. Every guess that is itself an angry word earns 50 more, even if it's wrong. Using the real hint costs 50 if you win.

Open **Goals** above the keyboard for today’s event rules and two ways to earn extra Heat in Daily or Practice. Finished goals are replaced for your next round. Open **Heat breakdown** on the results screen to see which goals you finished and how your score adds up. Goal bonuses go to your shop wallet. The Daily leaderboard compares guess counts.

## The daily word

Everyone gets the same word each day, and a new one comes out at midnight UTC. When you finish it you see your streak, a countdown to the next word, and today's leaderboard, which shows how many guesses everyone needed and what share of players you beat. After that you can keep playing practice words, which don't touch your streak.

Once 10 eligible games finish, the leaderboard compares your guesses with other completed Daily games. English rarity still comes from word frequency. The new percentage measures how many finished boards used that word at least once. The server checks each bluff call when the row is revealed. Catching one lie on every bluff row counts as perfect, even on Friday. This comparison needs 10 games with bluffs and stays hidden on days without them.

Only a finished Daily board can request its own word counts. The leaderboard counts one finish per IP address per UTC day, so shared connections can undercount players. Practice and forfeits are excluded. Redis keeps the daily address hash for two days, anonymous word and bluff totals for up to two days, and win and loss totals for 30 days.

Weekly events change the rules:

| Day | What changes |
| --- | --- |
| Wild Wednesday | One secret letter stays gray on every non-winning guess, even if it is in the word. Each player rolls their own and sees it after the game ends. |
| Petty Friday | Two tiles lie in every row instead of one. Winning pays 200 extra points. |
| Double Points Saturday | Every point counts twice. |
| No Lies Sunday | Every color is real. Norm still pulls his other tricks. |

## Hot Head

Hot Head is the party mode, for 2 to 8 people on their own phones or computers. **Create room** opens a public lobby. Anyone can join from the room list or Quickplay. The listing shows the host’s nickname, player count and rules. For a game with friends, open **Room settings** in the lobby, choose **Private** and save. Share the link or four-letter code to invite them.

Only the host can change the rules or visibility, and only in the lobby. Other players can check the rules there. Switching to private keeps existing seats and invite codes valid.

Anyone can pick a listed room or choose **Quickplay** to join a waiting group. Quickplay prefers fuller rooms and skips nickname clashes. If it starts a new Casual room and nobody joins within ten seconds, bots fill in. The list refreshes every ten seconds and includes up to 32 recent open lobbies. Full rooms, active matches and rooms without a host connection for a minute drop out of discovery.

**Play vs. Bots** starts a casual game right away. Bots stick to ordinary passes for the first three guesses each round, or one guess per active player in larger rooms. After that they can solve or send a hot pass. They remember useful letters from the two most recent confirmed guesses and skip words already played. Bots usually take four to six seconds to type, sometimes backspace and can run out of time as Norm heats up. Their clock tops out at eight seconds. Human turns still use the room clock. Ranked matches are always between people.

Rooms rotate through Rooftop, Volcano and Boardroom each round, starting with the map shown in the lobby. Rematches continue the rotation. Casual hosts can pin a map in **Room settings**. The camera stays behind your character. The other players line the edges in passing order. The server checks nicknames for common profanity when players create or join a room. With **Remember my player** enabled, only an accepted nickname gets saved.

Choose **Locker** beside your name or in the lobby to try eight styles, six skin tones and eight jersey colors. You can turn around in the preview. Turn on **Remember my player** in Settings to keep your pick on this device. Without it, your custom look lasts for this visit. If you skip customization, the room assigns an available style. Looks lock when play starts.

Phones use smaller textures and pause the scene while the wardrobe is open. If WebGL2 is unavailable or the graphics context drops, the game draws the same 3D models through Canvas 2D at a lower frame rate. The player keeps their seat and can still rotate the preview. Portrait lobbies zoom in while waiting for the first friend.

- Everyone shares one board and one secret angry word.
- Whoever has Norm can pass him with any five-letter word in the dictionary that nobody has tried this round. The whole room sees each letter as it's typed.
- An angry guess that misses sends a hot pass. The next player’s on-screen keyboard switches to ABC order for one turn. With three or more players left, Norm also reverses direction.
- Casual turns last 75 seconds by default. Hosts can set them to 8, 10, 15, 20, 30, 45, 60 or 75 seconds. The clock resets on a pass, a new round or a handoff when the holder leaves. Heat builds across the round, independently of the clock. If Norm blows up while you have him, you lose one heart. At zero you’re out.
- Hosts choose 2–8 seats and 1–5 starting lives. The default is one life with a one-heart cap. Raise the cap to let players earn hearts. Below the cap, a pass earns 50 points, an angry pass 100 and a solve 250. A heart costs 600 by default. Extra points carry over until the cap.
- In Casual, a solve normally ends the round with everyone safe. From round 3 on, when two players remain, heart points stop and a solve takes one heart from the opponent. A timeout still costs the holder one heart. Ranked uses these rules from the first round, so a 1v1 always ends within three rounds.
- Tiles still lie, one per row after the first. Once Norm is mad enough, he lets the meaning slip.
- He also fakes blowing up, sometimes turns around and goes the other way, and now and then drops your keyboard into ABC order.
- After the second guess, the star pins the best earlier guess above the scrolling history. Only corrected rows count. The most greens wins, then the most yellows, then the earliest guess. Each new word starts fresh.
- While you wait or after you're out, you can throw a tomato, cream pie or rubber duck at Norm. The room shares a three-second cooldown.
- Each player can use one trap per round. With the **Duck trap**, the next ordinary pass still counts, but Norm bounces back to the same player with a fresh turn and upside-down letter keys. The keys stay in their usual positions. Play an angry word or solve the puzzle to dodge the trap.
- In Casual you can use the map in place of your trap for the word. Rooftop steam flips the row, a Volcano eruption shakes the keys and a Boardroom paper jam inks the letters. Filling the fifth tile clears the effect. Knocked-out players get one extra **Revenge** map action per match.
- The scenery builds in intensity as players pass Norm, finish rounds and get knocked out. Two players on their last hearts trigger the final duel. In rooms that start with two players, this happens after at least two passes.
- Between rounds, the countdown names the next player. The last one standing wins. The scoreboard shows the last word, passes, solves and awards based on how you played.
- After 20 seconds the same room returns to the lobby. Players keep their seats, outfits and bots. The host can return the room early in Casual. A Ranked match settles before the room becomes a private Casual lobby. Leave to find a new Ranked opponent. The host starts the next game.
