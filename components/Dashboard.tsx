'use client'

import { useState } from 'react'
import type { accountOverview } from '@/lib/social'
import type { activitySummary } from '@/lib/activity'
import { usePrivateApi } from './usePrivateApi'
import { Mark } from './Menu'
import { WordPoster } from './WordPoster'

type Report = {
  accounts: Awaited<ReturnType<typeof accountOverview>>
  activity: Awaited<ReturnType<typeof activitySummary>> | null
  asOf: number
}

export function Dashboard() {
  const [draft, setDraft] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const { data, error, refresh } = usePrivateApi<Report>('/api/admin?word=' + encodeURIComponent(query) + '&page=' + page)
  if (error) return <p role="alert">{error} <button onClick={refresh}>Retry</button></p>
  if (!data) return <p role="status">Checking game stats…</p>
  const { accounts, activity, asOf } = data
  return <>
    <section className="sheet">
      <div className="club-row">
        <h2>Players</h2>
        <button onClick={refresh} className="link">Refresh</button>
      </div>
      <dl className="stat-strip">
        <div><dt>Accounts</dt><dd>{accounts.total.toLocaleString()}</dd></div>
        <div><dt>Hot Head online</dt><dd>{activity?.active?.toLocaleString() ?? '—'}</dd></div>
        <div><dt>Daily finishes</dt><dd>{activity?.dailyFinishersToday?.toLocaleString() ?? '—'}</dd></div>
      </dl>
      {activity
        ? <p className="fine">Hot Head counts connected seats. Daily finishes count once per IP address today (UTC). Refreshed {new Date(asOf).toLocaleTimeString()}.</p>
        : <p className="notice" role="status">Game activity and word counts are unavailable. You can still browse registered accounts.</p>}
    </section>
    {activity && <section className="sheet">
      <h2>Last 48 hours</h2>
      <table>
        <thead><tr><th>Mode</th><th>Starts</th><th>Guesses</th><th>Solves</th></tr></thead>
        <tbody>{([['Daily', activity.daily], ['Practice', activity.practice], ['Hot Head', activity.party]] as const).map(([name, stats]) => {
          return <tr key={name}><th>{name}</th><td>{stats.started}</td><td>{stats.guesses}</td>
            <td>{'solves' in stats ? stats.solves : stats.won}</td></tr>
        })}</tbody>
      </table>
      <p className="fine">{activity.daily.lost} Daily losses · {activity.practice.lost} practice losses. A solo game starts on the first guess. Hot Head counts match starts and solved rounds.</p>
    </section>}
    {activity && <section className="sheet">
      <h2>Word counts</h2>
      <p>Accepted guesses in all three modes over the last 48 hours. Check for Daily spoilers before sharing.</p>
      <form onSubmit={e => { e.preventDefault(); setQuery(draft.toLowerCase()) }}>
        <div className="club-row">
          <input aria-label="Five-letter word" placeholder="WRATH" maxLength={5} value={draft}
            onChange={e => setDraft(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase())} />
          <button className="primary" disabled={draft.length !== 5}>Count</button>
          {query && <button onClick={() => { setQuery(''); setDraft('') }} type="button">All</button>}
        </div>
      </form>
      {activity.words[0] ? <WordPoster key={activity.words[0].word} {...activity.words[0]} asOf={asOf} />
        : <p>No guesses yet.</p>}
      {!query && activity.words.length > 1 && <ol className="word-counts">
        {activity.words.map(({ word, count }) => <li key={word}>
          <button className="link" onClick={() => { setDraft(word.toUpperCase()); setQuery(word) }}>{word.toUpperCase()}</button>
          <b>{count.toLocaleString()}</b>
        </li>)}
      </ol>}
    </section>}
    <section className="sheet">
      <h2>Registered accounts</h2>
      <p className="fine">Newest first. Dailies count saved finishes since sign-up.</p>
      {accounts.total > 0 && <table>
        <thead><tr><th>Nickname</th><th>Joined (UTC)</th><th>Dailies</th></tr></thead>
        <tbody>{accounts.recent.map(({ name, created, played }, i) =>
          <tr key={i}><td>{name}</td><td>{new Date(created).toISOString().slice(0, 10)}</td><td>{played}</td></tr>)}</tbody>
      </table>}
      {accounts.total > 20 && <div className="club-row">
        <button disabled={page === 0} onClick={() => setPage(page - 1)}><Mark name="back" /> Newer</button>
        <button disabled={(page + 1) * 20 >= accounts.total} onClick={() => setPage(page + 1)}>Older <Mark name="arrow" /></button>
      </div>}
    </section>
  </>
}
