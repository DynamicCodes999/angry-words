import * as THREE from 'three'
import type { Look } from '@/lib/types'
import { expression, HAIR, hairPath, INK, mustachePath, SKIN } from './normArt.ts'
import { normGesture, normSteam, type Routine } from './normMotion.ts'
import { batchStatic, clenchedHand, group, keepShared, oval, paint, part, patch, relief, sculpt, shadow, stroke } from './sculpt.ts'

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

function outfit(base: THREE.Group, compact: boolean) {
  // Turn at the belt. Keep the shirt, arms and head in the same drawing
  // coordinates as the trousers, without moving the legs or contact shadow.
  const waist = group(base, [0, 60, 0])
  const body = group(waist, [0, -60, 0])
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
  oval(base, pants, [43, 20, 32], [0, 47, 0], undefined, compact)
  part(base, sculpt([[37, 50, 29], [43, 52, 32], [43, 61, 32], [38, 63, 29]], 1, false, compact), leather)
  patch(base, brass, [0, 55, 32], [-8, -5], [-8, 5], [8, 5], [8, -5])
  patch(base, shoe, [0, 55, 35], [-5, -2], [-5, 2], [5, 2], [5, -2])
  stroke(base, brass, 1.3, [2, 55, 39], [8, 55, 39])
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
    const leg = group(base, [side * 21, 39, 0])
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
    const forearm = part(elbow, forearmGeom, skin, [0, 0, 0], [Math.PI / 2, 0, 0])
    const fist = group(elbow, [0, 0, 31])
    clenchedHand(fist, skin, compact)
    // Short ink lines sit in the grooves between knuckles. The thumb folds
    // in from the inside edge on both hands because the shoulder is mirrored.
    for (const x of [-4.3, 6.9]) {
      stroke(fist, creases, 0.76, [x - 1.5, 13.8, 9], [x - 0.9, 10, 12], [x - 0.4, 5, 13.3])
    }
    stroke(fist, creases, 0.85, [-3, 3, 13.5], [1.6, 1, 13.5], [2.2, -2, 13.5], [-2, -6, 13.5])
    batchStatic(fist)
    arms.push({ shoulder, elbow, forearm, fist, side })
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
  batchStatic(base)
  return { arms, legs, necktie, waist, chest: body }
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
  const { arms, legs, necktie, waist, chest } = outfit(body, compact)
  const head = group(chest, [0, 175, 0])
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
    // Keep the previous face intact until its replacement is ready to draw.
    function apply(image: HTMLImageElement) {
      face.image = image
      face.needsUpdate = true
      setExpression(next, features)
      ready()
    }
    const cached = portraitCache.get(key)
    if (cached) {
      apply(cached)
    } else {
      const image = new Image()
      pending = image
      image.onload = () => {
        if (pending !== image) return
        pending = undefined
        image.onload = image.onerror = null
        portraitCache.set(key, image)
        apply(image)
      }
      image.onerror = () => {
        if (pending !== image) return
        cancelPortrait()
        portrait = ''
        onError()
      }
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
    }
  }

  function setExpression(next: Look, features: ReturnType<typeof expression>) {
    look = next
    mood = features.mood
    if (jaw !== features.jaw) {
      jaw = features.jaw
      cheeks.geometry = skull(jaw, compact)
    }
    skin.color.set(features.skin)
    nose.color.set(mood >= 4 ? '#ea6250' : '#ed9672')
    comb.visible = mood < 3
    strays.visible = mood === 3 || mood === 4
    whiskers[0].visible = !features.up
    whiskers[1].visible = features.up
    for (const arch of brows) {
      const { side, brow } = arch
      const tip = features.brow[side < 0 ? 0 : 1]
      const middle = features.brow[2]
      arch.rest = 104 - middle
      brow.position.z = middle > 64 ? 53 : 46
      const rise = middle - tip - 7
      brow.rotation.order = 'YXZ'
      brow.rotation.set(0, side * 0.48, side * Math.atan2(rise, 44))
      brow.scale.x = side * Math.hypot(44, rise) / 44
    }
    fire.visible = mood >= 5
    for (const { puff } of steam) puff.visible = mood >= 4
    raise = look === 'happy' ? 1.62 : mood >= 4 ? 1.04 : mood >= 2 && features.mad ? 0.45 : 0
  }

  function animate(time: number, dt: number, elapsed: number | null, tilt: number, tuck: number, swing: number, routine?: Routine) {
    const gesture = normGesture(look, mood >= 4, elapsed, routine)
    const grin = look === 'smug'
    const { pressure, delayed, tremor } = normSteam(mood >= 4 ? elapsed : null, routine)
    const shake = tremor * (1 - tuck)
    // Follow from the last drawn pose, even when a second poke interrupts
    // the first. Still frames and the first render go straight to their pose.
    const weight = elapsed === null || dt >= 1 ? 1 : 1 - Math.exp(-18 * dt)
    const follow = (from: number, to: number) => THREE.MathUtils.lerp(from, to, weight)
    waist.rotation.x = follow(waist.rotation.x, gesture.bow)
    waist.rotation.y = follow(waist.rotation.y, gesture.twist)
    waist.rotation.z = follow(waist.rotation.z, gesture.lean)
    head.position.y = follow(head.position.y, 175 + jaw * 0.34 - gesture.dip - 4 * pressure)
    head.position.z = follow(head.position.z, gesture.dip * 0.6)
    head.rotation.x = follow(head.rotation.x, -tilt - swing * 0.32 + gesture.nod)
    head.rotation.y = follow(head.rotation.y, gesture.turn)
    head.rotation.z = follow(head.rotation.z, gesture.roll + (grin ? -0.085 : 0) - swing * 0.07 + 0.16 * shake)
    const blink = time % 7.9
    const closed = gesture.blink > 0.45 || (blink > 3.14 && blink < 3.29) || (blink > 7.08 && blink < 7.22)
    face.offset.x = closed ? 0.5 : 0
    for (const { side, brow, rest } of brows) {
      brow.position.y = follow(brow.position.y, rest + (side === 1 ? gesture.brow : 0) - (closed ? 2 : 0))
    }
    const mustache = whiskers[look === 'happy' || look === 'laughing' ? 1 : 0]
    const lip = mood >= 5 ? 8 : mood === 4 ? 6 : 0
    mustache.position.y = follow(mustache.position.y, lip + 39 * gesture.whiskers)
    // Switch drawing order at the nose. Easing through the snout slices it
    // in half, especially on the smaller bounce as the mustache lands.
    mustache.position.z = mustache.position.y - lip > 10 ? 94 : 55
    mustache.rotation.x = follow(mustache.rotation.x, -gesture.nod * 0.5 + 0.09 * swing)
    mustache.rotation.z = follow(mustache.rotation.z, (grin ? -0.035 : 0) - gesture.roll * 0.4 + 0.28 * gesture.whiskers)
    necktie.rotation.x = follow(necktie.rotation.x, -0.06 - 0.43 * tuck + 0.27 * swing - Math.abs(gesture.tie) * 0.5)
    necktie.rotation.z = follow(necktie.rotation.z, 0.1 * tuck + 0.12 * swing + gesture.tie)
    for (const { side, leg, foot } of legs) {
      leg.rotation.z = side * (0.13 + 0.27 * tuck)
      leg.rotation.x = (side === 1 ? 0.89 : -0.66) * tuck
      foot.rotation.x = -0.22 * tuck + 0.14 * swing
    }
    for (const { side, shoulder, elbow, forearm, fist } of arms) {
      const accent = gesture.fists + 0.14 * pressure + side * (gesture.lead - 0.34 * shake)
      shoulder.position.y = follow(shoulder.position.y, 99 + accent * 6 + (grin ? side * 1.6 : 0))
      // The cover camera is orthographic. Exaggerate the approaching fist
      // as the shoulder swings forward to give each punch foreshortening.
      const jab = Math.max(0, side * gesture.punch)
      const punch = follow((fist.scale.x - 1) / 0.65, jab)
      shoulder.rotation.y = -side * 0.4 * punch
      fist.scale.setScalar(1 + 0.65 * punch)
      forearm.scale.y = 1 + 0.65 * punch
      fist.position.z = 31 * forearm.scale.y
      const target = THREE.MathUtils.clamp(raise + accent + (side === 1 ? 0.52 : 0.83) * tuck, -0.15, routine ? 1.25 : 1.62)
      const reach = follow(side * shoulder.rotation.z, THREE.MathUtils.lerp(target, 0.52, jab))
      shoulder.rotation.z = side * reach
      shoulder.rotation.x = -0.35 * swing - 0.34 * punch
      elbow.rotation.x = -0.16 - 0.21 * tuck + 0.12 * punch
      elbow.rotation.y = Math.min(0.86, 1.02 * reach - 0.16) - 0.18 * punch
      fist.rotation.y = -elbow.rotation.y * 0.82 + 0.66 * punch
      fist.rotation.z = -reach * 0.64 - 0.09
    }
    // Flare the outer flames sideways, keeping the center below the frame.
    if (fire.visible) flames.forEach(({ flame, height, lean }, i) => {
      const wave = 7 * time + i * 1.76
      const flicker = Math.sin(wave) * 0.07 + Math.sin(time * 11 + i) * 0.022
      flame.scale.y = height * (1 + flicker + Math.abs(lean) * 0.42 * pressure)
      flame.rotation.y = Math.sin(4.2 * time + i) * 0.26
      flame.rotation.z = lean * (1 + 0.45 * pressure) + Math.cos(wave * 0.68) * 0.065 - 0.14 * swing
    })
    for (const { side, puff } of steam) {
      if (!puff.visible) continue
      const phase = Math.sin(3.8 * time + side * 0.52)
      // Stagger the two jets without adding particles or draw calls.
      const jet = side === (routine?.side ?? 1) ? pressure : delayed
      puff.rotation.z = side * (phase * 0.08 - jet * 0.48)
      puff.scale.setScalar(0.88 + phase * 0.12 + jet * 0.46)
    }
  }
  return { root, body, head, shade, pose, animate, dispose: cancelPortrait }
}
