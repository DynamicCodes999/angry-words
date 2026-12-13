import * as THREE from 'three'
import { SHIRTS, STYLES, TONES, type Outfit } from '@/lib/outfit'
import { INK } from './normArt'
import { clenchedHand, group, oval, paint, part, patch, sculpt, shadow, stroke, type XYZ } from './sculpt'
import { dressReward } from './gearModel'

type Style = typeof STYLES[number]['id']

function hairstyle(head: THREE.Group, style: Style, hair: THREE.MeshLambertMaterial, fabric: THREE.MeshLambertMaterial) {
  const white = paint('#fff7e7')
  const trim = paint('#fff4d8', false)
  const gold = paint('#ffce44', false)
  const band = paint('#2c2636')
  const hairBase = oval(head, hair, [45, 40, 42], [0, 10, -7])
  // Paint a glint along the curve of a lock. Local coordinates
  // keep the highlight attached when the lock is tilted or stretched.
  const light = paint(hair.color.clone().lerp(new THREE.Color('#ffc470'), 0.11), false)
  function glint(lock: THREE.Mesh, back = false) {
    const side = back ? -1 : 1
    oval(lock, light, [0.32, 0.057, 0.078], [-0.21, 0.48, side * 0.835], [-side * 0.56, -side * 0.25, 0.09])
    oval(lock, light, [0.082, 0.05, 0.064], [0.26, 0.5, side * 0.816])
  }
  if (style === 'cap') {
    hairBase.scale.set(44, 33, 41)
    oval(head, fabric, [47, 27, 45], [0, 31, -4])
    const bill = oval(head, fabric, [43, 4, 26], [9, 24, 31], [-0.08, -0.25, 0])
    oval(bill, band, [0.965, 0.48, 0.97], [0, -0.57, 0])
    oval(head, white, [6, 4, 6], [0, 58, -4])
    oval(head, trim, [11, 10, 3], [-4, 39, 39], [-0.27, 0, 0])
    // Snap and two embroidered seams are visible over the player's shoulder.
    oval(head, hair, [16, 8, 2.5], [0, 22, -47])
    oval(head, trim, [14, 2.4, 2], [0, 18, -48])
    for (const x of [-5, 0, 5]) oval(head, band, [1.2, 1.2, 0.85], [x, 18, -49.8])
    for (const side of [-1, 1]) {
      // Trace the cap's ellipsoid so both seams meet the button.
      const seams: [number, number, number][] = []
      for (let i = 0; i <= 8; i++) {
        const a = 0.212 * i
        seams.push([side * 28.2 * Math.sin(a), 31 + 27 * Math.cos(a), -4 - 36 * Math.sin(a)])
      }
      stroke(head, trim, 1.08, ...seams)
      oval(head, trim, [2.1, 2.1, 1.9], [side * 26, 44, 26])
    }
    patch(head, paint(fabric.color, false), [-4, 39, 42],
      [1, 6], [-5, -1], [-1, -1], [-2, -6], [5, 1], [1, 1]).rotation.x = -0.27
  } else if (style === 'puffs') {
    for (const side of [-1, 1]) {
      oval(head, fabric, [19, 12, 20], [side * 31, 33, 0], [0, 0, -side * 0.7])
      const puff = oval(head, hair, [24, 23, 24], [side * 39, 41, -3])
      glint(puff, true)
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4
        const curl = oval(head, hair, [13, 13, 13], [side * 39 + Math.sin(a) * 16, 41 + Math.cos(a) * 16, 4])
        if (i === 0 || i === 4) glint(curl)
      }
      glint(oval(head, hair, [22, 12, 17], [side * 18, 29, 23], [0, 0, -side * 0.45]))
    }
  } else if (style === 'quiff') {
    oval(head, hair, [43, 23, 26], [3, 39, 12], [0, 0, 0.18])
    oval(head, hair, [26, 15, 22], [-21, 29, 10], [0, 0, 0.7])
    for (const y of [39, 46]) {
      stroke(head, paint('#e6793e', false), 1.35, [-26, y - 7, 32], [-9, y, 38], [7, y + 3, 37])
    }
  } else if (style === 'bob') {
    hairBase.scale.set(51, 52, 45)
    hairBase.position.set(0, 1, -15)
    for (const side of [-1, 1]) oval(head, hair, [11, 36, 23], [side * 41, -1, 8], [0, 0, 0.13 * side])
    glint(oval(head, hair, [40, 14, 20], [0, 30, 24]))
    glint(hairBase, true)
    stroke(head, fabric, 4, [-46, 7, 4], [-36, 36, 13], [0, 51, 11], [36, 36, 13], [46, 7, 4])
    // A daisy clip on the band.
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4
      oval(head, trim, [4, 5, 4], [33 + 6 * Math.sin(a), 25 + 6 * Math.cos(a), 35], [0, 0, -a])
    }
    oval(head, gold, [5, 5, 3], [33, 25, 39])
  } else if (style === 'beanie') {
    oval(head, fabric, [47, 33, 46], [0, 33, -6])
    oval(head, white, [12, 12, 12], [0, 68, -6])
    part(head, sculpt([[44, 22, 41], [50, 25, 46], [49, 36, 46], [45, 39, 42]]), fabric)
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.35
      const rib = [0.18, 0.53, 0.88, 1.23, 1.57].map((t): XYZ => [
        47 * Math.cos(t) * Math.sin(a), 33 + 33 * Math.sin(t), -46 * Math.cos(t) * Math.cos(a) - 6,
      ])
      stroke(head, trim, 1.2, ...rib)
    }
    for (const x of [-28, -18, -8]) {
      const z = 46 * Math.sqrt(1 - x * x / 2500)
      stroke(head, trim, 1.15, [x, 27, z], [x, 32, z], [x, 36, z - 1])
    }
    patch(head, trim, [11, 31, 45], [-7, -6], [7, -6], [7, 6], [-7, 6])
    patch(head, fabric, [11, 31, 48], [-3, 0], [0, 3], [3, 0], [0, -3])
  } else if (style === 'headphones') {
    stroke(head, band, 5, [-47, 0, 0], [-38, 41, 0], [0, 55, 0], [38, 41, 0], [47, 0, 0])
    for (const s of [-1, 1]) {
      oval(head, band, [13, 21, 22], [s * 45, 0, 2])
      oval(head, fabric, [10, 16, 17], [s * 52, 0, 2])
      oval(head, trim, [3, 9, 10], [s * 60, 1, 2])
    }
    glint(oval(head, hair, [36, 16, 19], [-7, 32, 23], [0, 0, 0.32]))
    glint(hairBase, true)
  } else if (style === 'spikes') {
    const spike = sculpt([[0, 0, 0], [15, 8, 14], [11, 20, 10, 3], [0, 35, 0, 10]])
    for (let i = -2; i <= 2; i++) {
      const lock = part(head, spike, hair, [i * 15, 34 - i * i * 3, 6], [0, 0, -i * 0.36])
      oval(lock, light, [1.8, 7.5, 2], [-2, 17, 10.7], [-0.35, 0, -0.24])
    }
    glint(hairBase, true)
  } else {
    glint(oval(head, hair, [22, 42, 24], [31, 15, -29], [0, 0, 0.68]), true)
    oval(head, fabric, [19, 15, 18], [22, 42, -17])
    glint(oval(head, hair, [32, 13, 16], [12, 30, 25], [0, 0, -0.47]))
    oval(head, hair, [20, 12, 14], [-23, 27, 20], [0, 0, 0.59])
  }
}

