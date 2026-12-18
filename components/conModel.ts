import * as THREE from 'three'
import { INK } from './normArt'
import { batchStatic, clenchedHand, group, keepShared, oval, paint, part, patch, sculpt, shadow, stroke } from './sculpt'

export type ConMood = 'idle' | 'deal' | 'stingy'

type ConGeoms = {
  head: THREE.BufferGeometry
  torso: THREE.BufferGeometry
  coat: THREE.BufferGeometry
  sleeve: THREE.BufferGeometry
  forearm: THREE.BufferGeometry
  brim: THREE.BufferGeometry
  crown: THREE.BufferGeometry
  hatBand: THREE.BufferGeometry
  coin: THREE.BufferGeometry
}

const conGeoms: { full?: ConGeoms; compact?: ConGeoms } = {}

function geometries(compact: boolean): ConGeoms {
  const key = compact ? 'compact' : 'full'
  if (conGeoms[key]) return conGeoms[key]!
  const seg = compact ? 14 : 26
  return (conGeoms[key] = {
    head: keepShared(sculpt([
      [0, -42, 0], [23, -38, 25], [37, -21, 35], [40, 8, 36], [35, 31, 32], [0, 44, 0],
    ], 0.76, true, compact)),
    torso: keepShared(sculpt([
      [0, 18, 0], [28, 22, 21], [29, 46, 22], [24, 62, 19], [0, 68, 0],
    ], 0.92, false, compact)),
    coat: keepShared(sculpt([
      [0, 14, 0], [31, 18, 24], [32, 46, 24.5], [27, 62, 21], [0, 64, 0],
    ], 0.9, false, compact)),
    sleeve: keepShared(sculpt([
      [10, -16, 10.5], [11.5, -13, 11.5], [11, 0, 11.2], [9, 5, 9.5], [0, 8, 0],
    ], 1, false, compact)),
    forearm: keepShared(sculpt([
      [7.4, 0, 7.4], [8.2, 7, 8.2], [7.4, 20, 7.4], [6.8, 25, 6.8], [0, 27, 0],
    ], 1, false, compact)),
    brim: keepShared(new THREE.CylinderGeometry(56, 58, 4.5, seg)),
    crown: keepShared(new THREE.CylinderGeometry(33, 39, 30, seg)),
    hatBand: keepShared(new THREE.CylinderGeometry(38.6, 39.8, 7.5, seg)),
    coin: keepShared(new THREE.CylinderGeometry(8.5, 8.5, 2.4, compact ? 10 : 18)),
  })
}

