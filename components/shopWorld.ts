import * as THREE from 'three'
import type { Outfit } from '@/lib/outfit'
import type { PowerupId, TrapId } from '@/lib/shop'
import { buildCon, type ConMood } from './conModel'
import { INK } from './normArt'
import { buildPlayer } from './playerModel'
import { batchStatic, disposeModel, group, oval, paint, part, patch, shadow, stroke } from './sculpt'
import { stageRenderer } from './stageRenderer'

export type ShopTab = 'gear' | 'traps' | 'powerups'
export type PreviewItem = TrapId | PowerupId

export type ShopCue = {
  tab: ShopTab
  outfit: Outfit
  previewItem: PreviewItem
  angle: number
  mood: ConMood
  reactAt: number
  saleAt: number
}

export type ShopWorld = {
  show: (cue: ShopCue) => void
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

function shopFont(size: number, weight = 800) {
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

function floorTexture(scale: number) {
  return canvasMap(1024, 768, scale, (c) => {
    c.fillStyle = '#c98245'
    c.fillRect(0, 0, 1024, 768)
    const rows = 12
    const rowH = 768 / rows
    for (let r = 0; r < rows; r++) {
      const y = r * rowH
      c.fillStyle = r % 2 ? '#c47b3d' : '#cf8a4b'
      c.fillRect(0, y, 1024, rowH)
      c.strokeStyle = '#73401f'
      c.lineWidth = 3
      c.beginPath()
      c.moveTo(0, y)
      c.lineTo(1024, y)
      c.stroke()
      const offset = (r % 3) * 90
      for (let x = offset; x < 1024; x += 220) {
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x, y + rowH)
        c.stroke()
      }
    }
    // Checkered pawn-shop brass & crimson border runner rug.
    c.fillStyle = '#9e2323'
    c.fillRect(262, 145, 500, 585)
    c.strokeStyle = '#ffcb47'
    c.lineWidth = 10
    c.strokeRect(278, 161, 468, 553)
    c.strokeStyle = INK
    c.lineWidth = 4
    c.strokeRect(262, 145, 500, 585)
    c.fillStyle = '#ffcb4748'
    for (let y = 220; y <= 650; y += 98) {
      c.beginPath()
      c.moveTo(512, y - 34)
      c.lineTo(580, y)
      c.lineTo(512, y + 34)
      c.lineTo(444, y)
      c.closePath()
      c.fill()
    }
  })
}

function backWallTexture(scale: number) {
  return canvasMap(1200, 680, scale, (c) => {
    // Warm back-alley brick upper wall with rich terracotta depth and vertical framing pilasters.
    const wallGrad = c.createLinearGradient(0, 0, 0, 460)
    wallGrad.addColorStop(0, '#5a231c')
    wallGrad.addColorStop(0.55, '#7e382b')
    wallGrad.addColorStop(1, '#682b22')
    c.fillStyle = wallGrad
    c.fillRect(0, 0, 1200, 460)
    const brickH = 38, brickW = 92
    for (let row = 0; row < 12; row++) {
      const y = row * brickH
      const shift = (row % 2) * (brickW / 2)
      for (let x = -brickW; x < 1200 + brickW; x += brickW) {
        const shade = ((row * 7 + Math.round(x / brickW) * 13) % 5)
        c.fillStyle = ['#873d2f', '#773328', '#944736', '#6b2d24', '#81392d'][Math.abs(shade)]
        c.fillRect(x + shift + 2, y + 2, brickW - 4, brickH - 4)
        c.fillStyle = 'rgba(255, 224, 168, 0.06)'
        c.fillRect(x + shift + 4, y + 3, brickW - 8, 4)
      }
    }
    // Framed dark mahogany corner columns for architectural depth.
    for (const px of [0, 1142]) {
      c.fillStyle = '#472114'
      c.fillRect(px, 95, 58, 365)
      c.strokeStyle = INK
      c.lineWidth = 4
      c.strokeRect(px, 95, 58, 365)
      c.fillStyle = '#d89b3c'
      c.fillRect(px + 8, 120, 42, 8)
    }
    // Warm golden spotlight cones over Conrad & the velvet display podium.
    const glowA = c.createRadialGradient(430, 210, 20, 430, 280, 340)
    glowA.addColorStop(0, '#ffe6a352')
    glowA.addColorStop(0.55, '#ffb74a1a')
    glowA.addColorStop(1, '#200c0800')
    c.fillStyle = glowA
    c.fillRect(0, 0, 1200, 460)

    const glowB = c.createRadialGradient(800, 175, 25, 800, 270, 390)
    glowB.addColorStop(0, '#ffec9e66')
    glowB.addColorStop(0.55, '#ffba4c26')
    glowB.addColorStop(1, '#1a090644')
    c.fillStyle = glowB
    c.fillRect(0, 0, 1200, 460)

    // Crimson & gold scalloped pawn-shop awning framing the upper back wall.
    const stripeW = 60
    for (let i = 0; i < 20; i++) {
      c.fillStyle = i % 2 === 0 ? '#b82520' : '#ffcf56'
      c.fillRect(i * stripeW, 0, stripeW, 108)
      c.beginPath()
      c.arc(i * stripeW + stripeW / 2, 108, stripeW / 2, 0, Math.PI)
      c.fill()
      c.strokeStyle = INK
      c.lineWidth = 3.5
      c.stroke()
    }

    // Dark mahogany wainscoting lower paneling + double brass chair rail.
    c.fillStyle = '#532917'
    c.fillRect(0, 456, 1200, 224)
    c.fillStyle = '#6a3821'
    for (let x = 24; x < 1180; x += 120) {
      c.fillRect(x, 480, 96, 174)
      c.strokeStyle = '#38190d'
      c.lineWidth = 4
      c.strokeRect(x, 480, 96, 174)
      c.strokeStyle = '#a4643144'
      c.lineWidth = 2
      c.strokeRect(x + 8, 488, 80, 158)
    }
    c.fillStyle = '#e3a53f'
    c.fillRect(0, 446, 1200, 16)
    c.strokeStyle = INK
    c.lineWidth = 4
    c.beginPath()
    c.moveTo(0, 446); c.lineTo(1200, 446)
    c.moveTo(0, 462); c.lineTo(1200, 462)
    c.stroke()
  })
}

function marqueeTexture(scale: number) {
  return canvasMap(720, 176, scale, (c) => {
    c.fillStyle = '#251a2c'
    c.fillRect(0, 0, 720, 176)
    const bgGrad = c.createLinearGradient(0, 14, 0, 162)
    bgGrad.addColorStop(0, '#c83024')
    bgGrad.addColorStop(1, '#991e1a')
    c.fillStyle = bgGrad
    c.fillRect(14, 14, 692, 148)
    c.strokeStyle = '#ffcb47'
    c.lineWidth = 6
    c.strokeRect(18, 18, 684, 140)
    for (let x = 34; x <= 686; x += 40) {
      for (const y of [16, 160]) {
        c.beginPath()
        c.arc(x, y, 7, 0, Math.PI * 2)
        c.fillStyle = '#fff5a6'
        c.fill()
        c.strokeStyle = INK
        c.lineWidth = 2.2
        c.stroke()
      }
    }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = shopFont(42, 800)
    c.lineJoin = 'round'
    c.lineWidth = 9
    c.strokeStyle = INK
    c.strokeText("CONRAD'S LEGIT SHOP", 360, 74)
    c.fillStyle = '#ffe25e'
    c.fillText("CONRAD'S LEGIT SHOP", 360, 74)

    c.save()
    c.translate(360, 128)
    c.rotate(-0.022)
    c.fillStyle = '#fff3c4'
    c.fillRect(-162, -17, 324, 34)
    c.strokeStyle = INK
    c.lineWidth = 3.5
    c.strokeRect(-162, -17, 324, 34)
    c.font = shopFont(17, 800)
    c.fillStyle = '#241815'
    c.fillText('100% DEFINITELY NOT STOLEN', 0, 1)
    c.restore()
  })
}

function posterTexture(title: string, sub: string, bg: string, accent: string, symbol: string, scale: number) {
  return canvasMap(220, 270, scale, (c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, 220, 270)
    c.strokeStyle = INK
    c.lineWidth = 8
    c.strokeRect(4, 4, 212, 262)
    c.fillStyle = accent
    c.fillRect(16, 18, 188, 56)
    c.strokeStyle = INK
    c.lineWidth = 4
    c.strokeRect(16, 18, 188, 56)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = shopFont(23, 800)
    c.fillStyle = '#fffaf0'
    c.fillText(title, 110, 48)
    c.beginPath()
    c.arc(110, 146, 48, 0, Math.PI * 2)
    c.fillStyle = '#fff5d1'
    c.fill()
    c.stroke()
    c.font = shopFont(38, 800)
    c.fillStyle = accent
    c.fillText(symbol, 110, 150)
    c.font = shopFont(17, 800)
    c.fillStyle = INK
    c.fillText(sub, 110, 228)
  })
}

