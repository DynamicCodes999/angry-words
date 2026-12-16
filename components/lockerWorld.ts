import * as THREE from 'three'
import type { Outfit } from '@/lib/outfit'
import { INK } from './normArt'
import { buildPlayer } from './playerModel'
import { batchStatic, disposeModel, group, oval, paint, part, shadow } from './sculpt'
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

function turn(current: number, target: number, dt: number) {
  const delta = target - current
  return current + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-12 * dt))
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
    grad.addColorStop(0.55, '#3b465c')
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
    spot.addColorStop(0, '#ffe89c50')
    spot.addColorStop(0.55, '#ffb94d20')
    spot.addColorStop(1, '#181c2800')
    c.fillStyle = spot
    c.fillRect(0, 0, 1200, 680)

    // Bold crimson & gold locker-room racing stripe along mid-wall.
    c.fillStyle = '#cf2e22'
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
    c.fillStyle = '#241c2c'
    c.fillRect(0, 0, 540, 130)
    c.fillStyle = '#cf2e22'
    c.fillRect(10, 10, 520, 110)
    c.strokeStyle = '#ffcf43'
    c.lineWidth = 6
    c.strokeRect(16, 16, 508, 98)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = comicFont(44, 800)
    c.lineJoin = 'round'
    c.lineWidth = 9
    c.strokeStyle = INK
    c.strokeText('PLAYER LOCKER', 270, 56)
    c.fillStyle = '#ffe561'
    c.fillText('PLAYER LOCKER', 270, 56)
    c.font = comicFont(16, 800)
    c.fillStyle = '#fff5d6'
    c.fillText('STYLE · COSMETICS · STREAK GEAR', 270, 98)
  })
}