/** Con's shifty con-man face canvas: left half open, right half blink. */
function conPortrait(skin: string, scale: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 400 * scale
  canvas.height = 200 * scale
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.translate(100, 100)
  ctx.lineCap = ctx.lineJoin = 'round'

  function dot(x: number, y: number, rx: number, ry: number, color: string) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }

  let current = ''
  function draw(mood: ConMood) {
    if (mood === current) return
    current = mood
    ctx.fillStyle = skin
    ctx.fillRect(-100, -100, 400, 200)
    for (const blink of [false, true]) {
      ctx.save()
      if (blink) ctx.translate(200, 0)
      drawFrame(mood, blink)
      ctx.restore()
    }
    texture.needsUpdate = true
  }

  function drawFrame(mood: ConMood, blink: boolean) {
    ctx.strokeStyle = INK
    for (const s of [-1, 1]) {
      dot(s * 24, 12, 7.2, 4, '#f07c6252')
    }
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.scale(s, 1)
      if (blink && mood !== 'deal') {
        ctx.lineWidth = 3.2
        ctx.stroke(new Path2D('M8 -2 Q15 3 22 -2'))
      } else if (mood === 'deal') {
        dot(15, -3, 9.5, 10.5, '#fffdf2')
        ctx.lineWidth = 2.4
        ctx.stroke()
        dot(14.5, -3, 5.5, 6.2, '#22151a')
        dot(13, -5.5, 2.8, 2.8, '#ffda42')
        dot(17, 0.5, 1.5, 1.5, '#ffffff')
      } else if (mood === 'stingy') {
        dot(15, -2, 8.8, 5.2, '#fffdf2')
        ctx.lineWidth = 2.3
        ctx.stroke()
        dot(14, -2, 4.2, 4.2, '#22151a')
        dot(12.5, -3.5, 1.6, 1.6, '#ffffff')
        ctx.fillStyle = skin
        ctx.fillRect(6, -10, 19, 6.5)
        ctx.lineWidth = 2.8
        ctx.stroke(new Path2D('M7 -3.5 L24 -4.5'))
      } else {
        // Shifty half-lidded con-man eyes.
        dot(15, -3, 8.8, 8.6, '#fffdf2')
        ctx.lineWidth = 2.2
        ctx.stroke()
        dot(16.8, -2.5, 4.8, 5.4, '#22151a')
        dot(15.2, -4.8, 1.9, 1.9, '#ffffff')
        ctx.fillStyle = skin
        ctx.fillRect(5, -13, 20, 7.6)
        ctx.lineWidth = 2.6
        ctx.stroke(new Path2D('M6 -5.4 Q15 -7 24 -4.4'))
      }
      // Shady amber-tinted half-specs.
      ctx.fillStyle = '#ffae3444'
      const lens = new Path2D('M5 -1 L25 -1 Q24 9 15 9 Q6 9 5 -1 Z')
      ctx.fill(lens)
      ctx.strokeStyle = '#c88d1f'
      ctx.lineWidth = 2.2
      ctx.stroke(lens)
      ctx.stroke(new Path2D('M0 -1 L5 -1'))
      ctx.restore()
    }

    // Cocked cartoon eyebrows.
    ctx.strokeStyle = '#2d2326'
    ctx.lineWidth = 4.2
    if (mood === 'deal') {
      ctx.stroke(new Path2D('M-24 -18 Q-15 -26 -6 -19'))
      ctx.stroke(new Path2D('M6 -19 Q15 -26 24 -18'))
    } else if (mood === 'stingy') {
      ctx.stroke(new Path2D('M-24 -12 Q-15 -14 -6 -9'))
      ctx.stroke(new Path2D('M6 -11 Q15 -19 24 -15'))
    } else {
      ctx.stroke(new Path2D('M-23 -14 Q-15 -17 -6 -13'))
      ctx.stroke(new Path2D('M6 -16 Q15 -25 24 -17'))
    }

    // Slick curled pencil mustache.
    ctx.strokeStyle = '#2d2326'
    ctx.lineWidth = 3.1
    ctx.stroke(new Path2D('M-1 11 Q-10 9 -18 14 Q-21 15 -22 12'))
    ctx.stroke(new Path2D('M1 11 Q10 9 18 14 Q21 15 22 12'))

    // Lopsided gold-tooth con-man grin.
    ctx.strokeStyle = INK
    ctx.lineWidth = 3.2
    if (mood === 'stingy') {
      ctx.stroke(new Path2D('M-10 21 Q0 16 11 22'))
    } else if (mood === 'deal') {
      const grin = new Path2D('M-14 16 Q-12 29 0 29 Q12 29 14 16 Q0 19 -14 16 Z')
      ctx.fillStyle = '#fff9eb'
      ctx.fill(grin)
      ctx.stroke(grin)
      ctx.fillStyle = '#ffd02e'
      ctx.fillRect(3, 17, 5.5, 9)
      ctx.lineWidth = 1.8
      ctx.stroke(new Path2D('M3 17 L3 26 M8.5 17 L8.5 26 M-4 17 L-4 27'))
    } else {
      const smirk = new Path2D('M-11 20 Q2 26 14 16 Q11 26 -2 25 Q-9 24 -11 20 Z')
      ctx.fillStyle = '#fff9eb'
      ctx.fill(smirk)
      ctx.stroke(smirk)
      ctx.fillStyle = '#ffd02e'
      ctx.fillRect(4, 18.5, 4.5, 5.5)
      ctx.lineWidth = 1.6
      ctx.stroke(new Path2D('M4 18.5 L4 24 M8.5 18.5 L8.5 23'))
    }
  }

  draw('idle')
  return { texture, draw }
}

