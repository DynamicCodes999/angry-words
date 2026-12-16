import * as THREE from 'three'
import { INK } from './normArt'
import { batchStatic, group, keepShared, oval, paint, part, patch, relief, sculpt, stroke, type XYZ } from './sculpt'

type Limbs = { arm: THREE.Group; side: number }[]

// Mirror the mount, retaining one set of geometries and materials per player.
function pair(mount: THREE.Group, build: (side: THREE.Group) => void) {
  const right = group(mount)
  build(right)
  const left = right.clone()
  left.scale.x = -1
  mount.add(left)
  return [right, left]
}

// Bend both sides of a piece together so the border stays on the cloth.
function bend(geometry: THREE.BufferGeometry, depth: (x: number, y: number) => number) {
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + depth(p.getX(i), p.getY(i)))
  geometry.computeVertexNormals()
  return geometry
}

// The straps follow the rounded jersey and meet under the clasp.
function harness(person: THREE.Group, color: string, trim: string) {
  const strap = paint(color), edging = paint(trim, false)
  const front = group(person, [0, 42, 21])
  const wrap = (x: number, y: number) => -0.018 * x * x - Math.max(0, y) * 0.23
  pair(front, side => {
    const belt = new THREE.Shape()
    belt.moveTo(0, -4)
    belt.quadraticCurveTo(17, -3, 25, 10)
    belt.lineTo(19, 18)
    belt.quadraticCurveTo(14, 11, 0, 6)
    part(side, bend(relief(belt, 3, 1), wrap), strap)
    const stripe = new THREE.Shape()
    stripe.moveTo(0, -1)
    stripe.quadraticCurveTo(14, 0, 23, 12)
    stripe.lineTo(22, 14)
    stripe.quadraticCurveTo(14, 4, 0, 2)
    part(side, bend(relief(stripe, 0.8, 0.25), wrap), edging, [0, 0, 3.25])
  })
  return front
}

function bolt(parent: THREE.Group, at: XYZ, scale: number) {
  const mark = group(parent, at)
  mark.scale.setScalar(scale)
  patch(mark, paint(INK, false), [0, 0, 0], [0, 15], [-12, -2], [-3, -2], [-7, -15], [12, 3], [3, 3], [8, 15])
  patch(mark, paint('#ffcf30', false), [0, 0, 2.8], [1, 12], [-8, 0], [0, 0], [-3, -9], [8, 1], [0, 1], [5, 12])
}

function lightning(person: THREE.Group, back: THREE.Group, limbs: Limbs) {
  // A flared, ribbed gauntlet with conductive trim set into the turned ends.
  const guard = sculpt([[9, -20, 10], [13, -18, 14], [13, -15, 14], [12, -7, 13], [13, -5, 14], [12, -3, 13], [8, -2, 9]])
  const blue = paint('#2749ad'), piping = paint('#64efff', false)
  const band = new THREE.TorusGeometry(12.65, 1.6, 6, 24)
  const sleeve = new THREE.Group()
  part(sleeve, guard, blue)
  for (const y of [-16.5, -5]) part(sleeve, band, piping, [0, y, 0], [Math.PI / 2, 0, 0]).scale.y = 1.08
  for (const angle of [0, Math.PI]) {
    const plate = group(sleeve)
    plate.rotation.y = angle
    bolt(plate, [0, -11, 12.8], 0.64)
  }
  for (const { arm } of limbs) arm.add(sleeve.clone())
  for (const [mount, z] of [[person, 21], [back, -3]] as const) {
    oval(mount, blue, [15, 15, 3], [0, 41, z])
    part(mount, new THREE.TorusGeometry(13, 1.45, 6, 28), piping, [0, 41, z + 1.5])
    bolt(mount, [0, 41, z + 3], 1)
  }
}

