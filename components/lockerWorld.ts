import * as THREE from 'three'
import type { Outfit } from '@/lib/outfit'
import { INK } from './normArt'
import { buildPlayer } from './playerModel'
import { batchStatic, disposeModel, group, oval, paint, part, shadow } from './sculpt'
import { fittingStand } from './fittingStand'
import { stageRenderer } from './stageRenderer'

export type LockerCue = {
  outfit: Outfit
  angle: number
  hopAt: number
}

export type LockerWorld = {
  show: (cue: LockerCue) => void
  dispose: () => void
}

function sameOutfit(a: Outfit, b: Outfit) {
  return a.shirt === b.shirt && a.style === b.style && a.tone === b.tone &&
    a.hair === b.hair && (a.accent ?? 0) === (b.accent ?? 0) &&
    (a.reward ?? 0) === (b.reward ?? 0) && (a.shopGear ?? 0) === (b.shopGear ?? 0)
}

function comicFont(size: number, weight = 800) {
  const family = typeof document !== 'undefined'
    ? getComputedStyle(document.body).fontFamily || '"Shantell Sans", cursive, sans-serif'
    : '"Shantell Sans", cursive, sans-serif'
  return `${weight} ${size}px ${family}`
}

function canvasMap(width: number, height: number, scale: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  draw(ctx)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

function lockerFloorMap(scale: number) {
  return canvasMap(1024, 768, scale, (c) => {
    // Checkered rooftop gym rubber tile floor with warm spotlight ring.
    const tile = 96
    for (let y = 0; y < 768; y += tile) {
      for (let x = 0; x < 1024; x += tile) {
        const alt = ((x / tile + y / tile) | 0) % 2 === 0
        c.fillStyle = alt ? '#3a4152' : '#2f3545'
        c.fillRect(x, y, tile, tile)
        c.strokeStyle = '#232836'
        c.lineWidth = 3
        c.strokeRect(x, y, tile, tile)
      }
    }
    // Bright amber court stripe around the center locker mat.
    c.fillStyle = '#474f63'
    c.fillRect(230, 140, 564, 520)
    c.strokeStyle = '#ffcf43'
    c.lineWidth = 10
    c.strokeRect(244, 154, 536, 492)
    c.strokeStyle = INK
    c.lineWidth = 4
    c.strokeRect(230, 140, 564, 520)
  })
}

function lockerWallMap(scale: number) {
  return canvasMap(1200, 680, scale, (c) => {
    // Stylized cinderblock gym wall with warm amber racing stripe and overhead glow.
    const grad = c.createLinearGradient(0, 0, 0, 680)
    grad.addColorStop(0, '#2c3547')
    grad.addColorStop(0.55, '#394e6a')
    grad.addColorStop(1, '#272f40')
    c.fillStyle = grad
    c.fillRect(0, 0, 1200, 680)

    const bh = 44, bw = 112
    for (let row = 0; row < 12; row++) {
      const y = row * bh
      const shift = (row % 2) * (bw / 2)
      for (let x = -bw; x < 1200 + bw; x += bw) {
        c.strokeStyle = 'rgba(20, 24, 34, 0.45)'
        c.lineWidth = 3
        c.strokeRect(x + shift, y, bw, bh)
      }
    }

    // Center warm spotlight glow behind the player turntable.
    const spot = c.createRadialGradient(600, 260, 30, 600, 300, 420)
    spot.addColorStop(0, '#a6d9ff75')
    spot.addColorStop(0.55, '#6daaff22')
    spot.addColorStop(1, '#181c2800')
    c.fillStyle = spot
    c.fillRect(0, 0, 1200, 680)

    // Painted team stripe on the back wall.
    c.fillStyle = '#244179'
    c.fillRect(0, 424, 1200, 34)
    c.fillStyle = '#ffcf43'
    c.fillRect(0, 458, 1200, 14)
    c.strokeStyle = INK
    c.lineWidth = 4
    c.beginPath()
    c.moveTo(0, 424); c.lineTo(1200, 424)
    c.moveTo(0, 472); c.lineTo(1200, 472)
    c.stroke()
  })
}

function bannerMap(scale: number) {
  return canvasMap(540, 130, scale, (c) => {
    c.fillStyle = '#162740'
    c.fillRect(0, 0, 540, 130)
    c.fillStyle = '#235595'
    c.fillRect(8, 8, 524, 114)
    c.fillStyle = '#2f66aa'
    for (let x = 30; x < 540; x += 44) {
      c.beginPath()
      c.moveTo(x, 8); c.lineTo(x + 21, 8)
      c.lineTo(x - 16, 122); c.lineTo(x - 37, 122)
      c.fill()
    }
    c.strokeStyle = '#ffcf43'
    c.lineWidth = 5
    c.strokeRect(10, 10, 520, 110)
    // The lightning pin from the player's cap, in enamel on both ends.
    c.lineJoin = 'round'
    c.lineWidth = 7
    c.strokeStyle = '#14233c'
    c.fillStyle = '#ffda45'
    for (const x of [54, 486]) {
      c.beginPath()
      c.moveTo(x + 13, 32); c.lineTo(x - 19, 71); c.lineTo(x - 3, 71)
      c.lineTo(x - 12, 99); c.lineTo(x + 21, 58); c.lineTo(x + 4, 58)
      c.closePath()
      c.stroke()
      c.fill()
    }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = comicFont(47)
    c.lineWidth = 10
    c.strokeText('PLAYER LOCKER', 270, 68, 354)
    c.fillStyle = '#fff6d8'
    c.fillText('PLAYER LOCKER', 270, 65, 354)
  })
}

// One face plate per door keeps the louvers, enamel numbers and inlaid
// highlights legible without a draw call for every individual detail.
function doorMap(number: number) {
  return canvasMap(120, 420, 1.5, (c) => {
    const blue = c.createLinearGradient(0, 0, 0, 420)
    blue.addColorStop(0, '#4d91cf')
    blue.addColorStop(1, '#26568b')
    c.fillStyle = blue
    c.fillRect(0, 0, 120, 420)
    c.strokeStyle = '#204575'
    c.lineWidth = 5
    c.strokeRect(1, 1, 118, 418)
    c.fillStyle = '#8dc1ed'
    c.fillRect(5, 5, 110, 3)
    for (const y of [60, 82, 104, 322, 344, 366]) {
      c.fillStyle = '#689ecd'
      c.fillRect(26, y + 4, 68, 8)
      c.fillStyle = '#152e4c'
      c.fillRect(26, y, 68, 9)
    }
    c.fillStyle = '#1f3c5c'
    c.fillRect(29, 14, 62, 35)
    c.fillStyle = '#ffdf87'
    c.fillRect(32, 17, 56, 28)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = comicFont(23)
    c.fillStyle = '#172b41'
    c.fillText(String(number).padStart(2, '0'), 60, 31)
  })
}

function buildLockerRoom(scene: THREE.Scene, compact: boolean) {
  const room = group(scene)
  const scale = compact ? 0.5 : 1
  const floorMat = new THREE.MeshBasicMaterial({ map: lockerFloorMap(scale) })
  part(room, new THREE.PlaneGeometry(1500, 1120), floorMat, [0, 0, 80], [-Math.PI / 2, 0, 0])

  const wallMat = new THREE.MeshBasicMaterial({ map: lockerWallMap(scale) })
  part(room, new THREE.PlaneGeometry(1500, 760), wallMat, [0, 350, -250])

  const sideMat = paint('#2f384a', false)
  part(room, new THREE.PlaneGeometry(920, 760), sideMat, [-540, 350, 110], [0, Math.PI / 2 - 0.12, 0])
  part(room, new THREE.PlaneGeometry(920, 760), sideMat, [540, 350, 110], [0, -Math.PI / 2 + 0.12, 0])

  // Suspended enamel sign.
  const signMat = new THREE.MeshBasicMaterial({ map: bannerMap(compact ? 1 : 1.5) })
  const sign = group(room, [0, 343, -236])
  part(sign, new THREE.BoxGeometry(320, 76, 12), paint('#221c29'), [0, 0, -4])
  part(sign, new THREE.PlaneGeometry(312, 72), signMat, [0, 0, 3])
  for (const x of [-130, 130]) {
    part(sign, new THREE.CylinderGeometry(2.5, 2.5, 420, 6), paint('#26222c'), [x, 242, -4])
  }

  // Numbered steel lockers.
  const lockerBlue = paint('#264e7f', false)
  const lockerDark = paint('#22344d', false)
  const brass = paint('#ffcb47', false)
  const wood = paint('#ba7140', false)
  const woodDark = paint('#75411c')
  const silver = paint('#a9bbc9', false)

  for (const side of [-1, 1]) {
    const bank = group(room, [side * 246, 0, -196])
    for (let i = 0; i < 3; i++) {
      const lx = (i - 1) * 72
      part(bank, new THREE.BoxGeometry(68, 224, 64), lockerBlue, [lx, 112, 0])
      const number = (side < 0 ? 1 : 4) + i
      const enamel = new THREE.MeshBasicMaterial({ map: doorMap(number) })
      part(bank, new THREE.PlaneGeometry(64, 216), enamel, [lx, 112, 32.5])
      const latch = lx - side * 20
      part(bank, new THREE.BoxGeometry(12, 27, 3), lockerDark, [latch, 112, 34])
      part(bank, new THREE.BoxGeometry(5, 15, 5), silver, [latch, 115, 36])
      oval(bank, brass, [2.5, 2.5, 1.4], [latch, 103, 36], undefined, true)
      for (const y of [58, 166]) part(bank, new THREE.BoxGeometry(3, 14, 4), silver, [lx + side * 31, y, 33])
    }
    const cup = group(bank, [-side * 54, 224, 5])
    part(cup, new THREE.BoxGeometry(32, 8, 24), woodDark, [0, 4, 0])
    part(cup, new THREE.BoxGeometry(19, 4, 1), brass, [0, 4, 12])
    part(cup, new THREE.CylinderGeometry(4, 10, 12, 12), brass, [0, 14, 0])
    part(cup, new THREE.CylinderGeometry(19, 7, 25, 20), brass, [0, 31, 0])
    part(cup, new THREE.TorusGeometry(19, 2, 6, 24), brass, [0, 43, 0], [Math.PI / 2, 0, 0])
    for (const x of [-17, 17]) part(cup, new THREE.TorusGeometry(9, 2.2, 6, 14), brass, [x, 32, 0])
    batchStatic(cup)
    batchStatic(bank)

    // Wooden locker-room bench sitting in front of each locker bank.
    const bench = group(room, [side * 238, 0, -88])
    shadow(bench, 110, 32)
    for (const z of [-11, 11]) part(bench, new THREE.BoxGeometry(190, 10, 20), wood, [0, 39, z])
    part(bench, new THREE.BoxGeometry(182, 5, 36), woodDark, [0, 32, 0])
    for (const bx of [-68, 68]) {
      part(bench, new THREE.BoxGeometry(12, 38, 34), paint('#2d313d'), [bx, 19, 0])
    }
    batchStatic(bench)
  }

  const podium = group(room, [0, 0, 24])
  fittingStand(podium, 84, 30, { base: '#192d4d', velvet: '#325988' }, compact)
  batchStatic(podium)

  room.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.userData.staticBackdrop = true
  })

  // Keep the light behind the face, even when the player jumps.
  const lamp = group(room, [0, 515, 24])
  part(lamp, new THREE.CylinderGeometry(3, 3, 420, 6), paint('#242732'), [0, 86, 0])
  part(lamp, new THREE.ConeGeometry(40, 26, compact ? 10 : 18), brass, [0, -134, 0])
  oval(lamp, paint('#fff7bd', false), [16, 11, 16], [0, -145, 0], undefined, compact)
  batchStatic(lamp)

  return { lamp, sign }
}

