# Angry Words

![Norm with his head on fire, next to the word WRATH](app/opengraph-image.png)

A five-letter word game like Wordle, except every answer is an angry word and the game lies to you. After your first guess, one tile in your newest row always shows the wrong color. Your next guess circles it in red and shows the real color, so every row above the newest one can be trusted. Norm, the guy at the top, pulls a prank on most guesses and gets angrier with every miss until the page catches fire. Whatever he does, the small print under his speech bubble says what really happened.

Everyone gets the same word each day, and a new one comes out at midnight UTC. Fridays and weekends have their own rules:

| Day | Event |
| --- | --- |
| Friday | Petty Friday. Two tiles lie in every row instead of one. Winning pays 200 extra points. |
| Saturday | Double Points Saturday. Every point counts twice. |
| Sunday | No Lies Sunday. Every color is real, but the pranks still happen. |

When you finish the daily word you see your streak, a countdown to the next word, and today's leaderboard: how many guesses everyone else needed, and how many players you beat.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. Run the tests with `npm test` (Node 22.18 or newer).

In development the leaderboard keeps its counts in memory, so it resets when the server restarts.

## Put it on Vercel

1. Import this repository at https://vercel.com/new.
2. Add an environment variable named `SESSION_SECRET`. Make a value with `openssl rand -hex 32`. The site refuses to run without it.
3. Deploy.

Changing `SESSION_SECRET` later resets games in progress and reshuffles the daily words.

## Turn on the leaderboard

The leaderboard needs somewhere to keep counts, and it uses Upstash Redis, which has a free plan. In your Vercel project, open Storage, add Upstash for Redis, and connect it to the project. That adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` variables. Redeploy, and the leaderboard appears on the results card. Without them the live site simply leaves it out.

If you make the database on upstash.com yourself, set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` instead.

The leaderboard stores no names or IP addresses. It keeps seven numbers per day (wins in one to six guesses, and losses). To count each player once, it also keeps a hash of each IP address for two days. Players behind the same IP address, like a school network, count as one.

## Turn on ads

The four ad slots show as grey "Ad space" boxes while you develop and stay hidden on the live site until you have an AdSense account. Once you do, add the AdSense variables in `.env.example` to Vercel and redeploy. `NEXT_PUBLIC_ADSENSE_CLIENT` is your `ca-pub-...` ID and the other four are ad unit IDs. `/ads.txt` is created for you.

| Slot | Desktop | Phone |
| --- | --- | --- |
| Top and bottom | 728 × 90 | 320 × 50 |
| Left and right | 160 × 600 | hidden |

AdSense also wants a privacy policy page, and a consent banner for visitors in Europe. Neither is built yet.

## Change the game

| To change | Edit |
| --- | --- |
| Words and clues | `lib/words.ts` |
| How often it lies (`LIES_PER_ROW`), and scoring | `lib/game.ts` |
| The Friday and weekend events | `lib/events.ts` |
| What Norm says, and the pranks' wording | `lib/copy.ts` |
| Which pranks and fake-outs there are | `lib/tricks.ts` |
| What Norm looks like | `components/Norm.tsx` |
| Colors and layout | `app/globals.css` |

## How it stays fair

The answer never reaches the browser until the game is over. The game itself lives in an encrypted cookie that the player can carry but can't read or change, and every guess is checked on the server. The leaderboard is only updated by the server when a daily game ends, so nobody can post a score to it.

## Credits

The list of words you're allowed to guess comes from the [word-list](https://github.com/sindresorhus/word-list) package by Sindre Sorhus, under the MIT license. The fonts are Shantell Sans and Libre Franklin from Google Fonts.

## License

MIT. See [LICENSE](LICENSE).