/** Height of the lower rim and the center of the hair underneath it. */
const CROWN_FIT: Record<Style, [number, number]> = {
  cap: [49, -4], puffs: [43, -4], quiff: [49, 6], bob: [44, -6],
  beanie: [55, -6], headphones: [45, -4], spikes: [44, 2], pony: [43, 0],
}

function winnerCrown(head: THREE.Group, style: Style) {
  const [height, center] = CROWN_FIT[style]
  const crown = group(head, [0, height, center])
  // A single flared, hollow circlet. Both walls share the same scalloped
  // profile, so the points have thickness even when seen from above.
  const profile = [[27, 0], [29, 2], [30, 14], [31, 18], [28, 18], [26, 13], [24, 0], [27, 0]]
  const shape = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 72)
  const positions = shape.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i)
    if (y < 18) continue
    const phase = Math.floor(i / profile.length) % 12
    const peak = (Math.abs(phase - 6) / 6) ** 1.75
    const flare = 1 + 0.13 * peak
    positions.setXYZ(i, positions.getX(i) * flare, y + 19 * peak, positions.getZ(i) * flare)
  }
  shape.computeVertexNormals()
  const gold = paint('#ffbc19')
  const shine = paint('#fff18c', false)
  const frame = paint('#913811', false)
  part(crown, shape, gold)
  // Velvet lining hides the hat button and the ends of spiky hair.
  oval(crown, paint('#ad281c', false), [27, 5, 27], [0, 13, 0])
  part(crown, new THREE.TorusGeometry(28, 2.8, 8, 48), gold, [0, 3, 0], [Math.PI / 2, 0, 0])
  part(crown, new THREE.TorusGeometry(30, 1.1, 8, 48), shine, [0, 5, 0], [Math.PI / 2, 0, 0])
  const ruby = paint('#ee311a', false)
  const jewel = new THREE.OctahedronGeometry(1)
  for (let i = 0; i < 6; i++) {
    const point = group(crown)
    point.rotation.y = i * Math.PI / 3
    oval(point, gold, [4.5, 4.5, 4.5], [0, 36, 33])
    oval(point, shine, [1.8, 1.3, 1.4], [-1, 38, 36])
    part(point, jewel, frame, [0, 15, 30]).scale.set(7, 9, 3)
    part(point, jewel, ruby, [0, 15, 31.5]).scale.set(5, 6.8, 3)
    oval(point, shine, [1.2, 1.7, 1], [-1, 17, 34])
  }
  return crown
}

