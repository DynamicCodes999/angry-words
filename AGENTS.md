<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

## Shared agent rules (all repositories)

These apply on top of the project rules above; where they conflict, the project rules above win.

### Work as a swarm: use subagents and parallel agents by default

The owner of this repository wants multiple agents used on every non-trivial task. This file is that standing request, so you do not need to ask before spawning subagents.

- **Fan out to research first.** Before changing code, send several subagents in parallel to explore different areas: for example one maps the pages and routes, one reads the data and API layer, one finds existing components and utilities to reuse, one checks tests, config and build scripts. Collect their findings, then plan.
- **Split the build into independent pieces.** When a task has parts that do not touch the same files, give each part its own subagent and run them at the same time. Two agents never edit the same file at once: sequence overlapping work, or give each agent its own git worktree.
- **Always run a review swarm.** After implementing, run at least two independent review agents in parallel: one for correctness and bugs, one for security and privacy, plus one for UI, accessibility and responsiveness whenever the front end changed. Fix what they confirm, then review again if the fixes were large.
- **Test in parallel.** One agent runs the build, type check, lint and tests while another checks the change working for real (browser, simulator or CLI) and captures screenshots.
- **Brief every subagent fully.** A subagent starts with no context: give it the goal, the exact files or area, the rules from this file, and what done looks like. Ask for a short report of findings, not file dumps.
- **The lead agent owns the result.** Subagents report back; the lead agent checks their work, resolves conflicts between them, verifies the final state and reports to the owner. Never pass on a subagent's claim without checking it.
- **Scale the swarm to the job.**
  - One-line fix or question: no swarm needed.
  - Anything touching more than one file or area: at least 2 to 3 parallel agents.
  - Features, redesigns, migrations, audits and debugging hunts: a full swarm of 5 or more agents across research, build, review and test.

If your tool has no subagents, run the same phases yourself in order: research every area, build in independent pieces, review as a separate pass, then test.

### Working rules

1. **Understand before you change.** Read the relevant code, the README and the existing conventions first. Match the existing stack, style, naming and patterns; reuse existing components and utilities before writing new ones.
2. **Keep changes focused.** Do only what the task needs. Do not refactor unrelated code or add a dependency without a clear reason, and say why in your summary.
3. **Protect secrets.** Never commit, print or paste API keys, tokens, passwords or `.env` contents. New secrets go in environment variables, with a placeholder in `.env.example`.
4. **Git safety.** Prefer a feature branch for new work. Do not commit, push, merge, deploy or force-push unless the owner asks. Never rewrite history on shared branches.
5. **Never delete without asking.** Ask before deleting files, data, branches or database records.
6. **Verify before you say done.** The build passes, types and lint are clean, tests pass, and the change was seen working (with a screenshot for UI work). Report what you verified and what you could not.
7. **Report honestly.** If something failed, was skipped or is uncertain, say so plainly.
8. **Ask only when it is the owner's call.** Pricing, brand, customer-facing wording that is unclear, or anything costly or irreversible: ask. Otherwise pick the sensible default and note it.

## This project

Angry Words is a daily five-letter word game about anger in which Norm, the host, makes one tile per row lie and pulls tricks on the player. It also has Hot Head, a 2 to 8 player party mode. `README.md` describes every rule in detail.

- **Stack:** Next.js 16 (App Router), React 19, TypeScript, plain CSS (`app/globals.css`, `app/menu.css`, `app/party/table.css`), three.js for the 3D scenes, optional Upstash Redis. npm with `package-lock.json`.
- **Commands:** `npm run dev`, `npm run build`, `npm run start`, `npm test` (Node's built-in test runner over `test/*.test.ts`, run with `--conditions=react-server`). There is no lint or typecheck script.
- **Key folders:**
  - `app/`: pages, the `api/play`, `api/leaderboard` and `api/party` routes, and `party/` for Hot Head.
  - `components/`: React UI plus the three.js scene modules (`world.ts`, `normModel.ts`, `playerModel.ts`, `rooftop.ts` and others).
  - `lib/`: game rules, tricks, word lists, dictionary, sessions, leaderboard, party and Redis.
  - `test/`: Node tests that import straight from `lib/`.
- **Gotchas:**
  - Imports use explicit `.ts` extensions so the tests run in Node without a build step. Keep that style.
  - Server modules in `lib/` import `server-only`. `npm test` passes `--conditions=react-server` so they still load in Node.
  - `proxy.ts` sets a per-request Content Security Policy with a nonce, passed on as `x-nonce` and read in `app/layout.tsx`. New inline scripts (and inline styles in production without ads) need that nonce or the CSP blocks them.
  - `SESSION_SECRET` (32+ characters) is required in production; development falls back to a built-in value. Without Upstash Redis env vars, Hot Head still runs in development but is off in production. See `.env.example`.
  - The daily word and its tricks change at midnight UTC.
  - `.claude/`, `exports/` and `.env*` (except `.env.example`) are gitignored.