/** Conrad of Conrad's Legit Shop: shady 3D cartoon con-man in a pinstripe coat and fedora. */
export function buildCon(scene: THREE.Scene, compact = false, faceScale = compact ? 1 : 2) {
  const root = group(scene)
  const geoms = geometries(compact)
  const skinHex = '#f5c59c'
  const skin = paint(skinHex)
  const noseMat = paint('#e49c76')
  const hair = paint('#2e2326')
  const shirt = paint('#fffdf2')
  const coatMat = paint('#2f2a3d')
  const stripeMat = paint('#6f6484', false)
  const crimson = paint('#d93424')
  const brass = paint('#ffc441')
  const ticketYellow = paint('#ffdf52')

  shadow(root, 56, 28)

  const body = group(root, [0, 26, 0])
  part(body, geoms.torso, shirt)
  part(body, geoms.coat, coatMat)
  // Pinstripes on the dark coat front.
  for (const x of [-18, -10, 10, 18]) {
    stroke(body, stripeMat, 1.15, [x, 18, 22], [x * 0.92, 54, 21.5])
  }
  // Open shirt V + sharp suit lapels + flashy crimson silk tie.
  patch(body, shirt, [0, 54, 23.2], [-11, 10], [11, 10], [0, -14])
  for (const s of [-1, 1]) {
    patch(body, coatMat, [s * 11, 51, 24.2], [-s * 10, -14], [s * 2, 13], [s * 9, 4], [s * 2, -6])
  }
  patch(body, crimson, [0, 59, 25], [-4.2, 4], [4.2, 4], [2.8, -2.5], [-2.8, -2.5])
  patch(body, crimson, [0, 44, 24.8], [-3.2, 13], [3.2, 13], [5.8, -8], [0, -14], [-5.8, -8])
  // Shiny gold tie clip + gold lapel pin!
  patch(body, brass, [0, 46, 25.8], [-4.5, -1.2], [4.5, -1.2], [4.5, 1.2], [-4.5, 1.2])
  oval(body, brass, [2.6, 2.6, 1.6], [14, 52, 24.5], undefined, compact)
  oval(body, skin, [13, 12, 13], [0, 68, 0], undefined, compact)

  // Articulated arms: left gestures over counter, right flips a gold Heat coin.
  const leftArm = group(body, [-29, 54, 4])
  part(leftArm, geoms.sleeve, coatMat)
  oval(leftArm, shirt, [10.4, 2.8, 10.4], [0, -15, 0], undefined, compact)
  const leftForearm = group(leftArm, [0, -16, 2])
  part(leftForearm, geoms.forearm, coatMat, [0, 0, 0], [Math.PI * 0.48, 0, 0])
  oval(leftForearm, brass, [2.4, 2.4, 2.4], [-7.5, 0, 21], undefined, compact)
  const leftHand = clenchedHand(leftForearm, skin, compact)
  leftHand.position.set(0, 0, 27)
  leftHand.scale.set(-0.64, 0.64, 0.64)

  const rightArm = group(body, [29, 54, 4])
  part(rightArm, geoms.sleeve, coatMat)
  oval(rightArm, shirt, [10.4, 2.8, 10.4], [0, -15, 0], undefined, compact)
  const rightForearm = group(rightArm, [0, -16, 2])
  part(rightForearm, geoms.forearm, coatMat, [0, 0, 0], [Math.PI * 0.42, 0, 0])
  oval(rightForearm, brass, [2.4, 2.4, 2.4], [7.5, 0, 21], undefined, compact)
  const rightHand = clenchedHand(rightForearm, skin, compact)
  rightHand.position.set(0, 0, 27)
  rightHand.scale.set(0.64, 0.64, 0.64)

  // Gleaming gold Heat coin resting cleanly on Conrad's thumb, ready to flick upward.
  const coin = group(rightForearm, [0, 15.5, 29.5])
  part(coin, geoms.coin, brass, [0, 0, 0], [0, 0, 0])
  oval(coin, crimson, [3.8, 1.4, 4.4], [0, 1.1, 0], undefined, compact)
  oval(coin, crimson, [3.8, 1.4, 4.4], [0, -1.1, 0], undefined, compact)
  batchStatic(coin)

  batchStatic(body, new Set([leftArm, rightArm]))

  // Head + tilted shady fedora with crimson band & "100% legit" ticket!
  const head = group(body, [0, 102, 0])
  const face = conPortrait(skinHex, faceScale)
  const faceMat = paint(0xffffff)
  faceMat.map = face.texture
  const skull = part(head, geoms.head, faceMat)
  const earInner = paint('#d99b76', false)
  for (const s of [-1, 1]) {
    oval(head, skin, [9, 13, 8.5], [s * 39, -3, 0], undefined, compact)
    oval(head, earInner, [4, 6.5, 3], [s * 42, -3, 5], undefined, compact)
    oval(head, hair, [8.5, 13, 15], [s * 36, 13, -7], [0, 0, s * 0.14], compact)
  }
  const nose = oval(head, noseMat, [6.5, 9.5, 11], [0, -2, 37], [0.22, 0, 0], compact)
  oval(nose, paint('#ffe5cf', false), [0.32, 0.25, 0.22], [-0.3, 0.25, 0.72], undefined, compact)
  oval(head, hair, [40, 27, 40], [0, 17, -7], undefined, compact)

  const fedora = group(head, [0, 29, -2])
  fedora.rotation.set(0.1, 0, -0.09)
  const brim = part(fedora, geoms.brim, coatMat, [0, 0, 2])
  brim.scale.set(1.06, 1, 1.14)
  part(fedora, geoms.crown, coatMat, [0, 16, 0])
  part(fedora, geoms.hatBand, crimson, [0, 5.5, 0])
  // Folded yellow "LEGIT" card tucked into Con's fedora band.
  const ticket = group(fedora, [34, 12, 16])
  ticket.rotation.set(0.12, 0.42, -0.22)
  patch(ticket, ticketYellow, [0, 0, 0], [-7, -8], [7, -8], [7, 8], [-7, 8])
  batchStatic(ticket)
  batchStatic(fedora)
  batchStatic(head, new Set([skull, fedora]))

  let mood: ConMood = 'idle'
  let reactAt = -10

  function setMood(next: ConMood, t: number) {
    mood = next
    reactAt = t
    face.draw(next)
  }

  function animate(t: number, dt: number, tilt: number, glance = 0, now = t) {
    // A still frame freezes the pose clock at zero. Reactions use elapsed
    // wall time so they cannot jump backwards when the software scene parks.
    const since = Math.max(0, now - reactAt)
    if (mood !== 'idle' && since > (mood === 'deal' ? 2.2 : 1.5)) {
      mood = 'idle'
      face.draw('idle')
    }
    const deal = t && mood === 'deal' ? Math.max(0, 1 - since / 1.5) : 0
    const stingy = t && mood === 'stingy' ? Math.max(0, 1 - since / 1.1) : 0

    const breath = Math.sin(t * 2.3)
    const hop = deal ? Math.abs(Math.sin(since * 9.5)) * 15 * deal : 0
    body.position.y = 26 + hop
    body.scale.y = 1 + breath * 0.015 + deal * 0.04
    body.rotation.z = Math.sin(t * 1.1) * 0.032 + (stingy ? Math.sin(since * 26) * 0.06 * stingy : 0)

    const blink = (t + 0.8) % 3.6
    face.texture.offset.x = t && mood !== 'deal' && blink < 0.13 ? 0.5 : 0

    // Shifty glances between shopper and podium + slick fedora tip on sales!
    const targetHeadY = glance + Math.sin(t * 0.92) * 0.16 + (stingy ? Math.sin(since * 22) * 0.25 * stingy : 0)
    head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 9, dt)
    head.rotation.x = -tilt * 0.65 + breath * 0.04 - deal * 0.12
    head.rotation.z = Math.sin(t * 1.25) * 0.045 + (glance ? -0.05 : 0)
    fedora.rotation.x = 0.1 + (deal ? -0.14 * deal : Math.sin(t * 1.8) * 0.025)

    // Left arm taps counter or sweeps smugly toward the display podium.
    const tap = Math.sin(t * 4.8) > 0.72 ? Math.sin(t * 18) * 0.08 : 0
    leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.34 - (glance ? 0.2 : 0) - deal * 0.7, 10, dt)
    leftArm.rotation.x = -0.4 + tap - deal * 0.42

    // Right arm rests the gold coin cleanly atop Conrad's fist, then flicks it spinning into the air!
    const flipCycle = t % 4.6
    const idleFlip = flipCycle < 0.8 ? Math.sin((flipCycle / 0.8) * Math.PI) : 0
    const saleFlip = deal ? Math.sin(Math.min(1, since / 0.9) * Math.PI) : 0
    const toss = Math.max(idleFlip * 0.9, saleFlip * 1.85)
    rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.34 + deal * 0.6 + (stingy ? -0.1 : 0), 10, dt)
    rightArm.rotation.x = -0.44 - Math.min(0.45, toss * 0.3)
    coin.position.y = 15.5 + toss * 44
    coin.position.z = 29.5 + toss * 3
    // Flat on thumb while resting (zero clipping into knuckles); fast end-over-end spin in mid-air.
    if (toss > 0.04) {
      coin.rotation.x = (flipCycle < 0.8 ? flipCycle / 0.8 : Math.min(1, since / 0.9)) * Math.PI * 6
      coin.rotation.z = Math.sin(t * 10) * 0.25
    } else {
      coin.rotation.x = 0.14
      coin.rotation.z = 0
    }
    coin.rotation.y = t * 1.6
  }

  return { root, head, setMood, animate }
}