/** The eyes and expressions are drawn once per state change, even at an eight-player table. */
function portrait(skin: string, style: Style) {
  const canvas = document.createElement('canvas')
  canvas.width = 800
  canvas.height = 400
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const ctx = canvas.getContext('2d')!
  ctx.scale(2, 2)
  ctx.translate(100, 100)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  const glasses = style === 'quiff'
  const bold = style === 'spikes' || style === 'cap'
  const grin = style === 'puffs' || style === 'pony'
  const dark = new THREE.Color(skin).g < 0.14
  function dot(x: number, y: number, rx: number, ry: number, color: string) {
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
    ctx.fillStyle = color
    ctx.fill()
  }
  let expression = ''
  function draw(state: string) {
    if (state === expression) return
    expression = state
    ctx.fillStyle = skin
    ctx.fillRect(-100, -100, 400, 200)
    for (const blink of [false, true]) {
      ctx.save()
      if (blink) ctx.translate(200, 0)
      expressionFrame(state, blink)
      ctx.restore()
    }
    texture.needsUpdate = true
  }

  function expressionFrame(state: string, blink: boolean) {
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.scale(s, 1)
      ctx.lineWidth = 4.5
      dot(26, 11, 9, 5, dark ? '#ff916c80' : '#ff624a69')
      if (style === 'cap' || style === 'pony' || glasses) {
        for (const [x, y] of [[20, 10], [27, 9], [24, 14]]) dot(x, y, 1.35, 1.35, dark ? '#361917' : '#572a1ca0')
      } else {
        dot(28, 10, 2.5, 1, '#fff2bf88')
      }
      if (state === 'out') {
        ctx.stroke(new Path2D('M9 -10L22 3 M9 3L22 -10'))
        ctx.lineWidth = 3.1
        ctx.stroke(new Path2D('M9 -17Q15 -13 22 -17'))
      } else if (blink && state === 'calm') {
        ctx.stroke(new Path2D('M8 -2Q15 4 22 -2'))
      } else if (state === 'won') {
        ctx.stroke(new Path2D('M7 -1Q15 -18 23 -1'))
      } else {
        const panic = state === 'panic'
        const x = panic ? 14 : 15
        dot(15.5, -3, panic ? 11 : 8.2, panic ? 12 : bold ? 8.2 : 9.4, '#fffdf2')
        ctx.lineWidth = panic ? 2.7 : 2
        ctx.stroke()
        dot(x, -3, panic ? 4.4 : 5.9, panic ? 5.4 : bold ? 6.6 : 7.8, '#22151a')
        dot(x - s * 1.9, -6, 2.2, 2.2, 'white')
        if (grin && !panic) ctx.stroke(new Path2D('M21 -7l4 -4 M22 -4l4 -2'))
      }
      if (state === 'panic' || state === 'calm') {
        ctx.lineWidth = bold ? 4.5 : 3.3
        const brow = bold ? 'M7 -13Q16 -20 24 -18' : 'M9 -16Q16 -21 23 -16'
        ctx.stroke(new Path2D(state === 'panic' ? 'M6 -21Q16 -21 24 -14' : brow))
      }
      if (glasses) {
        ctx.beginPath()
        ctx.arc(16, -3, 14, 0, Math.PI * 2)
        ctx.moveTo(0, -3)
        ctx.lineTo(2, -3)
        ctx.lineWidth = 3
        ctx.stroke()
        ctx.strokeStyle = '#fff7e39c'
        ctx.lineWidth = 2.2
        ctx.stroke(new Path2D('M19 -13Q24 -12 26 -7'))
      }
      ctx.restore()
    }
    ctx.strokeStyle = dark ? '#ffb07b88' : '#8b3d2380'
    ctx.lineWidth = 2.2
    ctx.stroke(new Path2D('M-2 7Q0 9 2 7'))
    ctx.strokeStyle = INK
    ctx.lineWidth = 4
    if (state === 'panic') {
      if (bold || glasses) {
        const teeth = new Path2D('M-11 20 Q-10 10 0 12 Q10 10 11 20 Q0 19 -11 20Z')
        ctx.fillStyle = '#fff9e9'
        ctx.fill(teeth)
        ctx.stroke(teeth)
      } else {
        dot(0, 20, 8, 9, INK)
        dot(0, 25, 5, 2.8, '#ff7360')
      }
      const sweat = new Path2D('M31 -13 Q42 1 32 2 Q24 1 31 -13Z')
      ctx.fillStyle = '#a9f2ff'
      ctx.fill(sweat)
      ctx.lineWidth = 1.8
      ctx.stroke(sweat)
    } else if (state === 'out') {
      ctx.stroke(new Path2D('M-8 20Q0 14 8 20'))
    } else if (state === 'won' || grin) {
      const smile = new Path2D('M-12 12 Q-11 26 0 26 Q10 26 12 12 Q0 15 -12 12Z')
      ctx.fillStyle = INK
      ctx.fill(smile)
      ctx.stroke(smile)
      ctx.save()
      ctx.clip(smile)
      dot(1, 26, 8, 5, '#ff7360')
      ctx.fillStyle = '#fff8ed'
      ctx.fillRect(-12, 11, 24, 6)
      ctx.restore()
    } else {
      const mouth = bold ? 'M-9 17Q4 24 11 12' : style === 'headphones' ? 'M-9 16Q0 21 9 16' : 'M-10 15Q0 27 10 15'
      ctx.stroke(new Path2D(mouth))
    }
  }
  return { texture, draw }
}