function rocket(person: THREE.Group, back: THREE.Group) {
  const red = paint('#f02c33'), cream = paint('#fff2bb', false), seam = paint('#af1531', false)
  // Forked scarf tails curl back into the wind. The twin bands follow the wave.
  const shape = new THREE.Shape()
  shape.moveTo(-3, 6)
  shape.bezierCurveTo(16, 14, 31, 1, 58, 12)
  shape.lineTo(50, 0)
  shape.lineTo(59, -7)
  shape.bezierCurveTo(34, -15, 17, 0, -3, -6)
  const wave = (x: number) => 1.3 * Math.sin(x * 0.11) + x * 0.22
  const ribbon = bend(relief(shape, 4, 1.2), wave)
  const stripes = [33, 40].map(x => {
    const band = new THREE.Shape()
    band.moveTo(x, 7)
    band.lineTo(x + 3, 7)
    band.lineTo(x + 5, -8)
    band.lineTo(x + 2, -8)
    return bend(relief(band, 8, 0.45), wave)
  })
  const tails = [true, false].map(upper => {
    const tail = group(back, [14, 50, upper ? -4 : 0])
    tail.rotation.z = upper ? 0.29 : -0.38
    if (!upper) tail.scale.x = 0.86
    part(tail, ribbon, red)
    for (const band of stripes) part(tail, band, cream, [0, 0, -2])
    return tail
  })
  const scarf = group(person, [0, 54, 0])
  scarf.rotation.z = 0.1
  part(scarf, sculpt([[20, -10, 18], [30, -7, 25], [31, -1, 26], [29, 7, 21], [0, 7, 0]]), red)
  oval(scarf, seam, [31.5, 4, 26.7], [0, -3, 0])
  oval(scarf, red, [31, 6.5, 27], [0, 2, 0])
  for (const theta of [0.42, 0.6]) {
    const stripe = group(scarf, [31 * Math.sin(theta), -2, 26 * Math.cos(theta)])
    stripe.rotation.y = theta
    oval(stripe, cream, [1.45, 6.5, 1.5], [0, 0, 0], [0, 0, -0.21])
  }
  const fold = group(scarf, [-9, -6, 23])
  fold.rotation.z = 0.23
  patch(fold, red, [0, 0, 0], [-7, 4], [6, 3], [9, -18], [1, -16], [-6, -21])
  for (const y of [-7, -12]) patch(fold, cream, [0, y, 2], [-6, 0], [7, 1], [7, -0.2], [-6, -1])
  oval(fold, red, [10, 8, 6], [0, 1, 2], [0, 0, -0.48])
  oval(back, red, [10, 8, 7], [14, 50, -1])
  bolt(back, [0, 33, -3], 0.63)
  return (t: number, lift: number) => {
    tails[0].rotation.z = 0.29 + Math.sin(t * 5) * 0.08 + lift * 0.17
    tails[1].rotation.z = -0.38 + Math.sin(t * 5 - 0.8) * 0.11 + lift * 0.21
  }
}

function ember(person: THREE.Group, back: THREE.Group) {
  const crimson = paint('#9c1740'), orange = paint('#ff6328', false), gold = paint('#ffcd38', false)
  const cloak = group(back, [0, 55, -6])
  cloak.scale.y = 0.93
  const drape = (x: number, y: number) => -y * 0.53 - x * x * 0.0015
  const shape = new THREE.Shape()
  shape.moveTo(-24, 2)
  shape.quadraticCurveTo(0, 8, 24, 2)
  shape.bezierCurveTo(30, -15, 48, -27, 61, -40)
  shape.quadraticCurveTo(47, -37, 34, -45)
  shape.quadraticCurveTo(20, -42, 0, -49)
  shape.quadraticCurveTo(-20, -42, -34, -45)
  shape.quadraticCurveTo(-47, -37, -61, -40)
  shape.bezierCurveTo(-48, -27, -30, -15, -24, 2)
  part(cloak, bend(relief(shape, 3, 1.4), drape), crimson)
  pair(cloak, side => {
    // A gathered fold at each shoulder opens out into the fire pattern.
    const crease = new THREE.Shape()
    crease.moveTo(15, 1)
    crease.quadraticCurveTo(18, -7, 31, -21)
    crease.lineTo(23, -16)
    crease.lineTo(24, -23)
    crease.quadraticCurveTo(18, -18, 15, 1)
    part(side, bend(relief(crease, 1, 0.4), drape), paint('#670e32', false), [0, 0, 3.4])
    const fire = new THREE.Shape()
    fire.moveTo(0, -47)
    fire.lineTo(0, -16)
    fire.quadraticCurveTo(10, -22, 10, -33)
    fire.quadraticCurveTo(19, -31, 20, -18)
    fire.bezierCurveTo(30, -26, 23, -29, 35, -34)
    fire.lineTo(34, -24)
    fire.lineTo(55, -38)
    fire.quadraticCurveTo(44, -37, 34, -43)
    fire.quadraticCurveTo(19, -40, 0, -47)
    part(side, bend(relief(fire, 6, 0.6), drape), orange, [0, 0, -1.5])
    const spark = new THREE.Shape()
    spark.moveTo(0, -46)
    spark.lineTo(0, -28)
    spark.lineTo(8, -38)
    spark.lineTo(15, -32)
    spark.lineTo(19, -42)
    part(side, bend(relief(spark, 1, 0.5), drape), gold, [0, 0, 5])
  })
  const collar = harness(person, '#9c1740', '#ff6328')
  pair(person, side => {
    oval(side, crimson, [10, 4, 13], [18, 55, 9], [0.22, 0, 0.24])
  })
  oval(collar, crimson, [14, 12, 5], [0, 1, 2])
  oval(collar, gold, [10, 10, 4], [0, 2, 5])
  patch(collar, orange, [0, 2, 8], [-5, 3], [-2, 0], [0, 7], [5, 0], [3, -5], [-2, -5])
  return (t: number, lift: number) => {
    cloak.rotation.x = -0.06 - 0.055 * Math.sin(t * 3.3) - 0.23 * lift
    cloak.rotation.y = Math.sin(t * 2.9) * 0.045
  }
}