function neonSignTexture(scale: number) {
  return canvasMap(260, 104, scale, (c) => {
    c.fillStyle = '#201528'
    c.fillRect(0, 0, 260, 104)
    c.strokeStyle = '#ff6b35'
    c.lineWidth = 7
    c.strokeRect(8, 8, 244, 88)
    c.strokeStyle = '#ffdf66'
    c.lineWidth = 3
    c.strokeRect(16, 16, 228, 72)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = shopFont(32, 800)
    c.lineJoin = 'round'
    c.lineWidth = 5
    c.strokeStyle = '#6e2112'
    c.strokeText('100% LEGIT', 130, 54)
    c.fillStyle = '#ffec7a'
    c.fillText('100% LEGIT', 130, 54)
  })
}

/** Build a large, detailed 3D showcase prop for Traps and Daily Power-Ups on the velvet podium! */
function buildShowcaseProp(item: PreviewItem, compact: boolean) {
  const root = new THREE.Group()
  const seg = compact ? 10 : 18
  const brass = paint('#ffc441')
  const red = paint('#d93424')
  const dark = paint('#2a2233')

  if (item === 'duck') {
    const yellow = paint('#ffda3b')
    const orange = paint('#ff7c24')
    const white = paint('#fffdf2', false)
    // Chunky glossy rubber duck!
    oval(root, yellow, [36, 26, 42], [0, 32, -4], undefined, compact)
    oval(root, yellow, [24, 14, 28], [-22, 34, -2], [0, 0, 0.28], compact)
    oval(root, yellow, [24, 14, 28], [22, 34, -2], [0, 0, -0.28], compact)
    // Tail tuft.
    oval(root, yellow, [14, 14, 18], [0, 44, -40], [-0.45, 0, 0], compact)
    // Head + cheeky eyes + bill.
    oval(root, yellow, [25, 25, 25], [0, 66, 18], undefined, compact)
    oval(root, orange, [15, 7.5, 16], [0, 62, 42], [0.08, 0, 0], compact)
    for (const s of [-1, 1]) {
      oval(root, dark, [4.6, 5.2, 4], [s * 11, 72, 39], undefined, compact)
      oval(root, white, [1.7, 1.7, 1.5], [s * 10, 73.8, 42], undefined, compact)
    }
    // Red shady bow tie around duck's neck!
    for (const s of [-1, 1]) patch(root, red, [s * 8, 46, 32], [0, 0], [s * 10, 6], [s * 10, -6])
    oval(root, red, [4, 4, 4], [0, 46, 33], undefined, compact)
  } else if (item === 'ink') {
    // Classic cartoon bomb, packed with ink: glossy dark shell, violet ink
    // oozing from the collar, a drop emblem, and a lit fuse.
    const shell = paint('#2a2140')
    const gloss = paint('#7564b0', false)
    const ink = paint('#8b3ff5')
    const inkDeep = paint('#5a1fb0', false)
    const steel = paint('#a4adbd')
    const steelDark = paint('#6d7486', false)
    const fuse = paint('#ead6a8')
    const cream = paint('#fff4e4')
    const flame = paint('#ff6a1f')
    const spark = paint('#ffe14a', false)

    oval(root, shell, [37, 37, 37], [0, 44, 0], undefined, compact)
    // Highlights.
    oval(root, gloss, [9, 15, 4], [-15, 58, 30], [0.3, -0.45, 0.4], compact)
    oval(root, cream, [3.2, 3.2, 2], [-21, 67, 27], undefined, compact)

    // Ink pooled around the collar, with drips running down the shell.
    oval(root, ink, [24, 6, 24], [0, 77, 0], undefined, compact)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35
      const len = 9 + (i * 7) % 9
      const drip = group(root, [Math.sin(a) * 30, 64, Math.cos(a) * 30])
      drip.rotation.set(-0.58 * Math.cos(a), 0, 0.58 * Math.sin(a))
      oval(drip, ink, [5, len, 4.5], [0, -len * 0.55, 0], undefined, compact)
      oval(drip, ink, [6.2, 6.6, 5.8], [0, -len * 1.1, 0], undefined, compact)
    }

    // Ink drop emblem on the front.
    patch(root, cream, [0, 38, 36.4], [0, 13], [-8, 0], [-7, -7], [0, -10], [7, -7], [8, 0])
    patch(root, inkDeep, [0, 37, 36.9], [0, 8], [-4.6, 0], [-4, -4.2], [0, -6], [4, -4.2], [4.6, 0])

    // Steel collar and cap.
    part(root, new THREE.CylinderGeometry(13, 15, 13, seg), steel, [0, 83, 0])
    part(root, new THREE.TorusGeometry(13.4, 2.6, 6, seg), steelDark, [0, 89.5, 0], [Math.PI / 2, 0, 0])
    part(root, new THREE.CylinderGeometry(8, 9, 4, seg), steelDark, [0, 91, 0])

    // Curving fuse and a spiky spark.
    stroke(root, fuse, 3.4, [0, 92, 0], [3, 101, 2], [11, 108, 4], [21, 109, 4], [28, 104, 3])
    const tipAt: [number, number, number] = [29, 103, 3]
    oval(root, flame, [8, 8, 8], tipAt, undefined, compact)
    oval(root, spark, [4.6, 4.6, 4.6], tipAt, undefined, compact)
    const ray = new THREE.ConeGeometry(2, 11, 5)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      part(root, ray, spark, [tipAt[0] + Math.cos(a) * 10, tipAt[1] + Math.sin(a) * 10, tipAt[2]], [0, 0, a - Math.PI / 2])
    }
  } else if (item === 'cipher') {
    const obsidian = paint('#2b243b')
    const cyan = paint('#52f2ff', false)
    // Floating cursed Wingdings hex cube + orbiting golden rune rings!
    const cube = group(root, [0, 62, 0])
    cube.rotation.set(0.45, 0.55, 0.22)
    part(cube, new THREE.BoxGeometry(52, 52, 52), obsidian)
    // Glowing rune markings on the cube faces.
    patch(cube, cyan, [0, 0, 27], [-14, 14], [14, 14], [0, -16])
    patch(cube, cyan, [0, 0, -27], [-12, -12], [12, -12], [12, 12], [-12, 12])
    oval(cube, brass, [10, 10, 3], [27, 0, 0], [0, Math.PI / 2, 0], compact)
    oval(cube, brass, [10, 10, 3], [-27, 0, 0], [0, Math.PI / 2, 0], compact)
    part(root, new THREE.TorusGeometry(48, 3.4, 6, seg), brass, [0, 62, 0], [1.15, 0.35, 0])
    part(root, new THREE.TorusGeometry(42, 2.8, 6, seg), paint('#8a52ff'), [0, 62, 0], [-0.95, 0.5, 0.3])
  } else if (item === 'steal') {
    const face = paint('#fff9e8')
    // Chunky crimson-and-brass Time Thief alarm clock!
    part(root, new THREE.CylinderGeometry(38, 38, 24, seg), red, [0, 56, 0], [Math.PI / 2, 0, 0])
    part(root, new THREE.TorusGeometry(37, 4.5, 6, seg), brass, [0, 56, 11])
    part(root, new THREE.CylinderGeometry(32, 32, 4, seg), face, [0, 56, 12], [Math.PI / 2, 0, 0])
    // Clock hands + red center pin.
    part(root, new THREE.BoxGeometry(4.5, 22, 4), dark, [0, 64, 15])
    part(root, new THREE.BoxGeometry(18, 4.5, 4), red, [7, 56, 16])
    oval(root, brass, [5, 5, 4], [0, 56, 17], undefined, compact)
    // Twin brass alarm bells + little legs!
    for (const s of [-1, 1]) {
      oval(root, brass, [14, 12, 14], [s * 28, 92, 0], [0, 0, -s * 0.45], compact)
      part(root, new THREE.CylinderGeometry(4, 5, 16, 8), brass, [s * 22, 18, 0], [0, 0, s * 0.35])
    }
    part(root, new THREE.CylinderGeometry(3, 3, 18, 8), brass, [0, 96, 0])
    oval(root, brass, [7, 7, 7], [0, 105, 0], undefined, compact)
  } else if (item === 'quake') {
    // Chunky cartoon Seismic War-Mallet with glowing magma bands & shockwave rings (smooth curved geometry, zero box outline artifacts).
    const iron = paint('#3b3547')
    const steel = paint('#6d687d', false)
    const handle = paint('#8a4e26')
    const magma = new THREE.MeshBasicMaterial({ color: '#ff7d1c' })
    const core = new THREE.MeshBasicMaterial({ color: '#ffea63' })
    // Tilted heavy mallet slamming into the podium!
    const mallet = group(root, [0, 48, 0])
    mallet.rotation.z = -0.32
    // Wooden handle + brass pommel
    part(mallet, new THREE.CylinderGeometry(7.5, 9, 64, seg), handle, [0, -18, 0])
    oval(mallet, brass, [10.5, 7, 10.5], [0, -49, 0], undefined, compact)
    part(mallet, new THREE.CylinderGeometry(10, 10, 10, seg), brass, [0, 10, 0])
    // Rounded cylindrical mallet head + end-cap shock rims
    part(mallet, new THREE.CylinderGeometry(23, 23, 66, seg), iron, [0, 26, 0], [0, 0, Math.PI / 2])
    for (const sx of [-31, 31]) {
      oval(mallet, steel, [6, 22, 22], [sx, 26, 0], undefined, compact)
      part(mallet, new THREE.TorusGeometry(23.5, 3.6, 8, seg), brass, [sx * 0.72, 26, 0], [0, Math.PI / 2, 0])
    }
    // Glowing seismic energy ring around the mallet waist
    part(mallet, new THREE.TorusGeometry(23.6, 4.2, 8, seg), magma, [0, 26, 0], [0, Math.PI / 2, 0])
    oval(mallet, core, [6, 10, 4], [0, 26, 24.5], undefined, compact)
    // Glowing shockwave rings radiating across the podium floor!
    part(root, new THREE.TorusGeometry(36, 3.4, 8, seg), core, [0, 10, 0], [Math.PI / 2, 0, 0])
    part(root, new THREE.TorusGeometry(52, 2.8, 8, seg), magma, [0, 8, 0], [Math.PI / 2, 0, 0])
  } else if (item === 'blind') {
    // Blackout Lights-Out lantern with dimmed purple glass and crimson X slash!
    const obsidian = paint('#241c30')
    const dimBulb = paint('#ffd54f')
    part(root, new THREE.CylinderGeometry(28, 34, 12, seg), brass, [0, 18, 0])
    part(root, new THREE.CylinderGeometry(24, 24, 48, seg), obsidian, [0, 48, 0])
    oval(root, dimBulb, [16, 18, 16], [0, 48, 14], undefined, compact)
    part(root, new THREE.ConeGeometry(34, 20, seg), brass, [0, 82, 0])
    part(root, new THREE.TorusGeometry(10, 3, 6, seg), brass, [0, 96, 0])
    part(root, new THREE.BoxGeometry(46, 6, 6), red, [0, 48, 28], [0, 0, 0.72])
    part(root, new THREE.BoxGeometry(46, 6, 6), red, [0, 48, 28], [0, 0, -0.72])
  } else if (item === 'scramble') {
    // Whirlwind of tumbling 3D keyboard keycaps around a golden chaos core!
    const keyCream = paint('#fff7e2')
    const keyGold = paint('#ffcf43')
    const keyOrange = paint('#ff7c2b')
    oval(root, brass, [16, 16, 16], [0, 56, 0], undefined, compact)
    const keys: [THREE.MeshLambertMaterial, [number, number, number], [number, number, number]][] = [
      [keyGold, [-24, 72, 16], [0.4, 0.5, -0.35]],
      [keyCream, [26, 66, 12], [-0.35, -0.5, 0.4]],
      [keyOrange, [0, 34, 22], [0.5, 0.2, 0.28]],
      [keyCream, [-18, 42, -16], [-0.4, 0.6, 0.3]],
      [keyGold, [20, 82, -12], [0.3, -0.4, -0.45]],
    ]
    const capGeom = new THREE.BoxGeometry(24, 16, 24)
    for (const [mat, pos, rot] of keys) {
      part(root, capGeom, mat, pos, rot)
    }
    part(root, new THREE.TorusGeometry(42, 2.8, 6, seg), brass, [0, 56, 0], [1.1, 0.4, 0])
  } else if (item === 'truth') {
    const wood = paint('#7a4321')
    const glass = paint('#8cefff')
    const glint = paint('#ffffff', false)
    // Big gleaming golden Truth Lens magnifying glass!
    const tilted = group(root, [0, 60, 0])
    tilted.rotation.z = -0.28
    part(tilted, new THREE.TorusGeometry(34, 6.5, 8, seg), brass, [0, 22, 0])
    part(tilted, new THREE.CylinderGeometry(30, 30, 5, seg), glass, [0, 22, 0], [Math.PI / 2, 0, 0])
    oval(tilted, glint, [10, 4.5, 3], [-12, 34, 4], [0, 0, 0.55], compact)
    part(tilted, new THREE.CylinderGeometry(7, 8.5, 46, seg), wood, [0, -32, 0])
    part(tilted, new THREE.CylinderGeometry(8.5, 8.5, 8, seg), brass, [0, -12, 0])
    oval(tilted, brass, [8.5, 6, 8.5], [0, -56, 0], undefined, compact)
  } else if (item === 'serum') {
    // Truth serum: glowing emerald potion flask with cork stopper and rising bubbles!
    const cork = paint('#b97e42')
    const potion = paint('#22d97e')
    const glow = paint('#a8ffcb', false)
    const rim = paint('#d8f8ff')
    const bottle = group(root, [0, 56, 0])
    bottle.rotation.z = 0.1
    oval(bottle, potion, [32, 30, 32], [0, -8, 0], undefined, compact)
    oval(bottle, glow, [10, 14, 6], [-13, -4, 24], [0, 0, 0.3], compact)
    part(bottle, new THREE.CylinderGeometry(11, 14, 22, seg), rim, [0, 26, 0])
    part(bottle, new THREE.TorusGeometry(13.5, 3.2, 8, seg), rim, [0, 36, 0], [Math.PI / 2, 0, 0])
    part(bottle, new THREE.CylinderGeometry(9.5, 8.5, 13, seg), cork, [0, 44, 0])
    oval(bottle, glow, [4, 4, 4], [10, 4, 18], undefined, compact)
    oval(bottle, glow, [3, 3, 3], [4, 16, 12], undefined, compact)
  } else {
    // Prank shield: riveted cobalt-blue & gold buckler with lightning emblem!
    const blue = paint('#2f7fd4')
    const shieldGroup = group(root, [0, 60, 0])
    part(shieldGroup, new THREE.CylinderGeometry(42, 42, 10, seg), blue, [0, 0, 0], [Math.PI / 2, 0, 0])
    part(shieldGroup, new THREE.TorusGeometry(41, 5.5, 8, seg), brass, [0, 0, 3])
    // Raised golden lightning bolt crest in the center!
    patch(shieldGroup, brass, [0, 0, 8], [2, 24], [-15, -2], [-2, -2], [-8, -24], [16, 4], [3, 4], [10, 24])
    // Corner brass rivets.
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      oval(shieldGroup, brass, [3.5, 3.5, 3], [Math.cos(a) * 32, Math.sin(a) * 32, 6], undefined, compact)
    }
  }

  batchStatic(root)
  return root
}

