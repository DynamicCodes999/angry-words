import * as THREE from 'three'
import type { Look } from '@/lib/types'
import { expression, HAIR, hairPath, INK, mustachePath, SKIN } from './normArt'
import { batchStatic, clenchedHand, group, keepShared, oval, paint, part, patch, relief, sculpt, shadow, stroke } from './sculpt'

const shirt = '#fffdf6'
const slacks = '#394353'
const leather = '#492c22'
const tie = '#3a994c'

/** These outlines from Norm are a move followed by a series of cubic Béziers. */
function cut(path: string) {
  const [x, y, ...coords] = path.match(/[\d.]+/g)!.map(Number)
  const shape = new THREE.Shape()
  shape.moveTo(x - 100, 100 - y)
  for (let i = 0; i < coords.length; i += 6) {
    shape.bezierCurveTo(coords[i] - 100, 100 - coords[i + 1], coords[i + 2] - 100, 100 - coords[i + 3], coords[i + 4] - 100, 100 - coords[i + 5])
  }
  return shape
}

function outfit(body: THREE.Group, compact: boolean) {
  const white = paint(shirt)
  const pants = paint(slacks)
  const shoe = paint(leather)
  const sole = paint(INK)
  const skin = paint(SKIN)
  const green = paint(tie)
  const seam = paint('#735445', false)
  const stripe = paint('#9ddb75', false)
  const brass = paint('#ffc441')
  const arms = []
  const legs = []
  const stitch = paint('#be855f', false)
  const fold = paint('#ddccbd', false)
  const creases = paint('#9c4c36', false)
  const cuffCloth = paint('#fff3df', false)
  oval(body, pants, [43, 20, 32], [0, 47, 0], undefined, compact)
  part(body, sculpt([[37, 50, 29], [43, 52, 32], [43, 61, 32], [38, 63, 29]], 1, false, compact), leather)
  patch(body, brass, [0, 55, 32], [-8, -5], [-8, 5], [8, 5], [8, -5])
  patch(body, shoe, [0, 55, 35], [-5, -2], [-5, 2], [5, 2], [5, -2])
  stroke(body, brass, 1.3, [2, 55, 39], [8, 55, 39])
  part(body, sculpt([[0, 57, 0], [41, 60, 32], [47, 69, 38], [46, 88, 39], [39, 111, 30], [18, 120, 19], [0, 121, 0]], 0.83, false, compact), white)
  oval(body, skin, [23, 19, 22], [0, 119, 0], undefined, compact)
  // Yoke, collar and folds on the side you see when he faces the far seats.
  stroke(body, seam, 1.05, [-37, 100, -23], [-23, 97, -34], [0, 96, -37], [23, 97, -34], [37, 100, -23])
  stroke(body, white, 5, [-27, 111, -16], [0, 107, -29], [27, 111, -16])
  stroke(body, seam, 0.95, [-28, 66, -31], [-23, 70, -34], [-13, 73, -38])
  stroke(body, seam, 0.95, [30, 65, -29], [23, 69, -34], [17, 70, -36])
  const legGeom = sculpt([[0, -25, 0], [19, -24, 20], [18, -6, 18], [20, 8, 19], [0, 16, 0]], 0.8, false, compact)
  const soleGeom = sculpt([[0, 0, 0], [19, 0.6, 29], [21, 3, 30], [20, 6, 29], [0, 7, 0]], 0.8, false, compact)
  const shoeGeom = sculpt([[0, 4, 0], [19, 5, 29], [20, 11, 29], [15, 18, 22], [0, 21, 0]], 0.82, false, compact)
  const cuffGeom = sculpt([[14, -5, 15], [17, -4, 18], [17, 3, 18], [15, 5, 16]], 1, false, compact)
  const forearmGeom = sculpt([[11, 0, 11], [12, 7, 12], [10, 22, 10], [11, 31, 10], [0, 34, 0]], 1, false, compact)
  for (const side of [-1, 1]) {
    const leg = group(body, [side * 21, 39, 0])
    leg.rotation.z = side * 0.13
    part(leg, legGeom, pants)
    // The shoes pivot with the leg. Counter the resting splay at the ankle
    // so the entire sole meets the roof when he lands.
    const foot = group(leg, [0, -39, 5])
    foot.rotation.order = 'ZXY'
    foot.rotation.z = -side * 0.13
    foot.rotation.y = side * 0.25
    part(foot, soleGeom, sole, [0, 0, 3])
    part(foot, shoeGeom, shoe, [0, 0, 3])
    // The toe seam wraps around the shoe. Bring it out past the trouser cuff.
    stroke(foot, stitch, 0.85, [-14, 12, 26], [-8, 15, 28], [0, 16, 29], [8, 15, 28], [14, 12, 26])
    stroke(foot, stitch, 1.1, [-7, 10, 32], [-4, 12, 32], [1, 12, 32])
    batchStatic(foot)
    legs.push({ leg, foot, side })

    const collar = patch(body, white, [0, 105, 39], [0, 1], [side * 21, 12], [side * 29, 5], [side * 15, -10])
    collar.rotation.y = side * 0.21
    const shoulder = group(body, [side * 38, 99, 0])
    // Work in one arm's coordinates, then mirror its pose at the shoulder.
    shoulder.scale.x = side
    oval(shoulder, white, [16, 22, 17], [10, -6, 0], [0, 0, 0.56], compact)
    const cuff = group(shoulder, [16, -16, 0])
    cuff.rotation.z = 0.56
    part(cuff, cuffGeom, cuffCloth)
    stroke(cuff, fold, 1, [-14.5, 3, 10.5], [-8, 3, 16.6], [0, 3, 18.6], [8, 3, 16.6], [14.5, 3, 10.5])
    stroke(cuff, fold, 1.1, [10, 3, -15], [16, 3, -6], [17, 3, 0], [16, 3, 6])
    oval(cuff, seam, [1.4, 2.6, 2.6], [16.6, -0.6, 3], undefined, compact)
    oval(cuff, white, [1, 1.8, 1.8], [17.3, -0.6, 3], undefined, compact)
    const hem = part(cuff, new THREE.TorusGeometry(17.2, 0.95, 6, compact ? 16 : 32), seam,
      [0, -3.8, 0], [Math.PI / 2, 0, 0])
    hem.scale.y = 18.2 / 17.2
    batchStatic(cuff)
    const elbow = group(shoulder, [22, -24, 0])
    oval(elbow, skin, [12, 12, 13], [0, 0, 0], undefined, compact)
    part(elbow, forearmGeom, skin, [0, 0, 0], [Math.PI / 2, 0, 0])
    const fist = group(elbow, [0, 0, 31])
    clenchedHand(fist, skin, compact)
    // Short ink lines sit in the grooves between knuckles. The thumb folds
    // in from the inside edge on both hands because the shoulder is mirrored.
    for (const x of [-4.3, 6.9]) {
      stroke(fist, creases, 0.76, [x - 1.5, 13.8, 9], [x - 0.9, 10, 12], [x - 0.4, 5, 13.3])
    }
    stroke(fist, creases, 0.85, [-3, 3, 13.5], [1.6, 1, 13.5], [2.2, -2, 13.5], [-2, -6, 13.5])
    batchStatic(fist)
    batchStatic(elbow)
    arms.push({ shoulder, elbow, fist, side })
  }
  // Breast pocket, with a red pen tucked behind the top seam.
  stroke(body, paint('#c82d22', false), 1.8, [30, 89.5, 33], [31.5, 98, 29])
  stroke(body, brass, 2, [31, 95.2, 30.6], [31.2, 96, 30.2])
  stroke(body, seam, 0.9, [18, 90, 37], [27, 89, 34], [36, 90, 28])
  stroke(body, seam, 0.7, [18, 90, 37], [19, 78, 37.5], [28, 74, 35], [36, 79, 30], [36, 90, 28])
  const necktie = group(body, [0, 100, 42])
  patch(necktie, green, [0, -16, 0], [-5, 15], [-10, -10], [0, -18], [10, -10], [5, 15])
  patch(necktie, stripe, [0, -16, 2], [-7, -4], [5.7, 4], [5, 6], [-6.6, -1.6])
  patch(necktie, stripe, [0, -16, 2], [-8, -10], [7, -0.6], [6.4, 0.2], [-7.9, -9])
  batchStatic(necktie)
  patch(body, green, [0, 101, 45], [-9, 6], [-6, -5], [6, -5], [9, 6])
  batchStatic(body)
  return { arms, legs, necktie }
}