function comet(person: THREE.Group, back: THREE.Group) {
  const violet = paint('#633cd0'), sky = paint('#54e6ff', false), lilac = paint('#c7a9ff', false)
  const chest = harness(person, '#41228a', '#c7a9ff')
  oval(back, violet, [21, 17, 11], [0, 39, 0])
  const [right, left] = pair(back, wing => {
    // Swept leading edges and layered, broad tips. The strips are inlaid on
    // both faces, so the comet trails stay visible as the wearer turns.
    for (const [i, color] of [sky, lilac, sky].entries()) {
      const feather = group(wing, [7, 39 - 3 * i, i * 4 - 1])
      feather.rotation.z = 0.57 - i * 0.42
      const length = 83 - i * 9
      const shape = new THREE.Shape()
      shape.moveTo(0, -5)
      shape.bezierCurveTo(length * 0.58, -23, length * 0.85, -4, length, 15)
      shape.bezierCurveTo(length * 0.68, 9, length * 0.31, 20, 0, 5)
      shape.closePath()
      const trim = new THREE.Shape()
      trim.moveTo(5, -2)
      trim.quadraticCurveTo(length * 0.54, -12, length - 8, 10)
      trim.quadraticCurveTo(length * 0.68, 5, length * 0.53, 5)
      trim.quadraticCurveTo(length * 0.29, 6, 5, -2)
      const curve = (x: number) => x * x * 0.002
      part(feather, bend(relief(shape, 5, 1.5), curve), violet)
      part(feather, bend(relief(trim, 9, 0.6), curve), color, [0, 0, -2])
    }
  })
  const star = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * i / 5, r = i % 2 ? 6.6 : 14
    if (i) star.lineTo(Math.sin(a) * r, Math.cos(a) * r)
    else star.moveTo(0, r)
  }
  const glint = relief(star, 2, 1.2)
  for (const [mount, y, z, scale] of [[chest, 0, 2, 0.8], [back, 38, 10, 1.16]] as const) {
    const clasp = group(mount, [0, y, z])
    clasp.scale.setScalar(scale)
    oval(clasp, violet, [16, 16, 6], [0, 0, 0])
    part(clasp, glint, '#fff2bb', [0, 0, 5])
  }
  return (t: number, lift: number) => {
    const flex = 0.08 * Math.sin(t * 3.8) - 0.29 * lift
    right.rotation.y = flex
    left.rotation.y = -flex
  }
}

/** A six-sided prism, with a long beveled tip and differently lit faces.
 * The blue edges and slivers of white are part of the crystal itself. */
function icePrism() {
  const positions = [-0.21, 1, 0, 0, 0, 0], indices = [], colors = []
  const faces = ['#279fe2', '#1864c5', '#42b9fa', '#1a80df', '#257ccd', '#84e9ff']
  const tips = ['#a1f3ff', '#2586e7', '#e8ffff', '#59cdff', '#58caff', '#ffffff']
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI * i / 3, x = Math.sin(angle), z = Math.cos(angle)
    positions.push(x * 0.54, 0, z * 0.54, x, i % 2 ? 0.52 : 0.65, z)
    const a = 2 + 2 * i, b = 2 + 2 * ((i + 1) % 6)
    indices.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, 0, 1, b, a)
    for (const color of [faces[i], faces[i], tips[i], '#1d58b5']) {
      const rgb = new THREE.Color(color).toArray()
      colors.push(...rgb, ...rgb, ...rgb)
    }
  }
  // Share the normals for a continuous ink outline, then split for crisp colors.
  const mesh = new THREE.BufferGeometry()
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  mesh.setIndex(indices)
  mesh.computeVertexNormals()
  const crystal = mesh.toNonIndexed()
  crystal.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  return crystal
}

