'use client'

import type { Mark } from '@/lib/types'

const STORAGE_KEY = 'angry-sound-muted'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noiseBuffer: AudioBuffer | null = null
let muted = false
let loaded = false
const listeners = new Set<() => void>()

function readMuted() {
  if (loaded) return muted
  loaded = true
  try {
    muted = sessionStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    muted = false
  }
  return muted
}

export function isMuted() {
  return typeof window === 'undefined' ? false : readMuted()
}

export function setMuted(next: boolean) {
  loaded = true
  muted = next
  try {
    if (next) sessionStorage.setItem(STORAGE_KEY, '1')
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch { /* Storage can be blocked. */ }
  if (master && ctx) master.gain.setTargetAtTime(next ? 0 : 0.36, ctx.currentTime, 0.01)
  for (const fn of listeners) fn()
}

export function toggleMuted() {
  const next = !isMuted()
  setMuted(next)
  if (!next) tap(3)
  return next
}

export function onMuteChange(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Lazy Web Audio context unlocked on the first user gesture. */
function audio(): { ctx: AudioContext; out: GainNode; t: number } | null {
  if (typeof window === 'undefined' || readMuted()) return null
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  if (!ctx) {
    try {
      ctx = new Ctor()
      master = ctx.createGain()
      master.gain.value = 0.36
      master.connect(ctx.destination)
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  if (!master) return null
  return { ctx, out: master, t: ctx.currentTime }
}

function noise(ac: AudioContext) {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer
  const length = Math.floor(ac.sampleRate * 0.45)
  const buffer = ac.createBuffer(1, length, ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  return (noiseBuffer = buffer)
}

function tone(
  ac: AudioContext,
  out: AudioNode,
  start: number,
  duration: number,
  type: OscillatorType,
  fromHz: number,
  toHz: number,
  volume = 0.28,
) {
  try {
    const osc = ac.createOscillator()
    const gain = ac.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(fromHz, start)
    if (toHz !== fromHz) osc.frequency.exponentialRampToValueAtTime(Math.max(20, toHz), start + duration)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.012, duration * 0.25))
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    gain.connect(out)
    osc.start(start)
    osc.stop(start + duration + 0.02)
  } catch { /* Mobile audio quirks must never interrupt gameplay. */ }
}

function burst(
  ac: AudioContext,
  out: AudioNode,
  start: number,
  duration: number,
  filterType: BiquadFilterType,
  fromHz: number,
  toHz: number,
  volume = 0.25,
  q = 1,
) {
  try {
    const src = ac.createBufferSource()
    src.buffer = noise(ac)
    const filter = ac.createBiquadFilter()
    filter.type = filterType
    filter.Q.value = q
    filter.frequency.setValueAtTime(fromHz, start)
    if (toHz !== fromHz) filter.frequency.exponentialRampToValueAtTime(Math.max(40, toHz), start + duration)
    const gain = ac.createGain()
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.01, duration * 0.2))
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    src.connect(filter)
    filter.connect(gain)
    gain.connect(out)
    src.start(start)
    src.stop(start + duration + 0.02)
  } catch { /* Mobile audio quirks must never interrupt gameplay. */ }
}

/** Crisp tactile pop that rises slightly across the 5 letters of a word. */
export function tap(step = 1) {
  const a = audio()
  if (!a) return
  const base = 460 + Math.min(5, Math.max(0, step)) * 48
  tone(a.ctx, a.out, a.t, 0.048, 'triangle', base, base * 1.24, 0.26)
  tone(a.ctx, a.out, a.t, 0.028, 'sine', base * 1.9, base * 1.3, 0.1)
}

/** Soft downward wood-tap on Delete / Backspace. */
export function erase() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.055, 'triangle', 390, 210, 0.22)
}

/** Cheeky cartoon double buzz-honk on rejected words or short submits. */
export function nope() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.075, 'sawtooth', 195, 165, 0.16)
  tone(a.ctx, a.out, a.t + 0.085, 0.11, 'sawtooth', 160, 125, 0.18)
}

/** Staggered 5-tile reveal chimes matching the 75ms CSS flip cadence with ascending green pitch. */
export function flip(marks: readonly Mark[]) {
  const a = audio()
  if (!a) return
  const scale = [523.25, 587.33, 659.25, 783.99, 1046.5]
  let greens = 0
  marks.forEach((mark, i) => {
    const at = a.t + i * 0.075
    if (mark === 'hit') {
      const pitch = scale[Math.min(greens, scale.length - 1)]
      greens++
      tone(a.ctx, a.out, at, 0.12, 'triangle', pitch, pitch * 1.03, 0.28)
      tone(a.ctx, a.out, at + 0.01, 0.11, 'sine', pitch * 2, pitch * 2.02, greens >= 3 ? 0.16 : 0.1)
    } else if (mark === 'near') {
      tone(a.ctx, a.out, at, 0.085, 'triangle', 440 + i * 16, 495 + i * 16, 0.22)
    } else {
      tone(a.ctx, a.out, at, 0.055, 'sine', 230, 175, 0.16)
    }
  })
}

