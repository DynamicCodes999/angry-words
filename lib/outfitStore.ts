/** Client-safe store for the player's customized Hot Head outfit.
 * Always keeps changes across page navigation (in memory + sessionStorage),
 * and also persists across browser restarts in localStorage when Settings -> Remember player is on. */
import { readOutfit, type Outfit } from './outfit.ts'

export const SAVED_OUTFIT = 'hot-head-outfit'
const SESSION_OUTFIT = 'hot-head-outfit-session'

let memoryOutfit: Outfit | null = null
let loadedLocalRaw: string | null = null
let loadedSessionRaw: string | null = null
const listeners = new Set<() => void>()

function notify() {
  for (const fn of listeners) fn()
}

export function subscribePlayerOutfit(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function readPlayerOutfit(persistLocal: boolean): Outfit | null {
  if (typeof window !== 'undefined') {
    if (persistLocal) {
      try {
        const raw = localStorage.getItem(SAVED_OUTFIT)
        if (raw !== loadedLocalRaw) {
          loadedLocalRaw = raw
          const parsed = raw ? readOutfit(JSON.parse(raw)) : null
          if (parsed) memoryOutfit = parsed
        }
      } catch { /* Storage may be blocked. */ }
    }
    if (!memoryOutfit) {
      try {
        const raw = sessionStorage.getItem(SESSION_OUTFIT)
        if (raw && raw !== loadedSessionRaw) {
          loadedSessionRaw = raw
          const parsed = readOutfit(JSON.parse(raw))
          if (parsed) memoryOutfit = parsed
        }
      } catch { /* Storage may be blocked. */ }
    }
  }
  return memoryOutfit
}

export function writePlayerOutfit(next: Outfit, persistLocal: boolean): Outfit {
  const clean = readOutfit(next) ?? next
  memoryOutfit = clean
  if (typeof window !== 'undefined') {
    const raw = JSON.stringify(clean)
    try {
      loadedSessionRaw = raw
      sessionStorage.setItem(SESSION_OUTFIT, raw)
    } catch { /* Storage may be blocked. */ }
    if (persistLocal) {
      try {
        loadedLocalRaw = raw
        localStorage.setItem(SAVED_OUTFIT, raw)
      } catch { /* Storage may be blocked. */ }
    }
  }
  notify()
  return clean
}

export function clearPlayerOutfitMemory() {
  memoryOutfit = null
  loadedLocalRaw = null
  loadedSessionRaw = null
  if (typeof window !== 'undefined') {
    try { sessionStorage.removeItem(SESSION_OUTFIT) } catch { /* Storage may be blocked. */ }
  }
  notify()
}