function fireAndSteam(head: THREE.Group, compact: boolean) {
  const fire = group(head, [0, 57, -14])
  // Curved, tapering tongues. The yellow layer sits closest to his forehead.
  const lick = sculpt([[0, 0, 0], [22, 18, 15], [20, 39, 13, 4], [13, 53, 8, 7], [6, 68, 4, 3], [0, 82, 0, -5]], 1, false, compact)
  const flames = []
  for (const [color, z, size, count] of [['#ed3916', -12, 1, 5], ['#ff8210', 6, 0.82, 4], ['#ffde36', 18, 0.68, 3]] as const) {
    const material = paint(color, z < 0)
    for (let i = 0; i < count; i++) {
      const offset = i - (count - 1) / 2
      const flame = part(fire, lick, material, [offset * 20, -14 - Math.abs(offset) * 6, z], [0, 0, -offset * 0.21])
      const height = size * (1 - Math.abs(offset) * 0.1 + (i % 2 ? -0.06 : 0.025))
      flame.scale.set(i % 2 ? -1 : 1, height, 1)
      flames.push({ flame, height, lean: flame.rotation.z })
    }
  }
  const steam = [-1, 1].map((side) => {
    const puff = group(head, [side * 67, 9, -4])
    const cloud = paint('#fffefa')
    // A small puff breaks away from each plume as the pressure rises.
    oval(puff, cloud, [4, 4.5, 4], [side * 40, 44, 0], undefined, true)
    part(puff, sculpt([[1, 0, 1], [3, 9, 3, side * 12], [5, 15, 4, side * 17], [9, 26, 6, side * 20]], 1, false, compact), cloud)
    oval(puff, cloud, [12, 11, 10], [side * 27, 25, 0], undefined, compact)
    oval(puff, cloud, [15, 14, 13], [side * 23, 37, 0], undefined, compact)
    oval(puff, cloud, [11, 11, 11], [side * 10, 31, 0], undefined, compact)
    batchStatic(puff)
    return { side, puff }
  })
  return { fire, flames, steam }
}