function frost(person: THREE.Group, back: THREE.Group) {
  const socket = paint('#144c9f'), prism = paint('#ffffff')
  prism.vertexColors = true
  const shard = icePrism()
  const chest = harness(person, '#1747a0', '#6ad8ff')
  oval(back, socket, [21, 16, 10], [0, 37, 0])
  pair(back, shoulder => {
    // Seat all three crystals inside the same socket. Splay the tall one
    // beyond the cheek, then bring each shorter point further down and back.
    oval(shoulder, socket, [21, 14, 12], [19, 38, -1], [0, 0, 0.5])
    part(shoulder, shard, prism, [19, 41, -4], [0.12, 0, -0.65]).scale.set(13, 67, 12)
    part(shoulder, shard, prism, [24, 38, -2], [0.28, 0, -1.1]).scale.set(13, 56, 13)
    part(shoulder, shard, prism, [19, 33, 5], [0.24, 0, -1.65]).scale.set(12, 49, 11)
  })
  // A miniature of the three-point ice crest on the reward badge.
  for (const [mount, y, z, scale] of [[chest, -1, 3, 0.66], [back, 37, 12, 1.12]] as const) {
    const crest = group(mount, [0, y, z])
    crest.scale.setScalar(scale)
    oval(crest, socket, [17, 16, 6], [0, 0, 0])
    pair(crest, side => part(side, shard, prism, [4, -10, 3], [0, 0, -0.6]).scale.set(8, 26, 7))
    part(crest, shard, prism, [0, -13, 6]).scale.set(10, 33, 8)
  }
}

function solar(person: THREE.Group, back: THREE.Group) {
  const orange = paint('#fb7121'), gold = paint('#ffd027', false)
  const glow = paint('#fff2bb', false), ruby = paint('#ed2d2d')
  const chest = harness(person, '#d34314', '#ffda4a')
  const sun = group(back, [0, 43, -3])
  // Sweep each ray into the next in a single piece, curled towards the rear.
  // Shorten the vertical rays to clear the hair and the heels.
  const burst = new THREE.Shape()
  for (let i = 0; i < 12; i++) {
    const t = i * Math.PI / 6
    const x = Math.cos(t), y = Math.sin(t)
    const reach = i % 2 ? 0.95 : 1
    const tipX = (y > 0.8 ? 112 : 74) * x * reach
    const tipY = i === 3 ? 20 : (y > 0 ? 49 : 36) * y * reach
    const baseX = Math.cos(t - Math.PI / 12) * 38, baseY = Math.sin(t - Math.PI / 12) * 23
    if (!i) burst.moveTo(baseX, baseY)
    burst.quadraticCurveTo((baseX + tipX) / 2 + y * 4, (baseY + tipY) / 2 - x * 4, tipX, tipY)
    burst.quadraticCurveTo(x * (y > 0.8 ? 58 : 44) + y * 2, y * 29 - x * 2, 38 * Math.cos(t + Math.PI / 12), 23 * Math.sin(t + Math.PI / 12))
  }
  const curve = (x: number, y: number) => x * x * 0.0016 + Math.max(0, y - 18) * 0.33
  part(sun, bend(relief(burst, 5, 1), curve), orange)
  part(sun, bend(relief(burst, 9, 0.75), curve), gold, [0, 0, -2]).scale.set(0.84, 0.85, 1)
  oval(sun, orange, [29, 27, 11], [0, 0, 7])
  oval(sun, gold, [25, 23, 8], [0, 0, 13])
  for (const [mount, y, z, scale] of [[chest, 0, 2, 0.73], [sun, 0, 17, 1]] as const) {
    const clasp = group(mount, [0, y, z])
    clasp.scale.setScalar(scale)
    oval(clasp, gold, [16, 17, 6], [0, 0, 0])
    part(clasp, new THREE.OctahedronGeometry(1), glow, [0, 0, 4]).scale.set(14, 17, 7)
    part(clasp, new THREE.OctahedronGeometry(1), ruby, [0, 0, 7]).scale.set(11, 14, 7)
    oval(clasp, glow, [1.8, 3.2, 1.5], [-3, 4, 10.5], [0, 0, -0.4])
  }
}

