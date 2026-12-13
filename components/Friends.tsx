'use client'

import { useState } from 'react'
import type { friendBoard } from '@/lib/social'
import { wordNumber } from '@/lib/days'
import { api, usePrivateApi } from './usePrivateApi'
import { PlayLink } from './Account'
import { Mark } from './Menu'

type Board = Awaited<ReturnType<typeof friendBoard>>

export function Friends() {
  const { data, setData, refresh, error } = usePrivateApi<Board>('/api/friends')
  const [invite, setInvite] = useState('')
  const [code, setCode] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function act(type: 'join' | 'remove' | 'invite', value = '') {
    if (busy) return
    setBusy(true)
    setMessage('')
    try {
      if (type === 'invite') {
        const result = await api<{ code: string }>('/api/friends', { type })
        setInvite(result.code)
      } else {
        const board = await api<Board>('/api/friends', { type, value })
        setData(board)
        setCode('')
        setMessage(type === 'join' ? 'You’re friends!' : 'Friend removed.')
      }
    } catch (e) { setMessage((e as Error).message) }
    finally { setBusy(false) }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(invite)
      setMessage('Code copied. Send it to one friend.')
    } catch { setMessage('Select the code and copy it to send to a friend.') }
  }
  if (error) return <p role="alert">{error} <button onClick={refresh}>Retry</button></p>
  if (!data) return <p role="status">Checking scores…</p>
  return <>
    <section className="sheet">
      <div className="club-row">
        <h2>Daily #{wordNumber(data.day)}</h2>
        <button type="button" className="link" onClick={() => { setInvite(''); refresh() }}>Refresh</button>
      </div>
      {data.players.length === 1 ? <p>It’s you against Norm so far. Add a friend below.</p>
        : <p>{data.unlocked ? 'Wins rank first, then points. Resets at midnight UTC.' : 'Scores stay hidden until you finish today’s word while signed in.'}</p>}
      <table aria-label="Friends and Daily scores">
        <thead><tr><th>Player</th><th>Tries</th><th>Points</th></tr></thead>
        <tbody>{data.players.map(({ key, name, me, result }) =>
          <tr key={key} data-self={me || undefined}>
            <td>{me ? <>{name} (you)</> :
              <details>
                <summary>{name}</summary>
                <button className="link" disabled={busy} onClick={() => {
                  if (window.confirm('Remove ' + name + ' from both friend lists?')) act('remove', key)
                }}>Remove friend</button>
              </details>}
            </td>
            {result ? <><td>{result.won ? result.guesses + '/6' : 'Missed'}</td><td>{result.points}</td></>
              : <td colSpan={2}>{data.unlocked ? 'Waiting' : 'Hidden'}</td>}
          </tr>)}</tbody>
      </table>
    </section>
    {!data.unlocked && <PlayLink />}
    <section className="sheet">
      <h2>Invite a friend</h2>
      <p>Only share with someone you trust. The first player to enter your code joins your board and adds you to theirs.</p>
      {invite ? <>
        <div className="club-row">
          <output className="invite-code">{invite.match(/.{4}/g)?.join(' ')}</output>
          <button onClick={copy}>Copy</button>
        </div>
        <p className="fine">One use. Expires 24 hours after creation.</p>
      </> : <button disabled={busy} onClick={() => act('invite')}><Mark name="people" /> Get my code</button>}
      <form onSubmit={e => { e.preventDefault(); act('join', code) }}>
        <label htmlFor="invite">Have a friend’s code?</label>
        <div className="club-row">
          <input id="invite" autoComplete="off" placeholder="Friend code" spellCheck={false} value={code}
            onChange={e => setCode(e.target.value.replace(/[ -]/g, '').toUpperCase().slice(0, 12))} />
          <button className="primary" disabled={busy || code.length !== 12}>Add</button>
        </div>
      </form>
      <p role="status">{message}</p>
    </section>
  </>
}