function buildInterior(scene: THREE.Scene, compact: boolean) {
  const room = group(scene)
  const scale = compact ? 0.5 : 1
  const maps: THREE.Texture[] = []
  const track = (m: THREE.Texture) => { maps.push(m); return m }

  const floorMat = new THREE.MeshBasicMaterial({ map: track(floorTexture(scale)) })
  part(room, new THREE.PlaneGeometry(1560, 1120), floorMat, [0, 0, 80], [-Math.PI / 2, 0, 0])

  const wallMat = new THREE.MeshBasicMaterial({ map: track(backWallTexture(scale)) })
  part(room, new THREE.PlaneGeometry(1560, 760), wallMat, [0, 350, -250])

  const sideMat = paint('#693125', false)
  part(room, new THREE.PlaneGeometry(920, 760), sideMat, [-550, 350, 110], [0, Math.PI / 2 - 0.12, 0])
  part(room, new THREE.PlaneGeometry(920, 760), sideMat, [550, 350, 110], [0, -Math.PI / 2 + 0.12, 0])

  // Hanging marquee sign positioned cleanly left of the podium lamp so the text is never obstructed!
  const signMat = new THREE.MeshBasicMaterial({ map: track(marqueeTexture(scale)) })
  const signFrame = group(room, [8, 314, -238])
  part(signFrame, new THREE.BoxGeometry(398, 102, 14), paint('#3d2214'), [0, 0, -4])
  part(signFrame, new THREE.PlaneGeometry(382, 92), signMat, [0, 0, 4])
  for (const x of [-164, 164]) {
    part(signFrame, new THREE.CylinderGeometry(2.8, 2.8, 130, 6), paint('#2c2426'), [x, 112, -4])
  }

  // Draped warm carnival bulb string lights across the upper room (batched into one bulb draw call).
  const bulbs = group(room)
  const cordMat = paint('#2a2024', false)
  const bulbMat = paint('#fff4a3', false)
  const cordPts: [number, number, number][] = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    const x = -420 + t * 840
    const sag = Math.sin(t * Math.PI) * 34
    const y = 398 - sag
    cordPts.push([x, y, -210])
    if (i > 0 && i < 10) {
      oval(bulbs, bulbMat, [5.5, 7, 5.5], [x, y - 9, -208], undefined, compact)
    }
  }
  stroke(bulbs, cordMat, 1.8, ...cordPts)
  batchStatic(bulbs)

  // Wall posters & glowing neon sign tucked neatly inside the showroom frame.
  const refundMat = new THREE.MeshBasicMaterial({ map: track(posterTexture('NO REFUNDS', 'ALL SALES FINAL', '#fff2c4', '#c92c22', '0%', scale)) })
  const leftPoster = part(room, new THREE.PlaneGeometry(86, 106), refundMat, [-264, 258, -242])
  leftPoster.rotation.z = 0.06
  const neonMat = new THREE.MeshBasicMaterial({ map: track(neonSignTexture(scale)) })
  const neonSign = part(room, new THREE.PlaneGeometry(114, 48), neonMat, [252, 264, -240])
  neonSign.rotation.z = -0.05

  const wood = paint('#8a4e26')
  const woodTop = paint('#b66e39')
  const woodDark = paint('#5e3217', false)
  const brass = paint('#ffc441')
  const red = paint('#d93424')
  const duckYellow = paint('#ffda3b')
  const inkPurple = paint('#3f2957')
  const shieldBlue = paint('#3684d6')

  // Left shelf behind Conrad: duck trap + ink bomb + trap crate.
  const leftShelf = group(room, [-266, 156, -214])
  part(leftShelf, new THREE.BoxGeometry(162, 12, 46), woodTop)
  for (const x of [-62, 62]) part(leftShelf, new THREE.BoxGeometry(10, 26, 36), wood, [x, -18, -4])
  const duck = group(leftShelf, [-44, 18, 2])
  oval(duck, duckYellow, [15, 11, 13], [0, 0, 0], undefined, compact)
  oval(duck, duckYellow, [9.5, 9.5, 9.5], [9, 12, 2], undefined, compact)
  oval(duck, paint('#ff7c24'), [7, 3.2, 4.5], [17, 11, 2], undefined, compact)
  const flask = group(leftShelf, [12, 18, 4])
  oval(flask, inkPurple, [14, 14, 14], [0, 0, 0], undefined, compact)
  oval(flask, paint('#8b3ff5'), [9, 3, 9], [0, 12, 0], undefined, compact)
  part(flask, new THREE.CylinderGeometry(5, 6, 6, compact ? 8 : 14), paint('#a4adbd'), [0, 15, 0])
  oval(flask, paint('#ffcf44'), [3.5, 3.5, 3.5], [6, 22, 0], undefined, compact)
  part(leftShelf, new THREE.BoxGeometry(34, 28, 30), red, [54, 20, 0])
  batchStatic(leftShelf)

  // Right shelf behind podium: Truth lens + Truth serum + Prank shield.
  const rightShelf = group(room, [286, 156, -214])
  part(rightShelf, new THREE.BoxGeometry(178, 12, 46), woodTop)
  for (const x of [-68, 68]) part(rightShelf, new THREE.BoxGeometry(10, 26, 36), wood, [x, -18, -4])
  const lens = group(rightShelf, [-52, 26, 4])
  lens.rotation.z = -0.25
  part(lens, new THREE.TorusGeometry(15, 3.5, 6, compact ? 14 : 22), brass, [0, 8, 0])
  oval(lens, paint('#a6eeff'), [13, 13, 2], [0, 8, 0], undefined, compact)
  part(lens, new THREE.CylinderGeometry(3.2, 3.6, 20, 8), wood, [0, -14, 0])
  const serumProp = group(rightShelf, [2, 20, 4])
  oval(serumProp, paint('#22d97e'), [13, 12, 13], [0, 0, 0], undefined, compact)
  part(serumProp, new THREE.CylinderGeometry(5, 6, 10, compact ? 8 : 12), paint('#d8f8ff'), [0, 13, 0])
  part(serumProp, new THREE.CylinderGeometry(4.5, 4, 6, compact ? 8 : 12), paint('#b97e42'), [0, 20, 0])
  const shield = group(rightShelf, [54, 26, 4])
  part(shield, new THREE.CylinderGeometry(20, 20, 5, compact ? 10 : 18), shieldBlue, [0, 0, 0], [Math.PI / 2, 0, 0])
  part(shield, new THREE.TorusGeometry(19, 2.8, 6, compact ? 12 : 20), brass, [0, 0, 2.4])
  oval(shield, brass, [5.5, 5.5, 3.5], [0, 0, 3.5], undefined, compact)
  batchStatic(rightShelf)

  // Stacked shady crates in corners.
  const crateMat = paint('#c79156')
  const leftCrates = group(room, [-326, 0, -165])
  part(leftCrates, new THREE.BoxGeometry(74, 62, 66), crateMat, [0, 31, 0])
  const topCrate = part(leftCrates, new THREE.BoxGeometry(58, 50, 54), paint('#d69f62'), [8, 86, 4])
  topCrate.rotation.y = 0.22
  batchStatic(leftCrates)

  const rightCrates = group(room, [336, 0, -165])
  part(rightCrates, new THREE.BoxGeometry(72, 58, 64), crateMat, [0, 29, 0])
  batchStatic(rightCrates)

  // Conrad's grand mahogany pawn-shop counter with recessed velvet trophy display window!
  const counter = group(room, [-114, 0, 28])
  shadow(counter, 132, 48)
  part(counter, new THREE.BoxGeometry(210, 62, 58), wood, [0, 31, 0])
  part(counter, new THREE.BoxGeometry(228, 12, 72), woodTop, [0, 66, 2])
  // Left recessed wood panel + crooked yellow bargain sticker.
  patch(counter, woodDark, [-56, 31, 29.5], [-40, -19], [40, -19], [40, 19], [-40, 19])
  patch(counter, wood, [-56, 31, 30.2], [-34, -14], [34, -14], [34, 14], [-34, 14])
  const tag = group(counter, [-56, 34, 31.8])
  tag.rotation.z = -0.14
  patch(tag, paint('#ffdf4f'), [0, 0, 0], [-18, -11], [18, -11], [18, 11], [-18, 11])
  oval(tag, red, [2.6, 2.6, 1.6], [0, 8, 1.2], undefined, compact)
  batchStatic(tag)

  // Right brass-framed velvet glass showcase pane built right into the counter front!
  patch(counter, brass, [52, 31, 29.6], [-44, -21], [44, -21], [44, 21], [-44, 21])
  patch(counter, paint('#3b1822', false), [52, 31, 30.4], [-38, -16], [38, -16], [38, 16], [-38, 16])
  // Tiny velvet cushion & gold gem displayed inside the counter showcase!
  oval(counter, red, [18, 6, 4], [52, 22, 31.2], undefined, compact)
  oval(counter, brass, [9, 10, 4], [52, 33, 31.5], undefined, compact)
  // Diagonal glass reflection shine across the showcase pane.
  stroke(counter, paint('#fff7df88', false), 2.2, [26, 42, 32], [44, 20, 32])
  stroke(counter, paint('#fff7df66', false), 1.4, [42, 42, 32], [58, 22, 32])

  // Vintage brass cash register sitting on the left end of Conrad's counter.
  const reg = group(counter, [-78, 72, 2])
  reg.rotation.y = 0.26
  part(reg, new THREE.BoxGeometry(44, 14, 36), paint('#b88224'), [0, 7, 0])
  part(reg, new THREE.BoxGeometry(40, 28, 28), brass, [0, 24, -4])
  for (let i = -1; i <= 1; i++) {
    oval(reg, paint('#fffdf2'), [3.2, 2.2, 3.2], [i * 9, 17, 13], undefined, compact)
  }
  batchStatic(reg)
  // Animated register marquee flag that springs up on every sale!
  const regFlag = group(reg, [0, 44, -8])
  part(regFlag, new THREE.BoxGeometry(34, 14, 6), paint('#221b20'))
  part(regFlag, new THREE.BoxGeometry(26, 9, 4), paint('#fff6c7'), [0, 0, 3.4])
  batchStatic(regFlag)

  // Gleaming stacks of gold Heat coins on Conrad's counter.
  const coinGeom = new THREE.CylinderGeometry(8.5, 8.5, 3.2, compact ? 8 : 14)
  for (let i = 0; i < 4; i++) {
    part(counter, coinGeom, brass, [76 + (i % 2) * 2, 74 + i * 3.5, 10])
  }
  part(counter, coinGeom, brass, [95, 74, 14])
  part(counter, coinGeom, brass, [94, 77.5, 13])
  batchStatic(counter)

  // Spotlighted circular velvet-and-brass fitting podium on the right.
  const podium = group(room, [122, 0, 36])
  shadow(podium, 90, 44)
  const seg = compact ? 14 : 24
  part(podium, new THREE.CylinderGeometry(76, 82, 14, seg), wood, [0, 7, 0])
  part(podium, new THREE.CylinderGeometry(70, 72, 12, seg), paint('#b82424'), [0, 20, 0])
  part(podium, new THREE.TorusGeometry(71, 4, 5, seg), brass, [0, 25, 0], [Math.PI / 2, 0, 0])
  part(podium, new THREE.TorusGeometry(77, 3.4, 5, seg), brass, [0, 13, 0], [Math.PI / 2, 0, 0])
  // Warm golden spotlight glow ring on the floor around the podium + VIP brass stanchions!
  const spotMat = new THREE.MeshBasicMaterial({ color: '#ffdf6b', transparent: true, opacity: 0.24, depthWrite: false })
  part(podium, new THREE.RingGeometry(74, 110, seg), spotMat, [0, 1.2, 0], [-Math.PI / 2, 0, 0])
  for (const sx of [-98, 98]) {
    part(podium, new THREE.CylinderGeometry(11, 13, 6, 10), brass, [sx, 3, -24])
    part(podium, new THREE.CylinderGeometry(3.2, 3.2, 58, 8), brass, [sx, 33, -24])
    oval(podium, brass, [6.5, 6.5, 6.5], [sx, 65, -24], undefined, compact)
  }
  stroke(podium, red, 3.8, [-96, 56, -24], [-48, 38, -28], [0, 32, -30], [48, 38, -28], [96, 56, -24])
  batchStatic(podium)

  // Mark static shop interior meshes so software Canvas3d caches them into one offscreen backdrop!
  room.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.parent !== regFlag) {
      obj.userData.staticBackdrop = true
    }
  })

  // Hanging overhead brass lamp positioned clear of the marquee sign, swaying gently above the podium.
  const lamp = group(room, [148, 430, 36])
  part(lamp, new THREE.CylinderGeometry(2.5, 2.5, 132, 6), paint('#282022'), [0, -66, 0])
  part(lamp, new THREE.ConeGeometry(34, 24, compact ? 10 : 18), brass, [0, -138, 0])
  oval(lamp, paint('#fff7bd', false), [14, 10, 14], [0, -148, 0], undefined, compact)
  if (!compact) {
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffe588',
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    part(lamp, new THREE.ConeGeometry(126, 260, 18, 1, true), beamMat, [0, -278, 0])
  }
  batchStatic(lamp)

  // Floating warm golden dust motes drifting in the shop spotlight.
  const moteGeom = new THREE.OctahedronGeometry(2.6)
  const moteMat = new THREE.MeshBasicMaterial({ color: '#ffea94' })
  const motes = Array.from({ length: compact ? 5 : 10 }, (_, i) => {
    const bit = part(room, moteGeom, moteMat)
    return { bit, seed: i * 1.73, x: -160 + (i * 63) % 390, z: -40 + (i * 41) % 130 }
  })

  let ringAt = -10
  return {
    lamp,
    ring(t: number) { ringAt = t },
    animate(t: number, still: boolean) {
      lamp.rotation.z = still ? 0 : Math.sin(t * 1.15) * 0.04
      const pop = !still && t - ringAt < 0.75 ? Math.sin(Math.max(0, (t - ringAt) / 0.75) * Math.PI) : 0
      regFlag.position.y = 44 + pop * 16
      for (const m of motes) {
        if (still) { m.bit.visible = false; continue }
        m.bit.visible = true
        const p = (t * 0.14 + m.seed) % 1
        m.bit.position.set(m.x + Math.sin(t * 0.9 + m.seed) * 18, 60 + p * 230, m.z)
        m.bit.scale.setScalar(0.5 + Math.sin(p * Math.PI) * 0.85)
      }
    },
    dispose() {
      for (const m of maps) m.dispose()
    },
  }
}