export function dressReward(person: THREE.Group, limbs: Limbs, reward: number) {
  const back = group(person, [0, 0, -24])
  back.rotation.y = Math.PI
  if (reward === 1) lightning(person, back, limbs)
  if (reward === 2) return rocket(person, back)
  if (reward === 3) return ember(person, back)
  if (reward === 4) return comet(person, back)
  if (reward === 5) frost(person, back)
  if (reward === 6) solar(person, back)
}

type ShopGeoms = {
  devilHorn: THREE.BufferGeometry
  helmDome: THREE.BufferGeometry
  helmRim: THREE.BufferGeometry
  helmNose: THREE.BufferGeometry
  vikingHorn: THREE.BufferGeometry
  hornSocket: THREE.BufferGeometry
  pauldronRim: THREE.BufferGeometry
  flameTongue: THREE.BufferGeometry
  boomBody: THREE.BufferGeometry
  boomBar: THREE.BufferGeometry
  boomPost: THREE.BufferGeometry
  boomDeck: THREE.BufferGeometry
  boomAccent: THREE.BufferGeometry
  crownBand: THREE.BufferGeometry
  crownPoint: THREE.BufferGeometry
  visorGlass: THREE.BufferGeometry
  visorFrame: THREE.BufferGeometry
  visorAntenna: THREE.BufferGeometry
  rocketTank: THREE.BufferGeometry
  rocketCone: THREE.BufferGeometry
  rocketNozzle: THREE.BufferGeometry
  rocketFlame: THREE.BufferGeometry
  rocketStrap: THREE.BufferGeometry
  demonWing: THREE.BufferGeometry
}

const shopGeoms: { full?: ShopGeoms; compact?: ShopGeoms } = {}

function shopGearGeometries(compact: boolean): ShopGeoms {
  const key = compact ? 'compact' : 'full'
  if (shopGeoms[key]) return shopGeoms[key]!
  const seg = compact ? 12 : 22
  return (shopGeoms[key] = {
    devilHorn: keepShared(sculpt([[0, 0, 0], [9, 3, 9], [7, 15, 7, 4], [4, 27, 4, 11], [0, 36, 0, 15]], 1, false, compact)),
    helmDome: keepShared(new THREE.SphereGeometry(1, seg, compact ? 6 : 11, 0, Math.PI * 2, 0, Math.PI / 2)),
    helmRim: keepShared(new THREE.TorusGeometry(46, 4.4, compact ? 5 : 7, seg)),
    helmNose: keepShared(new THREE.BoxGeometry(7, 15, 3.5)),
    vikingHorn: keepShared(sculpt([
      [0, 0, 0], [9.5, 3, 9.5], [8, 14, 8, -2], [6, 25, 6, -7], [4, 34, 4, -13], [2, 41, 2, -19], [0, 45, 0, -23],
    ], 1, false, compact)),
    hornSocket: keepShared(new THREE.CylinderGeometry(10.5, 11.5, 6, compact ? 8 : 14)),
    pauldronRim: keepShared(new THREE.TorusGeometry(12.6, 1.8, compact ? 5 : 6, compact ? 12 : 18)),
    flameTongue: keepShared(sculpt([[0, 0, 0], [6, 3, 5], [5, 10, 4.5, 1.5], [3, 17, 3, 3.5], [0, 23, 0, 5]], 1, false, compact)),
    boomBody: keepShared(new THREE.BoxGeometry(58, 30, 16)),
    boomBar: keepShared(new THREE.BoxGeometry(36, 4, 4)),
    boomPost: keepShared(new THREE.BoxGeometry(4, 9, 4)),
    boomDeck: keepShared(new THREE.BoxGeometry(14, 11, 3)),
    boomAccent: keepShared(new THREE.BoxGeometry(10, 3.5, 3)),
    crownBand: keepShared(new THREE.CylinderGeometry(35, 31, 16, compact ? 12 : 20)),
    crownPoint: keepShared(new THREE.ConeGeometry(8.5, 19, compact ? 5 : 8)),
    visorGlass: keepShared(new THREE.CylinderGeometry(46.2, 46.2, 18, compact ? 14 : 22, 1, true, -Math.PI * 0.41, Math.PI * 0.82)),
    visorFrame: keepShared(new THREE.TorusGeometry(46.3, 2.8, compact ? 6 : 8, compact ? 16 : 24, Math.PI * 0.84)),
    visorAntenna: keepShared(new THREE.CylinderGeometry(1.4, 2.2, 18, compact ? 6 : 10)),
    rocketTank: keepShared(new THREE.CylinderGeometry(11, 11, 44, compact ? 10 : 16)),
    rocketCone: keepShared(new THREE.ConeGeometry(11, 14, compact ? 10 : 16)),
    rocketNozzle: keepShared(new THREE.CylinderGeometry(7, 10, 9, compact ? 8 : 14)),
    rocketFlame: keepShared(new THREE.ConeGeometry(8.5, 22, compact ? 8 : 12)),
    rocketStrap: keepShared(new THREE.BoxGeometry(44, 10, 8)),
    demonWing: keepShared(relief(new THREE.Shape([
      new THREE.Vector2(0, 6),
      new THREE.Vector2(18, 28),
      new THREE.Vector2(54, 42),
      new THREE.Vector2(66, 20),
      new THREE.Vector2(50, 10),
      new THREE.Vector2(58, -8),
      new THREE.Vector2(38, -10),
      new THREE.Vector2(42, -26),
      new THREE.Vector2(18, -16),
      new THREE.Vector2(0, -14),
    ]), 4.5, 1.4, 0, compact)),
  })
}