/** Rubbery cartoon boing when Norm's fake tile is circled and exposed. */
export function lie() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.09, 'triangle', 300, 690, 0.26)
  tone(a.ctx, a.out, a.t + 0.085, 0.16, 'triangle', 690, 250, 0.24)
}

/** Unmistakable punch + rising triad chime when the player catches Norm's lie. */
export function caught() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.08, 'sine', 165, 90, 0.26)
  tone(a.ctx, a.out, a.t, 0.08, 'triangle', 523.25, 659.25, 0.28)
  tone(a.ctx, a.out, a.t + 0.065, 0.09, 'triangle', 659.25, 783.99, 0.28)
  tone(a.ctx, a.out, a.t + 0.13, 0.2, 'sine', 1046.5, 1174.66, 0.28)
}

/** Playful downward slide when a bluff call misses. */
export function missed() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.1, 'triangle', 380, 320, 0.22)
  tone(a.ctx, a.out, a.t + 0.1, 0.16, 'triangle', 310, 225, 0.22)
}

/** Mischievous cartoon trick cues for Norm's pranks. */
export function prank(kind: string) {
  const a = audio()
  if (!a) return
  if (kind === 'stamp') {
    burst(a.ctx, a.out, a.t, 0.07, 'lowpass', 1800, 360, 0.22, 1)
    tone(a.ctx, a.out, a.t, 0.11, 'triangle', 190, 65, 0.32)
    return
  }
  if (kind === 'seesaw') {
    tone(a.ctx, a.out, a.t, 0.12, 'triangle', 280, 505, 0.2)
    tone(a.ctx, a.out, a.t + 0.14, 0.16, 'triangle', 510, 185, 0.18)
    return
  }
  if (kind === 'zipper') {
    burst(a.ctx, a.out, a.t, 0.15, 'bandpass', 560, 2800, 0.18, 2)
    tone(a.ctx, a.out, a.t + 0.14, 0.06, 'sine', 900, 650, 0.18)
    return
  }
  if (kind === 'mustache') {
    tone(a.ctx, a.out, a.t, 0.09, 'triangle', 675, 200, 0.2)
    tone(a.ctx, a.out, a.t + 0.08, 0.16, 'sine', 260, 430, 0.22)
    return
  }
  if (kind === 'yoink') {
    tone(a.ctx, a.out, a.t, 0.13, 'sine', 320, 1180, 0.26)
    return
  }
  if (kind === 'wingdings') {
    const notes = [680, 410, 890, 340]
    notes.forEach((hz, i) => tone(a.ctx, a.out, a.t + i * 0.055, 0.055, 'square', hz, hz * (i % 2 ? 1.35 : 0.7), 0.12))
    return
  }
  if (kind === 'autocorrect') {
    tone(a.ctx, a.out, a.t, 0.07, 'sine', 520, 740, 0.2)
    tone(a.ctx, a.out, a.t + 0.08, 0.09, 'sine', 740, 620, 0.2)
    return
  }
  if (kind === 'quake') {
    tone(a.ctx, a.out, a.t, 0.16, 'sawtooth', 120, 58, 0.24)
    burst(a.ctx, a.out, a.t, 0.18, 'lowpass', 320, 120, 0.28, 2)
    return
  }
  if (kind === 'scramble') {
    const notes = [360, 720, 490, 860]
    notes.forEach((hz, i) => tone(a.ctx, a.out, a.t + i * 0.04, 0.045, 'triangle', hz, hz * 0.85, 0.2))
    return
  }
  if (kind === 'blind') {
    burst(a.ctx, a.out, a.t, 0.04, 'highpass', 1800, 900, 0.22, 1.5)
    tone(a.ctx, a.out, a.t + 0.03, 0.14, 'sine', 420, 140, 0.22)
    return
  }
  if (kind === 'tiny') {
    tone(a.ctx, a.out, a.t, 0.15, 'sine', 1250, 2100, 0.18)
    return
  }
  // Bouncy cartoon spring for flip, spinner, gravity, mirror, detour, ink, keyboard, blackout.
  tone(a.ctx, a.out, a.t, 0.08, 'triangle', 260, 560, 0.26)
  tone(a.ctx, a.out, a.t + 0.075, 0.12, 'triangle', 560, 390, 0.22)
}

/** Fake-out sting (reveal = false) and cheeky "gotcha" chirp (reveal = true). */
export function bluff(reveal: boolean) {
  const a = audio()
  if (!a) return
  if (!reveal) {
    tone(a.ctx, a.out, a.t, 0.16, 'sawtooth', 260, 245, 0.14)
    tone(a.ctx, a.out, a.t, 0.16, 'triangle', 390, 370, 0.18)
  } else {
    tone(a.ctx, a.out, a.t, 0.08, 'triangle', 540, 680, 0.24)
    tone(a.ctx, a.out, a.t + 0.095, 0.11, 'triangle', 660, 460, 0.24)
  }
}