export function createShopWorld(box: HTMLElement, ready: () => void, fail: () => void, software: boolean): ShopWorld {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const compact = matchMedia('(pointer: coarse), (max-width: 700px)').matches
  const sightline = box.closest('.shop-page')?.querySelector<HTMLElement>('.shop-sightline') ?? null
  const bubble = sightline?.querySelector<HTMLElement>('.con-bubble') ?? null
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#5a2920')

  const camera = new THREE.PerspectiveCamera(34, 1, 10, 3500)
  const key = new THREE.DirectionalLight(0xfff5e6, 2.25)
  key.position.set(-2, 7, 6)
  const rim = new THREE.DirectionalLight(0xffd280, 2.15)
  rim.position.set(4, 5, -5)
  scene.add(new THREE.HemisphereLight(0xfff4e0, 0x9c5b40, 1.75), key, rim)

  const interior = buildInterior(scene, compact)
  const conrad = buildCon(scene, compact)
  conrad.root.position.set(-114, 22, -16)
  conrad.root.rotation.y = 0.22

  let player: ReturnType<typeof buildPlayer> | undefined
  let currentOutfit: Outfit | undefined
  let showcase: THREE.Group | undefined
  let currentItem: PreviewItem | undefined

  const sparkGeom = new THREE.OctahedronGeometry(6.5)
  const sparkMats = ['#ffcb32', '#f4531c', '#fff6bd'].map(color => paint(color))
  const sparks = Array.from({ length: 18 }, (_, i) => {
    const bit = part(scene, sparkGeom, sparkMats[i % 3])
    bit.visible = false
    return { bit, velocity: new THREE.Vector3(), born: -9 }
  })
  let sparksShown = false

  const renderer = stageRenderer(compact, false, software, fail)
  box.append(renderer.canvas)

  let cue: ShopCue | null = null
  let width = 0, height = 0, resizing = false
  let last = 0, frame = 0, changed = 0, frameDelay = 0, avgSpent = 0
  let visible = true, dirty = true, disposed = false, shown = false
  let lastReact = -1, lastSale = -1
  let camX = 0, camTargetX = 0, camFocusY = 142
  let anchor: { left: number; top: number; width: number; height: number; bw: number; bh: number } | null = null
  let lastBX = '', lastBY = '', lastTail = ''
  const crown = new THREE.Vector3()
  const now = () => performance.now() / 1000

  function invalidate() {
    dirty = true
    if (!frame && visible && !document.hidden && !disposed) frame = requestAnimationFrame(draw)
  }

  function celebrate() {
    if (reduce.matches) return
    const born = now()
    interior.ring(born)
    for (let i = 0; i < sparks.length; i++) {
      const spark = sparks[i]
      const originX = i % 2 === 0 ? -110 : 122
      spark.bit.position.set(originX, 178, 20)
      spark.velocity.set((Math.random() - 0.5) * 420, 160 + Math.random() * 240, (Math.random() - 0.5) * 260)
      spark.born = born
    }
    sparksShown = true
    player?.pose('won', born)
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
    const stageRect = box.getBoundingClientRect()
    const safeRect = sightline?.getBoundingClientRect() ?? stageRect
    const safeW = Math.max(1, safeRect.width)
    const safeH = Math.max(1, safeRect.height)
    const centerX = safeRect.left - stageRect.left + safeW / 2
    const centerY = safeRect.top - stageRect.top + safeH / 2
    const safeAspect = safeW / safeH
    anchor = {
      left: safeRect.left - stageRect.left,
      top: safeRect.top - stageRect.top,
      width: safeW,
      height: safeH,
      bw: bubble?.offsetWidth || 260,
      bh: bubble?.offsetHeight || 48,
    }

    const distance = 940
    const needSpanY = Math.max(380, 535 / Math.max(0.55, safeAspect))
    const fullSpanY = needSpanY * (height / safeH)
    camera.aspect = width / height
    camera.fov = 2 * Math.atan(fullSpanY / (2 * distance)) * 180 / Math.PI
    camera.setViewOffset(width, height, width / 2 - centerX, height / 2 - centerY, width, height)
    camera.updateProjectionMatrix()
    camFocusY = safeAspect < 1.05 ? 152 : 144
    invalidate()
  }

  function show(next: ShopCue) {
    cue = next
    changed = now()
    camTargetX = next.tab === 'gear' ? 6 : 2

    if (next.tab === 'gear') {
      // Show player character on velvet podium.
      if (showcase) {
        scene.remove(showcase)
        disposeModel(showcase)
        showcase = undefined
        currentItem = undefined
      }
      if (!player || !currentOutfit || !sameOutfit(next.outfit, currentOutfit)) {
        const yaw = player?.root.rotation.y ?? -0.22
        if (player) {
          scene.remove(player.root)
          disposeModel(player.root)
        }
        player = buildPlayer(scene, 0, next.outfit, compact)
        player.root.position.set(122, 26, 36)
        player.root.scale.setScalar(1.06)
        player.root.rotation.y = yaw
        player.pose('calm', now())
        currentOutfit = next.outfit
      }
    } else {
      // Show large gleaming 3D Trap / Power-Up showcase prop right on the velvet podium!
      if (player) {
        scene.remove(player.root)
        disposeModel(player.root)
        player = undefined
        currentOutfit = undefined
      }
      if (!showcase || currentItem !== next.previewItem) {
        const yaw = showcase?.rotation.y ?? 0
        if (showcase) {
          scene.remove(showcase)
          disposeModel(showcase)
        }
        showcase = buildShowcaseProp(next.previewItem, compact)
        showcase.position.set(122, 34, 36)
        showcase.rotation.y = yaw
        scene.add(showcase)
        currentItem = next.previewItem
      }
    }

    if (next.reactAt !== lastReact) {
      lastReact = next.reactAt
      conrad.setMood(next.mood, now())
    }
    if (next.saleAt !== lastSale && next.saleAt > 0) {
      lastSale = next.saleAt
      celebrate()
    }
    if (!width) fit()
    invalidate()
  }

  function draw() {
    frame = 0
    if (!width || !height || !visible || document.hidden || disposed) return
    try {
      paintFrame()
    } catch {
      fail()
    }
  }

  function paintFrame() {
    const t = now()
    const still = reduce.matches
    const active = resizing || t - changed < 1.5 || sparksShown
    const parked = renderer.software && !active && t - changed > 2.2
    if (!still && !parked) frame = requestAnimationFrame(draw)
    const fps = renderer.software ? (active ? 12 : 4) : compact ? (active ? 26 : 16) : active ? 45 : 24
    if (!resizing && (!dirty || renderer.software) && last && t - last < Math.max(1 / fps, frameDelay) && frame) return

    if (resizing) {
      renderer.resize(width, height)
      resizing = false
    }
    const dt = still || !last || parked ? 1 : Math.min(t - last, 0.2)
    last = t
    dirty = false
    const time = still || parked ? 0 : t

    camX = still ? camTargetX : THREE.MathUtils.damp(camX, camTargetX, 6, dt)
    camera.position.set(camX, camFocusY + 132, 940)
    camera.lookAt(camX, camFocusY, -24)

    interior.animate(time, still)
    conrad.animate(time, dt, 0.14, 0.32)

    if (player && cue) {
      if (lastSale > 0 && t - changed > 2.2 && !sparksShown) player.pose('calm', t)
      const targetYaw = THREE.MathUtils.degToRad(cue.angle) - 0.18
      player.root.rotation.y = still ? targetYaw : turn(player.root.rotation.y, targetYaw, dt)
      player.animate(time, dt, 0.12 * Math.max(0, Math.cos(player.root.rotation.y)))
    }
    if (showcase && cue) {
      showcase.position.y = 36 + (still ? 0 : Math.sin(time * 2.4) * 7)
      const spin = THREE.MathUtils.degToRad(cue.angle) + (still ? 0 : time * 0.65)
      showcase.rotation.y = spin
    }

    if (sparksShown) {
      let any = false
      for (const spark of sparks) {
        const age = t - spark.born
        spark.bit.visible = !still && age < 1.05
        if (!spark.bit.visible) continue
        any = true
        spark.velocity.y -= 780 * dt
        spark.bit.position.addScaledVector(spark.velocity, dt)
        spark.bit.scale.setScalar(Math.max(0.01, 1 - age))
      }
      sparksShown = any
    }

    renderer.render(scene, camera)

    // Project Conrad's 3D head right above his fedora without reading DOM layout during a frame.
    if (bubble && anchor && (active || !lastBX || (Math.floor(time * 12) & 1) === 0)) {
      conrad.head.updateWorldMatrix(true, false)
      crown.set(0, 62, 10).applyMatrix4(conrad.head.matrixWorld).project(camera)
      const screenX = (1 + crown.x) * width / 2 - anchor.left
      const screenY = (1 - crown.y) * height / 2 - anchor.top
      const bw = Math.min(anchor.bw, anchor.width - 12)
      const bh = anchor.bh
      const left = Math.round(THREE.MathUtils.clamp(screenX - bw * 0.32, 6, Math.max(6, anchor.width - bw - 6)))
      const top = Math.round(THREE.MathUtils.clamp(screenY - bh - 16, 4, Math.max(4, anchor.height - bh - 48)))
      const tail = Math.round(THREE.MathUtils.clamp(screenX - left, 22, Math.max(22, bw - 22)))
      const bx = `${left}px`, by = `${top}px`, tx = `${tail}px`
      if (bx !== lastBX) { lastBX = bx; bubble.style.setProperty('--conrad-x', bx) }
      if (by !== lastBY) { lastBY = by; bubble.style.setProperty('--conrad-y', by) }
      if (tx !== lastTail) { lastTail = tx; bubble.style.setProperty('--tail-x', tx) }
    }

    const spent = now() - t
    avgSpent = avgSpent ? avgSpent * 0.75 + spent * 0.25 : spent
    if (renderer.software) frameDelay = Math.min(0.4, Math.max(spent * 2.2, avgSpent * 2))
    else if (compact) frameDelay = avgSpent > 0.014 ? Math.min(0.12, avgSpent * 2.2) : 0

    if (!shown) {
      shown = true
      ready()
    }
  }

  const resize = new ResizeObserver(fit)
  resize.observe(box)
  if (sightline) resize.observe(sightline)
  if (bubble) resize.observe(bubble)
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) invalidate()
  })
  visibility.observe(box)
  const onVisibility = () => { if (!document.hidden) invalidate() }
  document.addEventListener('visibilitychange', onVisibility)
  reduce.addEventListener('change', invalidate)

  return {
    show(next) {
      try { show(next) } catch { fail() }
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      resize.disconnect()
      visibility.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      reduce.removeEventListener('change', invalidate)
      interior.dispose()
      disposeModel(scene)
      renderer.dispose()
    },
  }
}