/** 3D cosmetics purchased in Conrad's Legit Shop (1..5). */
export function dressShopGear(
  person: THREE.Group,
  head: THREE.Group,
  limbs: Limbs,
  shopGear: number,
  crownY: number,
  crownZ: number,
  compact = false,
) {
  const geoms = shopGearGeometries(compact)
  if (shopGear === 1) {
    // Devil horns: twin curved crimson horns on the forehead.
    const hornMat = paint('#dc241c')
    const baseMat = paint('#6d1313', false)
    const horns = group(head)
    for (const side of [-1, 1]) {
      const mount = group(horns, [side * 24, Math.max(34, crownY - 12), Math.max(8, crownZ + 12)])
      mount.rotation.set(0.18, 0, -side * 0.36)
      if (side < 0) mount.scale.x = -1
      part(mount, geoms.devilHorn, hornMat)
      oval(mount, baseMat, [9.5, 4, 9.5], [0, 1, 0], undefined, compact)
      batchStatic(mount)
    }
    return
  }
  if (shopGear === 2) {
    // Boxing gloves: glossy red mitts + crisp white wrist wraps on both fists.
    const leather = paint('#e4271e')
    const shine = paint('#ff9e8a', false)
    const tape = paint('#fff9eb')
    for (const { arm, side } of limbs) {
      const mitt = group(arm, [0, -27, 5])
      oval(mitt, leather, [13.5, 14.5, 14], [0, -2, 2], undefined, compact)
      oval(mitt, leather, [6.5, 7, 7], [-side * 9, -1, 8], [0, 0, side * 0.4], compact)
      oval(mitt, shine, [4, 5.5, 2], [side * 4, 2, 14], [-0.2, side * 0.3, 0], compact)
      oval(mitt, tape, [10, 5.5, 10], [0, 10, 0], undefined, compact)
      batchStatic(mitt)
    }
    return
  }
  if (shopGear === 3) {
    // Viking helm: replaces the hat. A riveted steel half-dome with gold bands,
    // a short nose guard, and ivory horns that sweep out and curl upward.
    const steel = paint('#97a2b2')
    const shine = paint('#d8e0ea', false)
    const gold = paint('#ffc531')
    const ivory = paint('#fff3d6')
    const tip = paint('#d9c49c', false)
    const helm = group(head, [0, 20, -2])
    const dome = part(helm, geoms.helmDome, steel)
    dome.scale.set(46, 35, 45)
    oval(helm, shine, [11, 6, 3], [-18, 24, 32], [-0.6, -0.45, 0.2], compact)
    part(helm, geoms.helmRim, gold, [0, 0, 0], [Math.PI / 2, 0, 0])
    const front: [number, number, number][] = []
    const across: [number, number, number][] = []
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI
      front.push([0, 35.6 * Math.sin(a), 45.6 * Math.cos(a)])
      across.push([46.6 * Math.cos(a), 35.6 * Math.sin(a), 0])
    }
    stroke(helm, gold, 3.2, ...front)
    stroke(helm, gold, 2.6, ...across)
    for (let i = 0; i < (compact ? 6 : 10); i++) {
      const n = compact ? 6 : 10
      const a = (i / n) * Math.PI * 2 + Math.PI / n
      oval(helm, shine, [2.4, 2.4, 2.4], [Math.sin(a) * 47, 2, Math.cos(a) * 46], undefined, compact)
    }
    part(helm, geoms.helmNose, steel, [0, -6, 45])
    oval(helm, gold, [4.6, 3, 2.6], [0, -13, 46], undefined, compact)
    oval(helm, gold, [6.5, 6, 6.5], [0, 36, 0], undefined, compact)
    for (const side of [-1, 1]) {
      const mount = group(helm, [side * 41, 14, 0])
      mount.rotation.set(0.12, 0, -side * 0.95)
      if (side < 0) mount.scale.x = -1
      part(mount, geoms.vikingHorn, ivory)
      oval(mount, tip, [2.4, 4, 2.4], [-22, 43, 0], [0, 0, 0.5], compact)
      part(mount, geoms.hornSocket, gold, [0, 1, 0])
      batchStatic(mount)
    }
    batchStatic(helm)
    return
  }
  if (shopGear === 4) {
    // Flame shoulders: dark iron pauldrons on the outside of each arm, gold
    // trim, and a fan of flame tongues licking outward and up.
    const iron = paint('#3a2f3c')
    const plate = paint('#54465a')
    const gold = paint('#ffc531')
    const red = paint('#f0401e')
    const orange = paint('#ff9022')
    const yellow = paint('#ffd93b')
    for (const { arm, side } of limbs) {
      const pad = group(arm, [side * 7, 1, 0])
      if (side < 0) pad.scale.x = -1
      oval(pad, iron, [13, 7.5, 13.5], [0, 0, 0], [0, 0, -0.32], compact)
      oval(pad, plate, [11, 5.5, 11.5], [2.5, 4, 0], [0, 0, -0.42], compact)
      part(pad, geoms.pauldronRim, gold, [-0.5, -2.5, 0], [Math.PI / 2, 0.32, 0])
      oval(pad, gold, [2.6, 2.6, 2.6], [3, 8, 6], undefined, compact)
      const flames: [THREE.MeshLambertMaterial, number, number, number][] = [
        [red, -0.25, -5, 1.05],
        [red, -0.85, 1, 1],
        [orange, -0.5, 5, 0.85],
        [yellow, -0.6, 3, 0.55],
      ]
      for (const [mat, tilt, z, size] of flames) {
        const f = part(pad, geoms.flameTongue, mat, [6, 6, z], [0, 0, tilt])
        f.scale.setScalar(size)
      }
      batchStatic(pad)
    }
    return
  }
  if (shopGear === 5) {
    // Gold boombox strapped across the back.
    const gold = paint('#ffca2d')
    const dark = paint('#2a232b')
    const cone = paint('#4c4352', false)
    const accent = paint('#e8321c', false)
    const box = group(person, [0, 44, -27])
    part(box, geoms.boomBody, gold)
    part(box, geoms.boomBar, dark, [0, 20, 0])
    for (const side of [-1, 1]) {
      part(box, geoms.boomPost, dark, [side * 16, 16, 0])
      oval(box, dark, [10.5, 10.5, 3], [side * 16, -1, -7.5], undefined, compact)
      oval(box, cone, [6.5, 6.5, 3], [side * 16, -1, -8.5], undefined, compact)
      oval(box, gold, [2.6, 2.6, 3], [side * 16, -1, -9.5], undefined, compact)
    }
    part(box, geoms.boomDeck, dark, [0, 2, -7.5])
    part(box, geoms.boomAccent, accent, [0, -9, -7.5])
    batchStatic(box)
    return
  }
  if (shopGear === 6) {
    // Royal crown: sits snugly on the head (replacing hats) with beveled gold circlet,
    // crimson velvet dome, 5 pearl-tipped royal spires, and glossy front jewels.
    const gold = paint('#ffd034')
    const rim = paint('#eb9b16')
    const velvet = paint('#b5172c')
    const ruby = paint('#ff2a4b', false)
    const sapphire = paint('#36a8ff', false)
    const crown = group(head, [0, Math.max(28, crownY - 12), -3])
    crown.rotation.set(-0.08, 0, -0.05)
    part(crown, geoms.crownBand, gold, [0, 8, 0])
    oval(crown, velvet, [30, 15, 30], [0, 16, 0], undefined, compact)
    oval(crown, rim, [33, 4.8, 33], [0, 0.5, 0], undefined, compact)
    const spikes = 5
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * Math.PI * 2
      const sx = Math.sin(a) * 32
      const sz = Math.cos(a) * 32
      const spire = part(crown, geoms.crownPoint, gold, [sx, 22, sz])
      spire.rotation.set(Math.cos(a) * 0.14, 0, -Math.sin(a) * 0.14)
      oval(crown, gold, [4.6, 4.6, 4.6], [Math.sin(a) * 33.4, 31.5, Math.cos(a) * 33.4], undefined, compact)
      oval(crown, i % 2 === 0 ? ruby : sapphire, [4.8, 4.8, 3.2], [Math.sin(a) * 34.5, 8.5, Math.cos(a) * 34.5], undefined, compact)
    }
    oval(crown, gold, [6.2, 6.2, 6.2], [0, 31, 0], undefined, compact)
    batchStatic(crown)
    return
  }
  if (shopGear === 7) {
    // Cyber visor: sits directly over the eyes (clear of hats/caps) with sculpted titanium
    // rails, glowing cyan wraparound lens, white gloss highlights, and swept temple antennae.
    const glass = new THREE.MeshBasicMaterial({ color: '#3bf2ff', side: THREE.DoubleSide })
    const sheen = new THREE.MeshBasicMaterial({ color: '#ffffff' })
    const frame = paint('#272b38')
    const glow = new THREE.MeshBasicMaterial({ color: '#ff3b7f' })
    const visor = group(head, [0, 4.5, 0])
    part(visor, geoms.visorGlass, glass, [0, 0, 0])
    // Subtle diagonal glass highlight streaks on the cyan lens.
    oval(visor, sheen, [6, 1.6, 1], [-15, 3, 46.8], [0, -0.32, 0.42], compact)
    oval(visor, sheen, [3.5, 1.3, 1], [-8, -1.5, 47.4], [0, -0.18, 0.42], compact)
    for (const dy of [-9.2, 9.2]) {
      part(visor, geoms.visorFrame, frame, [0, dy, 0], [Math.PI / 2, 0, -Math.PI * 0.92])
    }
    for (const side of [-1, 1]) {
      oval(visor, frame, [6.5, 8.5, 8.5], [side * 44, 0, 8], undefined, compact)
      part(visor, geoms.visorAntenna, frame, [side * 46.5, 10, 2], [-0.28, 0, -side * 0.28])
      oval(visor, glow, [4, 4, 4], [side * 49, 19, -1], undefined, compact)
    }
    batchStatic(visor)
    return
  }
  if (shopGear === 8) {
    // Rocket pack: twin glossy crimson jetpack cylinders with chrome cones and glowing orange thrusters.
    const red = paint('#df2920')
    const chrome = paint('#d5dce6')
    const dark = paint('#2e262e')
    const flameOuter = new THREE.MeshBasicMaterial({ color: '#ff6d1c' })
    const flameCore = new THREE.MeshBasicMaterial({ color: '#ffea63' })
    const pack = group(person, [0, 44, -27])
    part(pack, geoms.rocketStrap, dark, [0, 4, 4])
    part(pack, geoms.rocketStrap, chrome, [0, -10, 4])
    for (const side of [-1, 1]) {
      const tx = side * 15
      part(pack, geoms.rocketTank, red, [tx, 2, -2])
      part(pack, geoms.rocketCone, chrome, [tx, 31, -2])
      part(pack, geoms.rocketNozzle, dark, [tx, -24, -2])
      part(pack, geoms.rocketFlame, flameOuter, [tx, -38, -2], [Math.PI, 0, 0])
      const core = part(pack, geoms.rocketFlame, flameCore, [tx, -34, -2], [Math.PI, 0, 0])
      core.scale.set(0.58, 0.72, 0.58)
    }
    batchStatic(pack)
    return
  }
  if (shopGear === 9) {
    // Demon wings: dramatic sweeping obsidian and crimson bat wings on the player's back.
    const obsidian = paint('#2a1526')
    const crimson = paint('#c91e2a')
    const claws = paint('#ffbf34')
    const wings = group(person, [0, 50, -24])
    for (const side of [-1, 1]) {
      const wing = group(wings, [side * 8, 0, 0])
      wing.rotation.set(0.08, -side * 0.42, side * 0.08)
      if (side < 0) wing.scale.x = -1
      part(wing, geoms.demonWing, obsidian, [0, 0, 0])
      const inner = part(wing, geoms.demonWing, crimson, [4, -3, 2.2])
      inner.scale.set(0.76, 0.72, 0.7)
      oval(wing, claws, [5, 5, 5], [53, 41, 2], undefined, compact)
      batchStatic(wing)
    }
  }
}
