import * as THREE from 'three'
import { INK } from './normArt'
import { batchStatic, clenchedHand, group, keepShared, oval, paint, part, patch, sculpt, shadow, stroke } from './sculpt'

export type BillMood = 'idle' | 'deal' | 'stingy'

type BillGeoms = {
  head: THREE.BufferGeometry
  torso: THREE.BufferGeometry
  vest: THREE.BufferGeometry
  sleeve: THREE.BufferGeometry
  forearm: THREE.BufferGeometry
  strap: THREE.BufferGeometry
  coin: THREE.BufferGeometry
  counterTop: THREE.BufferGeometry
  counterBody: THREE.BufferGeometry
}

const billGeoms: { full?: BillGeoms; compact?: BillGeoms } = {}

function geometries(compact: boolean): BillGeoms {
  const key = compact ? 'compact' : 'full'
  if (billGeoms[key]) return billGeoms[key]!
  return (billGeoms[key] = {
    head: keepShared(sculpt([
      [0, -42, 0], [23, -38, 25], [37, -21, 35], [40, 8, 36], [35, 31, 32], [0, 44, 0],
    ], 0.76, true, compact)),
    torso: keepShared(sculpt([
      [0, 18, 0], [28, 22, 21], [29, 46, 22], [24, 62, 19], [0, 68, 0],
    ], 0.92, false, compact)),
    vest: keepShared(sculpt([
      [0, 20, 0], [29.4, 24, 22.3], [30.2, 46, 23.2], [25.2, 59, 20], [0, 61, 0],
    ], 0.92, false, compact)),
    sleeve: keepShared(sculpt([
      [9.5, -16, 10], [11, -13, 11], [10.5, 0, 11], [8.5, 5, 9], [0, 8, 0],
    ], 1, false, compact)),
    forearm: keepShared(sculpt([
      [7, 0, 7], [7.8, 7, 8], [7, 20, 7], [6.5, 25, 6.5], [0, 27, 0],
    ], 1, false, compact)),
    strap: keepShared(new THREE.TorusGeometry(39, 3.2, compact ? 6 : 8, compact ? 18 : 28)),
    coin: keepShared(new THREE.CylinderGeometry(9.5, 9.5, 2.6, compact ? 10 : 18)),
    counterTop: keepShared(new THREE.BoxGeometry(126, 9, 44)),
    counterBody: keepShared(new THREE.BoxGeometry(116, 44, 36)),
  })
}