export function createLockerWorld(
  box: HTMLElement,
  initial: LockerCue,
  ready: () => void,
  fail: () => void,
  software: boolean,
): LockerWorld {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const compact = matchMedia('(pointer: coarse), (max-width: 700px)').matches
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#272f40')

  const camera = new THREE.PerspectiveCamera(34, 1, 8, 3500)
  const key = new THREE.DirectionalLight(0xfff5e4, 2.35)
  key.position.set(-4, 8, 7)
  const rim = new THREE.DirectionalLight(0xffd788, 2.05)
  rim.position.set(5, 5, -5)
  scene.add(new THREE.HemisphereLight(0xfff6eb, 0x3b465c, 1.55), key, rim)

  const interior = buildLockerRoom(scene, compact)
  const renderer = stageRenderer(compact, false, software, fail, 'preview')
  const compactModel = compact && renderer.software
  // Only ~84 drawing units span the face. The locker shows it in close-up.
  const faceScale = renderer.software ? 2 : compact ? 3 : 4

  let cue: LockerCue = initial
  let width = 0
  let height = 0
  let last = 0
  let frame = 0
  let disposed = false
  let visible = true
  let resizing = false
  let changed = 0
  let avgSpent = 0
  let frameDelay = 0
  let lastHopAt = initial.hopAt
  let hopBorn = -9
  const now = () => performance.now() / 1000

  function dressedPlayer(outfit: Outfit, yaw: number) {
    const player = buildPlayer(scene, 0, outfit, compactModel, undefined, faceScale)
    player.root.position.set(0, 30, 24)
    player.root.scale.setScalar(1.42)
    player.root.rotation.y = yaw
    player.pose('calm', now())
    return player
  }

  let figure: ReturnType<typeof buildPlayer>
  try {
    figure = dressedPlayer(initial.outfit, (initial.angle * Math.PI) / 180)
  } catch (error) {
    renderer.dispose()
    throw error
  }
  box.append(renderer.canvas)

  function invalidate() {
    if (!frame && visible && !document.hidden && !disposed) frame = requestAnimationFrame(draw)
  }

  function fit() {
    const nextWidth = box.clientWidth
    const nextHeight = box.clientHeight
    if (!nextWidth || !nextHeight) return
    if (nextWidth !== width || nextHeight !== height) {
      width = nextWidth
      height = nextHeight
      resizing = true
    }
    const aspect = width / height
    const sightline = box.closest('.locker-page')?.querySelector<HTMLElement>('.locker-sightline')
    const stage = box.getBoundingClientRect()
    const safe = sightline?.getBoundingClientRect() ?? stage
    const centerX = safe.left - stage.left + safe.width / 2
    const centerY = safe.top - stage.top + safe.height / 2 + 12

    camera.aspect = aspect
    // Frame the available height continuously, including short phones where
    // a fixed FOV puts the shoes behind the rotation button.
    const span = Math.max(409, (safe.width < 600 ? 396 : 348) * height / Math.max(1, safe.height), 315 * height / Math.max(1, safe.width))
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(span / 1340))
    interior.sign.visible = safe.height >= 295
    interior.lamp.visible = aspect < 0.85 && safe.height > 410
    camera.setViewOffset(width, height, width / 2 - centerX, height / 2 - centerY, width, height)
    camera.position.set(0, 185, 670)
    camera.lookAt(0, 128, 0)
    camera.updateProjectionMatrix()
    invalidate()
  }

  function show(next: LockerCue) {
    const prev = cue
    cue = next
    if (!sameOutfit(prev.outfit, next.outfit)) {
      const currentYaw = figure.root.rotation.y
      scene.remove(figure.root)
      disposeModel(figure.root)
      figure = dressedPlayer(next.outfit, currentYaw)
    }
    if (next.hopAt !== lastHopAt) {
      lastHopAt = next.hopAt
      hopBorn = now()
    }
    changed = now()
    invalidate()
  }

  let shown = false
  function draw() {
    frame = 0
    if (disposed || !visible || document.hidden || !width) return
    try { paintFrame() } catch { fail() }
  }

  function paintFrame() {
    const t = now()
    const still = reduce.matches
    const targetYaw = (cue.angle * Math.PI) / 180
    // Crossing ±180° must still let a stationary software frame go to sleep.
    const delta = targetYaw - figure.root.rotation.y
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    const spinning = Math.abs(turn) > 0.01
    const hopping = t - hopBorn < 0.45
    const active = resizing || spinning || hopping || t - changed < 1.1
    const parked = renderer.software && !active && t - changed > 2
    if (!still && !parked) frame = requestAnimationFrame(draw)
    const fps = renderer.software ? (active ? 12 : 4) : compact ? (active ? 26 : 14) : active ? 45 : 24
    // Coalesce high-rate pointer events. Always paint the last still frame.
    if (frame && !resizing && last && t - last < Math.max(1 / fps, frameDelay)) return

    if (resizing) {
      renderer.resize(width, height)
      resizing = false
    }
    const dt = still || !last || parked ? 0.016 : Math.min(t - last, 0.08)
    last = t
    const time = still || parked ? 0 : t

    figure.root.rotation.y = still || !spinning ? targetYaw : figure.root.rotation.y + turn * (1 - Math.exp(-12 * dt))
    const hopAge = t - hopBorn
    const hopLift = !still && hopAge >= 0 && hopAge < 0.36 ? Math.sin((hopAge / 0.36) * Math.PI) * 26 : 0
    figure.root.position.y = 30 + hopLift
    figure.pose(hopLift > 1 ? 'won' : 'calm', time)
    figure.animate(time, dt, 0.12 * Math.max(0, Math.cos(figure.root.rotation.y)))
    interior.lamp.rotation.z = still ? 0 : Math.sin(time * 1.05) * 0.03

    renderer.render(scene, camera)
    const spent = now() - t
    avgSpent = avgSpent ? avgSpent * 0.75 + spent * 0.25 : spent
    if (renderer.software) frameDelay = Math.min(0.4, Math.max(spent * 2.2, avgSpent * 2))
    else frameDelay = avgSpent > (compact ? 0.014 : 0.022) ? Math.min(0.12, avgSpent * 2.2) : 0
    if (!shown) {
      shown = true
      ready()
    }
  }

  const sizes = new ResizeObserver(fit)
  sizes.observe(box)
  const sightlineEl = box.closest('.locker-page')?.querySelector<HTMLElement>('.locker-sightline')
  if (sightlineEl) sizes.observe(sightlineEl)
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) invalidate()
  })
  visibility.observe(box)
  const onVis = () => { if (!document.hidden && visible) invalidate() }
  document.addEventListener('visibilitychange', onVis)
  reduce.addEventListener('change', invalidate)
  fit()

  return {
    show(next) {
      try { show(next) } catch { fail() }
    },
    dispose() {
      disposed = true
      visible = false
      cancelAnimationFrame(frame)
      sizes.disconnect()
      visibility.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      reduce.removeEventListener('change', invalidate)
      disposeModel(scene)
      renderer.dispose()
    },
  }
}
