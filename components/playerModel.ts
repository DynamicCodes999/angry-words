import * as THREE from 'three'
import { SHIRTS, STYLES, TONES, type Outfit } from '@/lib/outfit'
import { INK } from './normArt'
import { group, oval, paint, part, patch, sculpt, shadow, stroke } from './sculpt'

type Style = typeof STYLES[number]['id']

function hairstyle(head: THREE.Group, style: Style, hair: THREE.Material, fabric: THREE.MeshLambertMaterial) {
  const white = paint('#fff7e7')
  const trim = paint('#fff4d8', false)
  const gold = paint('#ffce44', false)
  const band = paint('#2c2636')
  const hairBase = oval(head, hair, [45, 40, 42], [0, 10, -7])
  if (style === 'cap') {
    hairBase.scale.set(44, 33, 41)
    oval(head, fabric, [47, 27, 45], [0, 31, -4])
    oval(head, fabric, [42, 4, 24], [9, 24, 31], [-0.08, -0.25, 0])
    oval(head, white, [6, 4, 6], [0, 58, -4])
    oval(head, trim, [11, 10, 3], [-4, 39, 39], [-0.27, 0, 0])
    // Snap and two embroidered seams are visible over the player's shoulder.
    oval(head, hair, [16, 8, 2.5], [0, 22, -47])
    oval(head, trim, [14, 2.4, 2], [0, 18, -48])
    for (const side of [-1, 1]) stroke(head, trim, 1.1, [0, 58, -5], [side*14, 53, -26], [side*23, 43, -38], [side*27, 27, -40])
    patch(head, paint(fabric.color, false), [-4, 39, 42],
      [1, 6], [-5, -1], [-1, -1], [-2, -6], [5, 1], [1, 1]).rotation.x = -0.27
  } else if (style === 'puffs') {
    for (const side of [-1, 1]) {
      oval(head, fabric, [19, 12, 20], [side * 31, 33, 0], [0, 0, -side * 0.7])
      oval(head, hair, [25, 24, 24], [side * 39, 41, -3])
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4
        oval(head, hair, [13, 13, 13], [side * 39 + Math.sin(a) * 15, 41 + Math.cos(a) * 15, 4])
      }
      oval(head, hair, [22, 12, 17], [side * 18, 29, 23], [0, 0, -side * 0.45])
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
    oval(head, hair, [40, 14, 20], [0, 30, 24])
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
      stroke(head, trim, 1.3, [47*Math.sin(a), 36, -47*Math.cos(a)-5], [33*Math.sin(a), 55, -33*Math.cos(a)-6], [0, 67, -6])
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
    oval(head, hair, [36, 16, 19], [-7, 32, 23], [0, 0, 0.32])
  } else if (style === 'spikes') {
    const spike = sculpt([[0, 0, 0], [15, 8, 14], [11, 20, 10, 3], [0, 35, 0, 10]])
    for (let i = -2; i <= 2; i++) part(head, spike, hair, [i * 15, 34 - i * i * 3, 6], [0, 0, -i * 0.36])
  } else {
    oval(head, hair, [22, 42, 24], [31, 15, -29], [0, 0, 0.68])
    oval(head, fabric, [19, 15, 18], [22, 42, -17])
    oval(head, hair, [32, 13, 16], [12, 30, 25], [0, 0, -0.47])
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
      ctx.lineWidth = 4
      dot(26, 11, 9, 5, '#eb604a70')
      if (style === 'cap' || style === 'pony' || glasses) {
        for (const [x, y] of [[20, 10], [27, 9], [24, 14]]) dot(x, y, 1.35, 1.35, '#572a1ca0')
      }
      if (state === 'out') {
        ctx.stroke(new Path2D('M10 -10L22 2 M10 2L22 -10'))
      } else if (blink && state === 'calm') {
        ctx.stroke(new Path2D('M9 -2Q15 2 21 -2'))
      } else if (state === 'won') {
        ctx.stroke(new Path2D('M8 -3Q15 -15 23 -3'))
      } else {
        if (state === 'panic') {
          dot(15, -3, 11, 13, 'white')
          ctx.lineWidth = 2.5
          ctx.stroke()
        }
        dot(15, -3, 5.5, state === 'panic' ? 7 : bold ? 6 : 8, '#1f1616')
        dot(13, -6, 2.25, 2.25, 'white')
        ctx.lineWidth = bold ? 4.5 : 3
        const brow = bold ? 'M8 -13Q18 -20 23 -18' : 'M9 -16Q15 -20 22 -16'
        ctx.stroke(new Path2D(state === 'panic' ? 'M8 -20L21 -16' : brow))
        if (grin && state === 'calm') ctx.stroke(new Path2D('M19 -6l4 -3'))
      }
      if (glasses) {
        ctx.beginPath()
        ctx.arc(16, -3, 14, 0, Math.PI * 2)
        ctx.moveTo(0, -3)
        ctx.lineTo(2, -3)
        ctx.lineWidth = 3
        ctx.stroke()
      }
      ctx.restore()
    }
    ctx.lineWidth = 4
    if (state === 'panic') {
      if (bold || glasses) {
        const teeth = new Path2D('M-11 20 Q-10 10 0 12 Q10 10 11 20 Q0 19 -11 20Z')
        ctx.fillStyle = '#fff9e9'
        ctx.fill(teeth)
        ctx.stroke(teeth)
      } else dot(0, 18, 7, 9, INK)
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
  const limbs = [-1, 1].map((side) => {
    const leg = group(person, [side * 13, 27, 0])
    oval(leg, denim, [12, 15, 13], [0, -9, 0])
    const shoe = group(leg, [side, -19, 5])
    shoe.rotation.y = side * 0.15
    oval(shoe, shoes, [13, 8, 17], [0, 0, 0])
    oval(shoe, denim, [13.5, 3.1, 17.5], [0, -5, 0])
    oval(shoe, fabric, [9, 4, 9], [0, 4, 4])
    for (const z of [6, 10]) oval(shoe, trim, [6.4, 1.3, 1.4], [0, 7, z])
    const arm = group(person, [side * 24, 54, 0])
    oval(arm, fabric, [10, 15, 11], [0, -7, 0])
    oval(arm, trim, [10, 4, 11], [0, -15, 1])
    oval(arm, skin, [10, 11, 11], [0, -24, 5])
    oval(arm, skin, [5, 7, 6], [-side * 7, -22, 12])
    return { arm, side, leg }
  })
  part(person, sculpt([[0, 20, 0], [26, 24, 20], [26, 46, 21], [22, 59, 18], [0, 65, 0]]), fabric)
  if (outfit.style % 2) {
    // Two bands hug the jersey rather than intersecting it at the waist.
    for (const y of [33, 40]) {
      part(person, new THREE.CylinderGeometry(29.1, 29, 3, 32, 1, true), trim, [0, y, 0]).scale.z = 0.787
    }
  } else {
    for (const s of [-1, 1]) {
      stroke(person, trim, 1.6, [s * 13, 57, 17], [s * 5, 53, 21], [s * 7, 46, 23], [s * 9, 39, 22])
      oval(person, trim, [2, 2.7, 2.5], [s * 9, 39, 22])
    }
  }

  const emblem = group(person, [0, 40, -22])
  emblem.rotation.y = Math.PI
  patch(emblem, paint(INK, false), [0, 0, 0], [-1, 15], [-12, -2], [-3, -2], [-7, -15], [12, 3], [3, 3], [8, 15])
  patch(emblem, trim, [0, 0, 4], [0, 12], [-8, 0], [0, 0], [-3, -10], [8, 1], [0, 1], [5, 12])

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