/** Bill's smug penny-pinching face canvas: left half open, right half blink. */
function billPortrait(skin: string, compact: boolean) {
  const canvas = document.createElement('canvas')
  const scale = compact ? 1 : 2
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
  function draw(mood: BillMood) {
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

  function drawFrame(mood: BillMood, blink: boolean) {
    ctx.strokeStyle = INK
    // Warm rosy cheek smudges.
    for (const s of [-1, 1]) {
      dot(s * 24, 11, 7.5, 4.2, '#f07c6260')
    }
    // Eyes and asymmetric brows.
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.scale(s, 1)
      if (blink && mood !== 'deal') {
        ctx.lineWidth = 3.2
        ctx.stroke(new Path2D('M8 -2 Q15 3 22 -2'))
      } else if (mood === 'deal') {
        // Greedy wide eyes with shiny golden star glints.
        dot(15, -3, 9.5, 10.5, '#fffdf2')
        ctx.lineWidth = 2.4
        ctx.stroke()
        dot(14.5, -3, 5.5, 6.2, '#22151a')
        dot(13, -5.5, 2.8, 2.8, '#ffda42')
        dot(17, 0.5, 1.5, 1.5, '#ffffff')
      } else if (mood === 'stingy') {
        // Narrow skeptical squint.
        dot(15, -2, 8.8, 5.2, '#fffdf2')
        ctx.lineWidth = 2.3
        ctx.stroke()
        dot(14, -2, 4.2, 4.2, '#22151a')
        dot(12.5, -3.5, 1.6, 1.6, '#ffffff')
        // Heavy flat upper lid.
        ctx.fillStyle = skin
        ctx.fillRect(6, -10, 19, 6.5)
        ctx.lineWidth = 2.8
        ctx.stroke(new Path2D('M7 -3.5 L24 -4.5'))
      } else {
        // Classic smug half-lidded side-eye.
        dot(15, -3, 8.8, 8.6, '#fffdf2')
        ctx.lineWidth = 2.2
        ctx.stroke()
        dot(16.8, -2.5, 4.8, 5.4, '#22151a')
        dot(15.2, -4.8, 1.9, 1.9, '#ffffff')
        // Sly half-eyelid slice.
        ctx.fillStyle = skin
        ctx.fillRect(5, -13, 20, 7.5)
        ctx.lineWidth = 2.6
        ctx.stroke(new Path2D('M6 -5.5 Q15 -7 24 -4.5'))
      }
      // Half-moon gold clerk spectacles perched low.
      ctx.strokeStyle = '#c88d1f'
      ctx.lineWidth = 2.3
      ctx.stroke(new Path2D('M5 -1 Q15 11 25 -1'))
      ctx.stroke(new Path2D('M5 -1 L25 -1'))
      ctx.stroke(new Path2D('M0 -1 L5 -1'))
      ctx.restore()
    }

    // Asymmetric eyebrows: left brow arched high sizing up your wallet.
    ctx.strokeStyle = '#3c2b22'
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

    // Thin curled pencil mustache.
    ctx.strokeStyle = '#3c2b22'
    ctx.lineWidth = 3.1
    ctx.stroke(new Path2D('M-1 11 Q-10 9 -18 14 Q-21 15 -22 12'))
    ctx.stroke(new Path2D('M1 11 Q10 9 18 14 Q21 15 22 12'))

    // Mouth with shiny gold tooth on smug/deal grins.
    ctx.strokeStyle = INK
    ctx.lineWidth = 3.2
    if (mood === 'stingy') {
      ctx.stroke(new Path2D('M-10 21 Q0 16 11 22'))
    } else if (mood === 'deal') {
      const grin = new Path2D('M-14 16 Q-12 29 0 29 Q12 29 14 16 Q0 19 -14 16 Z')
      ctx.fillStyle = '#fff9eb'
      ctx.fill(grin)
      ctx.stroke(grin)
      // Gold tooth gleam!
      ctx.fillStyle = '#ffd02e'
      ctx.fillRect(3, 17, 5.5, 9)
      ctx.lineWidth = 1.8
      ctx.stroke(new Path2D('M3 17 L3 26 M8.5 17 L8.5 26 M-4 17 L-4 27'))
    } else {
      // Lopsided salesman smirk with gold tooth peek.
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

/** Bill of Bill's Bargain Shop: penny-pinching 3D clerk behind a wooden counter. */
export function buildBill(scene: THREE.Scene, compact = false) {
  const root = group(scene)
  const geoms = geometries(compact)
  const skinHex = '#f5c59c'
  const skin = paint(skinHex)
  const noseMat = paint('#e49c76')
  const hair = paint('#3c2b22')
  const shirt = paint('#fffdf2')
  const vestMat = paint('#226b46')
  const vestTrim = paint('#185134', false)
  const bowRed = paint('#d93424')
  const brass = paint('#ffc441')
  const visorGreen = paint('#26b355')
  const visorStrap = paint('#fff6e2')
  const garter = paint('#2a2433')
  const woodTop = paint('#b67038')
  const woodBody = paint('#854a22')
  const woodDark = paint('#643517', false)
  const tagYellow = paint('#ffda4e')
  const inkMat = paint(INK, false)

  shadow(root, 68, 30)

  // Wooden bargain counter in front of Bill.
  const counter = group(root, [0, 0, 26])
  part(counter, geoms.counterBody, woodBody, [0, 22, 0])
  part(counter, geoms.counterTop, woodTop, [0, 46, 2])
  // Front paneling slats.
  patch(counter, woodDark, [0, 22, 18.4], [-48, -14], [48, -14], [48, 14], [-48, 14])
  patch(counter, woodBody, [0, 22, 19], [-43, -10], [43, -10], [43, 10], [-43, 10])
  // Tilted yellow "bargain" price card pinned to front of counter.
  const priceTag = group(counter, [-26, 25, 20.5])
  priceTag.rotation.z = -0.14
  patch(priceTag, tagYellow, [0, 0, 0], [-14, -9], [14, -9], [14, 9], [-14, 9])
  oval(priceTag, bowRed, [2.3, 2.3, 1.5], [0, 6.5, 1.2], undefined, compact)
  // Tiny "%" bargain slash on the yellow price card.
  stroke(priceTag, inkMat, 1.5, [-6, -4, 1.2], [6, 4, 1.2])
  oval(priceTag, inkMat, [2, 2, 1], [-5, 3, 1.2], undefined, compact)
  oval(priceTag, inkMat, [2, 2, 1], [5, -3, 1.2], undefined, compact)
  batchStatic(priceTag)
  batchStatic(counter)

  // Bill's body behind the counter.
  const body = group(root, [0, 24, -4])
  part(body, geoms.torso, shirt)
  part(body, geoms.vest, vestMat)
  // Shirt V-neck peek & crisp collar points.
  patch(body, shirt, [0, 56, 21.6], [-11, 8], [11, 8], [0, -10])
  for (const s of [-1, 1]) {
    patch(body, shirt, [s * 9, 63, 22.5], [0, 5], [s * 10, -2], [s * 4, -7], [-s * 2, 0])
    // Red bow tie wings!
    patch(body, bowRed, [s * 7.5, 57.5, 24.4], [0, 0], [s * 9, 6], [s * 9, -6])
  }
  oval(body, bowRed, [3.6, 3.6, 3], [0, 57.5, 25], undefined, compact)
  // Three shiny brass vest buttons + pocket watch chain.
  for (const y of [45, 36, 27]) oval(body, brass, [2.3, 2.3, 1.8], [0, y, 23.6], undefined, compact)
  stroke(body, brass, 1.35, [2, 36, 23.8], [10, 31, 23.5], [18, 33, 21.5], [22, 37, 19])
  stroke(body, vestTrim, 1.4, [0, 20, 23.2], [0, 48, 23.5])
  // Neck.
  oval(body, skin, [13, 12, 13], [0, 68, 0], undefined, compact)

  // Articulated arms: left gestures/taps on counter, right flips a gold Heat coin!
  const leftArm = group(body, [-28, 54, 4])
  part(leftArm, geoms.sleeve, shirt)
  oval(leftArm, garter, [11.2, 2.6, 11.2], [0, -10, 0], undefined, compact)
  const leftForearm = group(leftArm, [0, -16, 2])
  part(leftForearm, geoms.forearm, skin, [0, 0, 0], [Math.PI * 0.48, 0, 0])
  const leftHand = clenchedHand(leftForearm, skin, compact)
  leftHand.position.set(0, 0, 26)
  leftHand.scale.set(-0.62, 0.62, 0.62)

  const rightArm = group(body, [28, 54, 4])
  part(rightArm, geoms.sleeve, shirt)
  oval(rightArm, garter, [11.2, 2.6, 11.2], [0, -10, 0], undefined, compact)
  const rightForearm = group(rightArm, [0, -16, 2])
  part(rightForearm, geoms.forearm, skin, [0, 0, 0], [Math.PI * 0.42, 0, 0])
  const rightHand = clenchedHand(rightForearm, skin, compact)
  rightHand.position.set(0, 0, 26)
  rightHand.scale.set(0.62, 0.62, 0.62)

  // Shiny gold Heat coin held & flipped above Bill's right hand!
  const coin = group(rightForearm, [0, 12, 27])
  part(coin, geoms.coin, brass, [0, 0, 0], [Math.PI / 2, 0, 0])
  oval(coin, bowRed, [4.2, 5.2, 1.8], [0, 0, 0.8], undefined, compact)
  batchStatic(coin)

  batchStatic(body, new Set([leftArm, rightArm]))

  // Bill's head with slicked hair, ears, hooked nose, and green banker's visor.
  const head = group(body, [0, 102, 0])
  const face = billPortrait(skinHex, compact)
  const faceMat = paint(0xffffff)
  faceMat.map = face.texture
  const skull = part(head, geoms.head, faceMat)
  // Ears.
  const earInner = paint('#d99b76', false)
  for (const s of [-1, 1]) {
    oval(head, skin, [9, 13, 8.5], [s * 39, -3, 0], undefined, compact)
    oval(head, earInner, [4, 6.5, 3], [s * 42, -3, 5], undefined, compact)
    // Side tufts poking out under the visor strap.
    oval(head, hair, [9, 14, 15], [s * 36, 14, -7], [0, 0, s * 0.14], compact)
  }
  // Hooked salesman nose.
  const nose = oval(head, noseMat, [6.5, 9.5, 11], [0, -2, 37], [0.22, 0, 0], compact)
  oval(nose, paint('#ffe5cf', false), [0.32, 0.25, 0.22], [-0.3, 0.25, 0.72], undefined, compact)
  // Sleek slicked-back hair cap + parted front swoop.
  oval(head, hair, [42, 31, 41], [0, 19, -7], undefined, compact)
  oval(head, hair, [26, 12, 17], [-12, 38, 12], [0, 0, 0.22], compact)
  oval(head, hair, [19, 10, 15], [16, 36, 12], [0, 0, -0.25], compact)
  // White visor elastic headband + bright emerald green banker's eyeshade!
  const strap = part(head, geoms.strap, visorStrap, [0, 22, -2], [Math.PI / 2, 0, 0])
  strap.scale.set(1.03, 0.98, 1)
  const visorBill = oval(head, visorGreen, [46, 4.2, 26], [0, 21, 25], [0.22, 0, 0], compact)
  oval(visorBill, paint('#165c30', false), [0.97, 0.52, 0.97], [0, -0.52, 0], undefined, compact)
  // Gloss highlight stripe across the translucent green visor brim.
  stroke(head, paint('#8bf2aa', false), 1.6, [-24, 21.5, 42], [-6, 20, 47], [14, 20.5, 45])
  batchStatic(head, new Set([skull]))

  let mood: BillMood = 'idle'
  let reactAt = -10

  function setMood(next: BillMood, t: number) {
    mood = next
    reactAt = t
    face.draw(next)
  }

  function animate(t: number, dt: number, tilt: number, glance = 0) {
    const since = t - reactAt
    if (mood !== 'idle' && since > (mood === 'deal' ? 2.1 : 1.5)) {
      mood = 'idle'
      face.draw('idle')
    }
    const deal = mood === 'deal' ? Math.max(0, 1 - since / 1.4) : 0
    const stingy = mood === 'stingy' ? Math.max(0, 1 - since / 1.1) : 0

    // Breathing and happy counter hop when you buy something.
    const breath = Math.sin(t * 2.4)
    const hop = deal ? Math.abs(Math.sin(since * 9.5)) * 14 * deal : 0
    body.position.y = 24 + hop
    body.scale.y = 1 + breath * 0.015 + deal * 0.04
    body.rotation.z = Math.sin(t * 1.15) * 0.03 + (stingy ? Math.sin(since * 26) * 0.06 * stingy : 0)

    // Natural blink every ~3.7 seconds.
    const blink = (t + 0.9) % 3.7
    face.texture.offset.x = t && mood !== 'deal' && blink < 0.13 ? 0.5 : 0

    // Head glances smoothly toward shopper or toward the player turntable on 3D Gear tab.
    const targetHeadY = glance + Math.sin(t * 0.95) * 0.14 + (stingy ? Math.sin(since * 22) * 0.24 * stingy : 0)
    head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 9, dt)
    head.rotation.x = -tilt * 0.7 + breath * 0.04 - deal * 0.12
    head.rotation.z = Math.sin(t * 1.3) * 0.05 + (glance ? -0.06 : 0)

    // Left arm rests/taps counter or gestures smoothly toward the gear preview.
    const tap = Math.sin(t * 5.2) > 0.7 ? Math.sin(t * 18) * 0.08 : 0
    leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.32 - (glance ? 0.18 : 0) - deal * 0.65, 10, dt)
    leftArm.rotation.x = -0.38 + tap - deal * 0.4

    // Right arm flips the shiny Heat coin rhythmically on idle, and tosses it high on a sale!
    const flipCycle = t % 4.6
    const idleFlip = flipCycle < 0.75 ? Math.sin((flipCycle / 0.75) * Math.PI) : 0
    const saleFlip = deal ? Math.sin(Math.min(1, since / 0.9) * Math.PI) : 0
    const toss = Math.max(idleFlip * 0.8, saleFlip * 1.6)
    rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.34 + deal * 0.55 + (stingy ? -0.1 : 0), 10, dt)
    rightArm.rotation.x = -0.42 - toss * 0.32
    coin.position.y = 12 + toss * 34
    coin.rotation.x = t * (toss > 0.05 ? 14 : 2.2)
    coin.rotation.y = t * 2.5
  }

  return { root, setMood, animate }
}