const skullCache = new Map<string, THREE.BufferGeometry>()
function skull(jaw: number, compact: boolean) {
  const key = `${jaw}:${compact ? 1 : 0}`
  const cached = skullCache.get(key)
  if (cached) return cached
  const chin = -56 - jaw
  const geom = keepShared(sculpt([
    [0, chin, 0], [27, chin + 3, 31], [46, chin + 10, 46], [56, chin + 21, 51], [60 + jaw * 0.1, -20, 54],
    [55, 4, 52], [47, 29, 46], [42, 51, 41], [30, 68, 32], [16, 76, 18], [0, 78, 0],
  ], 0.76, true, compact))
  skullCache.set(key, geom)
  return geom
}

const portraitCache = new Map<string, HTMLImageElement>()

/** Sculpted in drawing units, with the face origin at (100, 100) and +Z toward the viewer. */
export function buildNorm(parent: THREE.Scene, compact = false) {
  const root = group(parent)
  const shade = shadow(root, 75, 43)
  const body = group(root)
  const { arms, legs, necktie } = outfit(body, compact)
  const head = group(body, [0, 175, 0])
  const face = new THREE.Texture()
  face.colorSpace = THREE.SRGBColorSpace
  const complexion = paint(0xffffff)
  complexion.map = face
  const cheeks = part(head, skull(0, compact), complexion)
  const hair = paint(HAIR)
  const strand = paint('#926a4e', false)
  const skin = paint(SKIN)
  const inner = paint('#b86650', false)
  const nose = paint('#ed9672')
  const shine = paint('#fff1dd', false)
  const tuft = relief(cut(hairPath), 28, 2, 0, compact)
  // Continue the drawn sideburns around the back of the skull. Tuck the
  // front half inside the head and sweep the hairline up over each ear.
  const fringe = sculpt([
    [0, -14, 0], [40, -11, 40], [56, -6, 54], [59, 12, 56], [54, 29, 53],
    [49, 36, 48], [38, 38, 39], [0, 39, 0],
  ], 0.76, false, compact)
  const hairline = fringe.attributes.position
  for (let i = 0; i < hairline.count; i++) {
    const x = hairline.getX(i), z = hairline.getZ(i)
    const lift = 13 * (x / 56) ** 2
    hairline.setY(i, hairline.getY(i) + lift + 2.2 * Math.sin(x * 0.21))
    if (z > 0) hairline.setZ(i, z * 0.18)
  }
  fringe.computeVertexNormals()
  part(head, fringe, hair)
  for (const x of [-22, -10, 2, 14]) {
    const depth = (n: number) => -56.7 + 0.0038 * n * n
    stroke(head, strand, 1.1, [x, 24, depth(x)], [x + 4, 18, depth(x + 4)], [x + 10, 14, depth(x + 10)])
  }
  const brows: { side: number; brow: THREE.Group; rest: number }[] = []
  const comb = group(head)
  const strays = group(head)
  const whiskers = [false, true].map((up) => {
    const lip = group(head, [0, 0, 55])
    part(lip, relief(cut(mustachePath(up)), 7, 2.8, 0.008, compact), hair)
    for (const s of [-1, 1]) {
      stroke(lip, strand, 1.3, [s * 10, -24, 9.5], [s * 20, -25, 7], [s * 31, -30, 2.5])
      stroke(lip, strand, 1, [s * 9, -29, 9.5], [s * 18, -31, 7.5], [s * 22, -34, 6])
    }
    batchStatic(lip)
    return lip
  })

  const arch = sculpt([[0, -2, 0], [7, 2, 6], [9, 20, 7, 2], [8, 36, 7, 4], [5, 45, 4, 3], [0, 47, 0, 1]], 1, false, compact)
  for (const side of [-1, 1]) {
    oval(head, skin, [15, 19, 12], [side * 58, 6, 0], undefined, compact)
    oval(head, inner, [8, 11, 4], [side * 61, 6, 10], undefined, compact)
    oval(head, skin, [5, 7, 4], [side * 59, 3, 12], undefined, compact)
    part(head, tuft, hair, [0, 0, -7]).scale.x = -side
    // Feather the sideburn into the hair at the nape.
    oval(head, hair, [9, 16, 20], [side * 49, 29, -13], [0.39, 0, 0], compact)
    for (const y of [22, 29]) {
      stroke(head, strand, 1.4, [side * 58, y + 5, 0], [side * 58, y, -12], [side * 54, y - 6, -23])
    }
    stroke(head, strand, 1.6, [side * 49, 38, 23], [side * 54, 28, 23], [side * 53, 19, 23])
    const brow = group(head)
    // A single continuous arch with a tapered outer tip, swept back around each temple.
    const ridge = group(brow)
    ridge.rotation.z = -Math.PI / 2
    part(ridge, arch, hair)
    for (const y of [10, 20, 30]) stroke(ridge, strand, 1.2, [-2, y - 3, 7], [4, y + 2, 7])
    batchStatic(ridge)
    brows.push({ side, brow, rest: 0 })
    stroke(strays, hair, 2.4, [side * 14, 75, 0], [side * 23, 86, 1], [side * 34, 86, 2])
  }
  stroke(strays, hair, 2.2, [0, 74, 0], [1, 91, 0], [10, 96, 0])
  stroke(comb, hair, 1.8, [-6, 76, 3], [-1, 86, 3], [8, 87, 3], [11, 82, 3])
  for (let i = 0; i < 3; i++) {
    stroke(comb, hair, 1.6, [-45, 39, 12], [-29, 58 + i * 4, 31 - i * 4], [0, 64 + i * 5, 37 - i * 6], [26, 58 + i * 5, 32 - i * 5], [41, 47, 22])
  }
  const snout = part(head, sculpt([[0, -24, 0], [14, -22, 13], [19, -14, 17], [16, -2, 14], [9, 8, 8], [0, 10, 0]], 1, false, compact), nose, [0, 0, 60])
  oval(snout, shine, [4.8, 3, 2], [-6, -8, 15], undefined, compact)
  batchStatic(strays)
  batchStatic(comb)
  batchStatic(head, new Set([cheeks]))
  const { fire, flames, steam } = fireAndSteam(head, compact)

  let mood = 0, jaw = 0, raise = 0
  let look: Look = 'mad'
  let portrait = ''
  let pending: HTMLImageElement | undefined
  function cancelPortrait() {
    if (!pending) return
    pending.onload = pending.onerror = null
    pending.removeAttribute('src')
    pending = undefined
  }

  function pose(rage: number, next: Look, svg: SVGSVGElement, ready: () => void, onError: () => void) {
    const features = expression(rage, next)
    const key = next + features.mood
    if (portrait === key) return
    cancelPortrait()
    portrait = key
    look = next
    mood = features.mood
    if (jaw !== features.jaw) {
      jaw = features.jaw
      cheeks.geometry = skull(jaw, compact)
    }
    const cached = portraitCache.get(key)
    if (cached) {
      face.image = cached
      face.needsUpdate = true
      ready()
    } else {
      const image = new Image()
      pending = image
      image.onload = () => {
        if (pending !== image) return
        pending = undefined
        image.onload = image.onerror = null
        portraitCache.set(key, image)
        face.image = image
        face.needsUpdate = true
        ready()
      }
      image.onerror = () => {
        if (pending !== image) return
        cancelPortrait()
        portrait = ''
        onError()
      }
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
    }
    skin.color.set(features.skin)
    nose.color.set(mood >= 4 ? '#ea6250' : '#ed9672')
    comb.visible = mood < 3
    strays.visible = mood === 3 || mood === 4
    whiskers[0].visible = !features.up
    whiskers[0].position.y = mood >= 5 ? 8 : mood === 4 ? 6 : 0
    whiskers[1].visible = features.up
    for (const arch of brows) {
      const { side, brow } = arch
      const tip = features.brow[side < 0 ? 0 : 1]
      const middle = features.brow[2]
      arch.rest = 104 - middle
      brow.position.set(0, arch.rest, middle > 64 ? 53 : 46)
      const rise = middle - tip - 7
      brow.rotation.order = 'YXZ'
      brow.rotation.set(0, side * 0.48, side * Math.atan2(rise, 44))
      brow.scale.x = side * Math.hypot(44, rise) / 44
    }
    fire.visible = mood >= 5
    for (const { puff } of steam) puff.visible = mood >= 4
    raise = look === 'happy' ? 1.62 : mood >= 4 ? 1.04 : mood >= 2 && features.mad ? 0.45 : 0
  }

  function animate(t: number, dt: number, tilt: number, tuck: number, swing: number) {
    // Brace, exhale and relax. The shoulders trail the chest, the tie
    // trails the shoulders. Keep fast motion for the actual pass and landing.
    const hot = mood >= 4
    const breath = t * (hot ? 3.8 : 2.15)
    const inhale = Math.sin(breath)
    const effort = hot ? Math.max(0, Math.sin(breath - 0.6)) ** 3 : 0
    const grin = look === 'smug'
    const laughing = look === 'laughing'
    const blink = t % 7.9
    const closed = (blink > 3.14 && blink < 3.29) || (blink > 7.08 && blink < 7.22)
    head.position.set(0, 175 + jaw * 0.34 + inhale * 1.2 - effort * 1.4, effort * 2)
    head.rotation.x = -tilt - swing * 0.32 + inhale * 0.022 + effort * 0.055
    head.rotation.z = Math.sin(t * 1.45) * 0.03 + (grin ? -0.085 : 0) - swing * 0.07
    face.offset.x = closed ? 0.5 : 0
    // A one-sided eyebrow lift on the smug look, both brows down to blink.
    const lift = grin ? 4 * Math.max(0, Math.sin(1.7 * t)) ** 5 : 0
    for (const { side, brow, rest } of brows) {
      const target = rest + (side === 1 ? lift : 0) - (closed ? 2 : effort * 1.4)
      brow.position.y = THREE.MathUtils.damp(brow.position.y, target, 17, dt)
    }
    const mustache = whiskers[look === 'happy' || laughing ? 1 : 0]
    mustache.rotation.x = -0.045 * inhale + 0.09 * swing
    mustache.rotation.z = (grin ? -0.035 : 0) + (laughing ? Math.sin(t * 12) * 0.035 : 0)
    if (laughing) body.position.y += Math.abs(Math.sin(t * 9)) * 5
    necktie.rotation.x = -0.06 - 0.43 * tuck + 0.27 * swing - 0.035 * Math.sin(breath - 0.6)
    necktie.rotation.z = 0.1 * tuck + 0.12 * swing + Math.sin(breath - 0.85) * 0.034
    for (const { side, leg, foot } of legs) {
      leg.rotation.z = side * (0.13 + 0.27 * tuck)
      leg.rotation.x = (side === 1 ? 0.89 : -0.66) * tuck
      foot.rotation.x = -0.22 * tuck + 0.14 * swing
    }
    for (const { side, shoulder, elbow, fist } of arms) {
      const shake = Math.sin(breath - 0.32 + side * 0.4) * (hot ? 0.065 : 0.033)
      shoulder.position.y = 99 + inhale * (hot ? 2.2 : 1.1) + (grin ? side * 1.6 : 0)
      const reach = Math.min(1.62, raise + (side === 1 ? 0.52 : 0.83) * tuck)
      shoulder.rotation.z = THREE.MathUtils.damp(shoulder.rotation.z, side * (reach + shake), 14, dt)
      shoulder.rotation.x = -0.35 * swing
      elbow.rotation.x = -0.16 - 0.21 * tuck
      elbow.rotation.y = THREE.MathUtils.damp(elbow.rotation.y, Math.min(0.86, 1.02 * reach - 0.16), 14, dt)
      fist.rotation.y = -elbow.rotation.y * 0.82
      fist.rotation.z = -reach * 0.64 - 0.09 - shake * 0.55
    }
    if (fire.visible) flames.forEach(({ flame, height, lean }, i) => {
      const wave = 7 * t + i * 1.76
      flame.scale.y = height * (1 + Math.sin(wave) * 0.07 + effort * 0.035)
      flame.rotation.y = Math.sin(4.2 * t + i) * 0.26
      flame.rotation.z = lean + Math.cos(wave * 0.68) * 0.065 - 0.14 * swing
    })
    for (const { side, puff } of steam) {
      const phase = (1 + Math.sin(breath - 0.82 + side * 0.52)) * 0.5
      puff.rotation.z = side * (phase - 0.5) * 0.16
      puff.scale.setScalar(0.76 + phase * 0.24)
    }
  }
  return { root, body, head, shade, pose, animate, dispose: cancelPortrait }
}