function buildLockerRoom(scene: THREE.Scene, compact: boolean) {
  const room = group(scene)
  const scale = compact ? 0.5 : 1
  const maps: THREE.Texture[] = []
  const track = (m: THREE.Texture) => { maps.push(m); return m }

  const floorMat = new THREE.MeshBasicMaterial({ map: track(lockerFloorMap(scale)) })
  part(room, new THREE.PlaneGeometry(1500, 1120), floorMat, [0, 0, 80], [-Math.PI / 2, 0, 0])

  const wallMat = new THREE.MeshBasicMaterial({ map: track(lockerWallMap(scale)) })
  part(room, new THREE.PlaneGeometry(1500, 760), wallMat, [0, 350, -250])

  const sideMat = paint('#2f384a', false)
  part(room, new THREE.PlaneGeometry(920, 760), sideMat, [-540, 350, 110], [0, Math.PI / 2 - 0.12, 0])
  part(room, new THREE.PlaneGeometry(920, 760), sideMat, [540, 350, 110], [0, -Math.PI / 2 + 0.12, 0])

  // Hanging "PLAYER LOCKER" pennant sign centered above the player!
  const signMat = new THREE.MeshBasicMaterial({ map: track(bannerMap(scale)) })
  const sign = group(room, [0, 326, -236])
  part(sign, new THREE.BoxGeometry(330, 84, 12), paint('#221c29'), [0, 0, -4])
  part(sign, new THREE.PlaneGeometry(316, 76), signMat, [0, 0, 3])
  for (const x of [-130, 130]) {
    part(sign, new THREE.CylinderGeometry(2.5, 2.5, 110, 6), paint('#26222c'), [x, 96, -4])
  }

  // Steel gym lockers flanking both left & right back walls!
  const lockerBlue = paint('#3b6fa8')
  const lockerDoor = paint('#4c85c4')
  const lockerDark = paint('#22344d', false)
  const brass = paint('#ffcb47')
  const wood = paint('#b66e39')
  const woodDark = paint('#75411c')
  const red = paint('#d93424')

  for (const side of [-1, 1]) {
    const bank = group(room, [side * 246, 0, -196])
    for (let i = 0; i < 3; i++) {
      const lx = (i - 1) * 72
      part(bank, new THREE.BoxGeometry(68, 224, 64), lockerBlue, [lx, 112, 0])
      part(bank, new THREE.BoxGeometry(60, 210, 4), lockerDoor, [lx, 112, 32])
      // Locker louvers + brass handle + number plate
      for (const vy of [186, 174, 162, 52, 40]) {
        part(bank, new THREE.BoxGeometry(36, 4.5, 5), lockerDark, [lx, vy, 33.5])
      }
      part(bank, new THREE.BoxGeometry(18, 10, 5), brass, [lx, 200, 33.5])
      part(bank, new THREE.BoxGeometry(5, 18, 6), brass, [lx + side * 20, 112, 34])
    }
    // Trophy & boxing glove props perched on top of the lockers!
    oval(bank, brass, [16, 22, 16], [-side * 42, 246, 4], undefined, compact)
    part(bank, new THREE.CylinderGeometry(16, 12, 14, 10), woodDark, [-side * 42, 231, 4])
    oval(bank, red, [18, 14, 18], [side * 50, 238, 8], undefined, compact)
    batchStatic(bank)

    // Wooden locker-room bench sitting in front of each locker bank.
    const bench = group(room, [side * 238, 0, -88])
    shadow(bench, 110, 32)
    part(bench, new THREE.BoxGeometry(190, 12, 42), wood, [0, 38, 0])
    for (const bx of [-68, 68]) {
      part(bench, new THREE.BoxGeometry(12, 38, 34), paint('#2d313d'), [bx, 19, 0])
    }
    batchStatic(bench)
  }

  // Center spotlighted circular turntable podium for the player!
  const podium = group(room, [0, 0, 24])
  shadow(podium, 105, 50)
  const seg = compact ? 16 : 26
  part(podium, new THREE.CylinderGeometry(92, 98, 16, seg), paint('#2c3242'), [0, 8, 0])
  part(podium, new THREE.CylinderGeometry(84, 86, 14, seg), paint('#cf2e22'), [0, 23, 0])
  part(podium, new THREE.TorusGeometry(85, 4.5, 6, seg), brass, [0, 29, 0], [Math.PI / 2, 0, 0])
  part(podium, new THREE.TorusGeometry(93, 3.8, 6, seg), brass, [0, 15, 0], [Math.PI / 2, 0, 0])
  const spotMat = new THREE.MeshBasicMaterial({ color: '#ffdf6b', transparent: true, opacity: 0.24, depthWrite: false })
  part(podium, new THREE.RingGeometry(90, 130, seg), spotMat, [0, 1.2, 0], [-Math.PI / 2, 0, 0])
  batchStatic(podium)

  room.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.userData.staticBackdrop = true
  })

  // Hanging gym spotlight fixture perched above the "PLAYER LOCKER" sign.
  const lamp = group(room, [0, 515, 24])
  part(lamp, new THREE.CylinderGeometry(3, 3, 124, 6), paint('#242732'), [0, -62, 0])
  part(lamp, new THREE.ConeGeometry(40, 26, compact ? 10 : 18), brass, [0, -134, 0])
  oval(lamp, paint('#fff7bd', false), [16, 11, 16], [0, -145, 0], undefined, compact)
  if (!compact) {
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffe588',
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    part(lamp, new THREE.ConeGeometry(142, 270, 18, 1, true), beamMat, [0, -280, 0])
  }
  batchStatic(lamp)

  return {
    lamp,
    dispose() {
      for (const m of maps) m.dispose()
    },
  }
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
  const renderer = stageRenderer(compact, false, software, fail)
  box.append(renderer.canvas)

  let cue: LockerCue = initial
  let width = 0
  let height = 0
  let last = 0
  let frame = 0
  let dirty = true
  let disposed = false
  let visible = true
  let resizing = false
  let changed = 0
  let avgSpent = 0
  let frameDelay = 0
  let lastHopAt = initial.hopAt
  let hopBorn = -9
  const now = () => performance.now() / 1000

  let figure = buildPlayer(scene, 0, initial.outfit, compact)
  figure.root.position.set(0, 30, 24)
  figure.root.scale.setScalar(1.42)
  figure.root.rotation.y = (initial.angle * Math.PI) / 180
  figure.pose('calm', now())

  function invalidate() {
    dirty = true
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
    camera.fov = aspect < 0.85 ? 43 : 33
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
      figure = buildPlayer(scene, 0, next.outfit, compact)
      figure.root.position.set(0, 30, 24)
      figure.root.scale.setScalar(1.42)
      figure.root.rotation.y = currentYaw
      figure.pose('calm', now())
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
    const t = now()
    const still = reduce.matches
    const targetYaw = (cue.angle * Math.PI) / 180
    const spinning = Math.abs(figure.root.rotation.y - targetYaw) > 0.01
    const hopping = t - hopBorn < 0.45
    const active = resizing || spinning || hopping || t - changed < 1.1
    const parked = renderer.software && !active && t - changed > 2
    if (!still && !parked) frame = requestAnimationFrame(draw)
    const fps = renderer.software ? (active ? 12 : 4) : compact ? (active ? 26 : 14) : active ? 45 : 24
    if (!resizing && (!dirty || renderer.software) && last && t - last < Math.max(1 / fps, frameDelay) && frame) return

    if (resizing) {
      renderer.resize(width, height)
      resizing = false
    }
    const dt = still || !last || parked ? 0.016 : Math.min(t - last, 0.08)
    last = t
    dirty = false
    const time = still || parked ? 0 : t

    figure.root.rotation.y = still ? targetYaw : turn(figure.root.rotation.y, targetYaw, dt)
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
    else if (compact) frameDelay = avgSpent > 0.014 ? Math.min(0.12, avgSpent * 2.2) : 0
    if (!shown) {
      shown = true
      ready()
    }
    if (still && spinning && !frame) frame = requestAnimationFrame(draw)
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
    show,
    dispose() {
      disposed = true
      visible = false
      cancelAnimationFrame(frame)
      sizes.disconnect()
      visibility.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      reduce.removeEventListener('change', invalidate)
      interior.dispose()
      disposeModel(scene)
      renderer.dispose()
    },
  }
}