export function buildPlayer(scene: THREE.Scene, index: number, outfit: Outfit) {
  const style = STYLES[outfit.style]
  const colors = { style: style.id, shirt: SHIRTS[outfit.shirt][1], skin: TONES[outfit.tone], hair: style.hair }
  const root = group(scene)
  const person = group(root)
  const fabric = paint(colors.shirt)
  const skin = paint(colors.skin)
  const hair = paint(colors.hair)
  const shoes = paint('#fffaf1')
  const denim = paint('#30334b')
  shadow(root, 51, 31)
  const trim = paint('#fff4db', false)
  const ribbing = paint(fabric.color.clone().multiplyScalar(0.6), false)
  // The same shoe fits either foot. Run the sculpt's bend axis heel to
  // toe, so the high collar can sit behind the lower, wider toe box.
  const sole = sculpt([[0, -8, 0], [16, -7.9, 12], [18, -6, 13.5], [18, -4, 13.5]], 0.78)
  const trainer = sculpt([[17.8, -5, 13.4], [18.2, -2, 13.4], [17, 2, 13],
    [14, 5, 12, -2], [10, 9, 10, -6], [0, 10, 0, -6]], 0.79)
  const sleeve = sculpt([[9, -16, 10], [10.5, -13, 11], [10.2, 0, 11], [8, 5, 9], [0, 8, 0]])
  const cuff = sculpt([[8, -18, 9], [10.7, -17, 11], [10.7, -13, 11.3], [10, -12, 10]])
  const limbs = [-1, 1].map((side) => {
    const leg = group(person, [side * 13, 27, 0])
    oval(leg, denim, [11, 13, 11], [0, -6, 0])
    const shoe = group(leg, [side, -19, 5])
    shoe.rotation.y = side * 0.18
    part(shoe, sole, denim).rotation.y = -Math.PI / 2
    part(shoe, trainer, shoes).rotation.y = -Math.PI / 2
    oval(shoe, fabric, [7, 5.5, 2.5], [0, 2, -15.3], [0.18, 0, 0])
    oval(shoe, trim, [4, 1.2, 1], [0, 2, -17.4])
    oval(shoe, fabric, [10.8, 3.7, 10.5], [0, 5.1, 7], [0.43, 0, 0])
    for (const z of [8, 12]) oval(shoe, trim, [6.5, 1.2, 1.25], [0, 13.4 - z * 0.58, z])
    const arm = group(person, [side * 24, 54, 0])
    part(arm, sleeve, fabric)
    if (outfit.reward !== 1) part(arm, cuff, trim)
    oval(arm, skin, [7.8, 9, 8], [0, -18, 2])
    const hand = clenchedHand(arm, skin)
    hand.position.set(0, -27, 5)
    hand.scale.set(side * 0.64, -0.68, 0.7)
    hand.rotation.set(-0.17, side * 0.18, side * 0.08)
    return { arm, side, leg }
  })
  part(person, sculpt([[0, 20, 0], [26, 24, 20], [26, 46, 21], [22, 59, 18], [0, 65, 0]]), fabric)
  const moveGear = outfit.reward ? dressReward(person, limbs, outfit.reward) : undefined
  if (!outfit.reward) {
    // Fold the hood down the back, above the lightning badge.
    oval(person, fabric, [24, 10, 13], [0, 54, -15])
    stroke(person, ribbing, 2.1, [-19, 58, -21], [0, 52, -28], [19, 58, -21])
    part(person, sculpt([[24, 22, 19], [27, 23, 21], [27, 26, 21], [26, 27, 20]]), ribbing)
    if (outfit.style % 2) {
      const stripe = new THREE.CylinderGeometry(29.1, 29, 3, 32, 1, true)
      for (const y of [33, 40]) part(person, stripe, trim, [0, y, 0]).scale.z = 0.787
      stroke(person, trim, 2.2, [-15, 59, 14], [0, 51, 21], [15, 59, 14])
    } else {
      patch(person, ribbing, [0, 32, 19], [-14, -3], [-9, 4], [9, 4], [14, -3])
      for (const s of [-1, 1]) {
        stroke(person, trim, 1.55, [s * 12, 57, 17], [s * 5, 53, 21], [s * 7, 46, 23], [s * 8, 41, 22])
        oval(person, trim, [2, 2.6, 2], [s * 8, 41, 22])
      }
    }
    const emblem = group(person, [0, 37, -22])
    emblem.scale.setScalar(0.77)
    emblem.rotation.y = Math.PI
    patch(emblem, paint(INK, false), [0, 0, 0], [-1, 15], [-12, -2], [-3, -2], [-7, -15], [12, 3], [3, 3], [8, 15])
    patch(emblem, trim, [0, 0, 4], [0, 12], [-8, 0], [0, 0], [-3, -10], [8, 1], [0, 1], [5, 12])
  }

  const head = group(person, [0, 99, 0])
  const face = portrait(colors.skin, colors.style)
  const cheeks = paint(0xffffff)
  cheeks.map = face.texture
  part(head, sculpt([[0, -40, 0], [27, -35, 28], [41, -20, 37], [42, 9, 37], [35, 31, 32], [0, 42, 0]], 0.76, true), cheeks)
  const ear = paint(new THREE.Color(colors.skin).multiplyScalar(0.64), false)
  for (const s of [-1, 1]) {
    oval(head, skin, [10, 13, 10], [s * 40, -5, 0])
    oval(head, ear, [4, 6.5, 3.8], [s * 44, -5, 6])
  }
  hairstyle(head, colors.style, hair, fabric)

  // Only the winner needs the crown geometry. Reuse it on rematches.
  let crown: THREE.Group | undefined

  // Corner marks keep the active seat visible during a jump.
  const ring = group(root)
  const marker = new THREE.MeshBasicMaterial({ color: '#ff3017' })
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    part(ring, new THREE.BoxGeometry(30, 3, 7), marker, [x * 36, 2, z * 37])
    part(ring, new THREE.BoxGeometry(7, 3, 24), marker, [x * 48, 2, z * 28])
  }
  let threw = -10, caught = -10, knocked = -10
  let state = ''
  function pose(next: 'out' | 'panic' | 'calm' | 'won', t: number) {
    if (state === next) return
    if (next === 'panic') caught = t
    if (state && next === 'out') knocked = t
    ring.visible = next === 'panic'
    state = next
    face.draw(state)
    if (state === 'won') crown ??= winnerCrown(head, colors.style)
    if (crown) crown.visible = state === 'won'
    for (const material of [skin, fabric, hair, cheeks, denim, shoes]) {
      material.color.set(material === skin ? colors.skin : material === fabric ? colors.shirt :
        material === hair ? colors.hair : material === denim ? '#30334b' : '#ffffff')
      if (state === 'out') material.color.lerp(new THREE.Color('#908b88'), 0.75)
    }
  }
  function animate(t: number, dt: number, tilt: number) {
    const won = state === 'won', panic = state === 'panic', out = state === 'out'
    const pulse = (start: number, duration: number) => t > start && t - start < duration ? Math.sin(Math.PI * (t - start) / duration) : 0
    const toss = pulse(threw, 0.48)
    const hop = pulse(caught + 0.24, 0.41)
    const tumble = out ? pulse(knocked, 0.52) : 0
    moveGear?.(t ? t + index * 0.42 : 0, Math.max(hop, tumble, toss * 0.4))
    const sit = out ? (t ? THREE.MathUtils.smootherstep(t - knocked, 0.22, 0.54) : 1) : 0
    ring.scale.setScalar(1 + Math.sin(t * 6) * 0.07)
    const beat = Math.sin(t * (2.6 + 0.15 * (index % 4)) + index * 2.4)
    const blink = (t + index * 1.61) % (4.3 + index * 0.18)
    face.texture.offset.x = t && blink < 0.13 ? 0.5 : 0
    person.rotation.z = THREE.MathUtils.damp(person.rotation.z, out ? tumble * 0.58 : panic ? Math.sin(t * 36) * 0.05 : 0, 10, dt)
    person.position.y = won ? Math.abs(Math.sin(t * 5)) * 10 : hop * 24 + tumble * 38 + toss * 8 - sit * 11
    person.scale.y = 1 + beat * 0.012 - 0.09 * (out ? pulse(knocked + 0.48, 0.24) : 0)
    person.rotation.x = sit * 0.09
    head.rotation.x = -tilt + (out ? 0.03 : panic ? 0 : beat * 0.045)
    head.rotation.z = out ? 0.16 + beat * 0.02 : 0.04 * beat
    head.rotation.y = panic ? 0 : 0.085 * Math.sin(t * 1.25 + index * 3)
    for (const { arm, side, leg } of limbs) {
      leg.rotation.x = -sit * 1.53
      arm.rotation.x = -0.13 - 0.59 * sit
      const raised = won ? 2.05 + beat * 0.16 : panic ? 1.72 + Math.sin(t * 23 + side) * 0.16 : out ? 0.23 + tumble : 0.39 + 0.055 * beat
      arm.rotation.z = THREE.MathUtils.damp(arm.rotation.z, side * (raised + (side === (root.rotation.y > 1.6 ? 1 : -Math.sign(root.position.x)) ? toss * 2.25 : 0)), 14, dt)
    }
  }
  return { root, pose, animate, toss: (t: number) => { threw = t } }
}