/** Stubborn rubber-glue spring when mashing Rage Quit. */
export function rageQuit() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.07, 'triangle', 180, 430, 0.28)
  tone(a.ctx, a.out, a.t + 0.065, 0.11, 'triangle', 430, 155, 0.26)
}

/** Bright 4-note cartoon victory fanfare. */
export function win() {
  const a = audio()
  if (!a) return
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((hz, i) => {
    const at = a.t + i * 0.085
    tone(a.ctx, a.out, at, i === 3 ? 0.34 : 0.12, 'triangle', hz, hz * 1.01, 0.28)
    tone(a.ctx, a.out, at, i === 3 ? 0.28 : 0.09, 'sine', hz * 2, hz * 2, 0.09)
  })
}

/** Petty cartoon wah-wah-waaaah on a loss. */
export function lose() {
  const a = audio()
  if (!a) return
  const notes = [311.13, 293.66, 277.18, 246.94]
  notes.forEach((hz, i) => {
    const at = a.t + i * 0.16
    const len = i === 3 ? 0.38 : 0.15
    tone(a.ctx, a.out, at, len, 'sawtooth', hz, i === 3 ? hz * 0.88 : hz * 0.96, 0.14)
    tone(a.ctx, a.out, at, len, 'triangle', hz, i === 3 ? hz * 0.88 : hz * 0.96, 0.2)
  })
}

/** Crisp clock tick for fake timers and Hot Head's final 5 seconds. */
export function tick(urgent = false) {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.035, 'triangle', urgent ? 980 : 760, urgent ? 720 : 540, urgent ? 0.24 : 0.16)
}

/** Quick two-note alert when Norm lands in your lap in Hot Head. */
export function yourTurn() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.075, 'triangle', 587, 659, 0.24)
  tone(a.ctx, a.out, a.t + 0.08, 0.11, 'triangle', 784, 880, 0.26)
}

/** Two low drum hits and a rising whistle as the last pair square off. */
export function showdown() {
  const a = audio()
  if (!a) return
  for (const beat of [0, 0.21]) {
    tone(a.ctx, a.out, a.t + beat, 0.2, 'sine', 180, 55, 0.34)
  }
  tone(a.ctx, a.out, a.t + 0.36, 0.38, 'triangle', 330, 660, 0.16)
}

/** Norm hops to the next player; angry words add a punchy whip-sizzle and fiery chord. */
export function pass(angry = false) {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.1, 'sine', 300, 620, 0.22)
  if (angry) {
    tone(a.ctx, a.out, a.t, 0.11, 'sine', 150, 68, 0.3)
    burst(a.ctx, a.out, a.t, 0.18, 'bandpass', 2000, 520, 0.26, 1.4)
    tone(a.ctx, a.out, a.t + 0.03, 0.14, 'sawtooth', 440, 880, 0.15)
    tone(a.ctx, a.out, a.t + 0.05, 0.16, 'triangle', 659.25, 987.77, 0.2)
  }
}

/** Tomato splat (0), cream pie plop (1), or rubber duck squeak (2). */
export function throwItem(line: number) {
  const a = audio()
  if (!a) return
  if (line === 0) {
    burst(a.ctx, a.out, a.t, 0.15, 'bandpass', 1400, 260, 0.3, 1.2)
    tone(a.ctx, a.out, a.t, 0.11, 'sine', 260, 95, 0.24)
  } else if (line === 1) {
    burst(a.ctx, a.out, a.t, 0.19, 'lowpass', 950, 220, 0.28, 0.8)
    tone(a.ctx, a.out, a.t + 0.02, 0.1, 'triangle', 220, 120, 0.2)
  } else {
    // Squeaky rubber duck quack.
    tone(a.ctx, a.out, a.t, 0.11, 'sawtooth', 820, 520, 0.18)
    tone(a.ctx, a.out, a.t, 0.11, 'triangle', 1240, 780, 0.16)
  }
}

/** Frantic double quack + spring boing when the Duck trap bounces Norm back! */
export function quackBounce() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.095, 'sawtooth', 880, 540, 0.22)
  tone(a.ctx, a.out, a.t + 0.11, 0.11, 'sawtooth', 940, 510, 0.22)
  tone(a.ctx, a.out, a.t + 0.2, 0.16, 'triangle', 240, 620, 0.26)
}

/** Punchy cartoon explosion for Hot Head booms and fake-outs. */
export function boom() {
  const a = audio()
  if (!a) return
  tone(a.ctx, a.out, a.t, 0.36, 'sine', 145, 34, 0.42)
  tone(a.ctx, a.out, a.t, 0.24, 'triangle', 110, 38, 0.28)
  burst(a.ctx, a.out, a.t, 0.4, 'lowpass', 1500, 140, 0.38, 0.7)
}
