'use client'

import { useCallback, useEffect, useState } from 'react'

export async function api<T>(path: string, action?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    cache: 'no-store', signal,
    ...(action && { method: 'POST', body: JSON.stringify(action), headers: { 'Content-Type': 'application/json' } }),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Please try again.')
  return result
}

export function usePrivateApi<T>(path: string) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [revision, update] = useState(0)
  const refresh = useCallback(() => update(n => n + 1), [])
  useEffect(() => {
    const abort = new AbortController()
    setError('')
    setData(undefined)
    api<T>(path, undefined, abort.signal).then(value => {
      if (!abort.signal.aborted) setData(value)
    }).catch(e => {
      if (!abort.signal.aborted) setError(e.message)
    })
    return () => abort.abort()
  }, [path, revision])
  return { data, setData, refresh, error }
}
