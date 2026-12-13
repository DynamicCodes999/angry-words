import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { INK } from './normArt.ts'

export type XYZ = [number, number, number]
type Finish = THREE.Material | THREE.ColorRepresentation
const origin: XYZ = [0, 0, 0]

export function group(parent: THREE.Object3D, at: XYZ = origin) {
  const joint = new THREE.Group()
  joint.position.set(...at)
  parent.add(joint)
  return joint
}

export function paint(color: THREE.ColorRepresentation, outline = true) {
  const material = new THREE.MeshLambertMaterial({ color })
  material.userData.outline = outline
  return material
}

export function part(parent: THREE.Object3D, geometry: THREE.BufferGeometry, finish: Finish, at: XYZ = origin, turn: XYZ = origin) {
  const mesh = new THREE.Mesh(geometry, finish instanceof THREE.Material ? finish : paint(finish))
  if (mesh.material.userData.outline) mesh.layers.enable(1)
  mesh.position.set(...at)
  mesh.rotation.set(...turn)
  parent.add(mesh)
  return mesh
}

const sharedGeometries = new Set<THREE.BufferGeometry>()
export function keepShared<T extends THREE.BufferGeometry>(geometry: T): T {
  sharedGeometries.add(geometry)
  return geometry
}

let sphereFull: THREE.SphereGeometry | undefined
let sphereCompact: THREE.SphereGeometry | undefined
function sphereGeometry(compact: boolean) {
  if (compact) return (sphereCompact ??= keepShared(new THREE.SphereGeometry(1, 10, 7)))
  return (sphereFull ??= keepShared(new THREE.SphereGeometry(1, 24, 16)))
}

export function oval(parent: THREE.Object3D, finish: Finish, size: XYZ, at: XYZ, turn?: XYZ, compact = false) {
  const mesh = part(parent, sphereGeometry(compact), finish, at, turn)
  mesh.scale.set(...size)
  return mesh
}

/** Shape the fingers and folded thumb out of the same surface. The ink pass
 * then traces the whole fist once, even when seen from the wrist. */
function fistGeometry(compact: boolean) {
  const box = compact ? new THREE.BoxGeometry(2, 2, 2, 7, 6, 3) : new THREE.BoxGeometry(2, 2, 2, 20, 16, 6)
  box.deleteAttribute('normal')
  box.deleteAttribute('uv')
  const hand = mergeVertices(box)
  const pos = hand.attributes.position
  const colors = []
  const { smoothstep } = THREE.MathUtils
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = pos.getY(i), w = pos.getZ(i)
    // Narrow the heel of the palm. The middle knuckle is highest and the
    // outermost knuckle drops away toward the little finger.
    const r = Math.cbrt(Math.abs(u ** 3) + Math.abs(v ** 3) + Math.abs(w ** 3))
    const x = 17 * u / r * (0.76 + 0.24 * smoothstep(v, -1, 0.3))
    const y = 15.2 * v / r, z = 13 * w / r
    const fingers = smoothstep(y, -3, 7) * smoothstep(z, -10, 3)
    const divide = Math.abs(x + 0.09 * y - 1.3) - 5.6
    const seam = Math.exp(-((divide / 1.35) ** 2)) * fingers
    const ridge = (0.9 + Math.sin(divide * Math.PI / 11.2) ** 2) * fingers
    const drop = (0.9 * smoothstep(-x, 2, 15) + 2.3 * smoothstep(x, 2, 15)) * fingers

    // A raised pad wraps from the inner edge across the curled fingers.
    // Concentrate the dark crease at its tip and underside.
    const front = smoothstep(z, 0, 10)
    const across = (x + 8) / 11.8
    const along = (y + 3.3 - x * 0.29) / 6.4
    const arc = Math.hypot(across, along)
    const thumb = (1 - smoothstep(arc, 0.22, 1.1)) * front
    const fold = Math.exp(-(((arc - 1) / 0.16) ** 2)) * front * smoothstep(x, -15, -9)
    const bump = ridge - 2.6 * seam
    pos.setXYZ(i, x - 3.1 * thumb, y + bump * smoothstep(y, 6, 15) - drop,
      z + bump * front + 6.9 * thumb - 1.1 * fold)
    const crease = Math.min(0.88, 0.79 * seam + 0.83 * fold)
    colors.push(1 - crease * 0.87, 1 - crease, 1 - crease)
  }
  hand.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  hand.computeVertexNormals()
  return keepShared(hand)
}

let fistFull: THREE.BufferGeometry | undefined
let fistCompact: THREE.BufferGeometry | undefined
export function clenchedHand(parent: THREE.Group, skin: THREE.MeshLambertMaterial, compact = false) {
  const finish = skin.clone()
  finish.color = skin.color // Follow skin changes when a player is knocked out.
  finish.vertexColors = true
  const geometry = compact ? (fistCompact ??= fistGeometry(true)) : (fistFull ??= fistGeometry(false))
  return part(parent, geometry, finish)
}

export function stroke(parent: THREE.Object3D, finish: Finish, radius: number, ...points: XYZ[]) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  return part(parent, new THREE.TubeGeometry(curve, Math.max(4, points.length * 2), radius, 5, false), finish)
}

/** Horizontal cross sections, bottom to top. A fourth value bends the spine sideways.
 * An exponent below 1 flattens the front, giving painted features room on the cheeks. */
type Section = [width: number, height: number, depth: number, offset?: number]
export function sculpt(sections: Section[], exponent = 1, face = false, compact = false) {
  const sides = compact ? (face ? 24 : 12) : (face ? 64 : 28)
  // The two halves of the face texture must meet at the back without
  // interpolating across the eyes or mouth. Give each half its own UV there.
  const columns = face ? sides + 1 : sides
  const rows = sections.length * (compact ? 2 : 3)
  const profile = new THREE.CatmullRomCurve3(sections.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  const position = [], uv = [], indices = []
  const round = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), exponent)
  for (let row = 0; row <= rows; row++) {
    const { x: width, y, z: depth } = profile.getPoint(row / rows)
    const i = Math.min(sections.length - 2, Math.floor(row * (sections.length - 1) / rows))
    const bend = THREE.MathUtils.lerp(sections[i][3] ?? 0, sections[i + 1][3] ?? 0, row * (sections.length - 1) / rows - i)
    for (let side = 0; side < columns; side++) {
      const theta = side * Math.PI * 2 / sides - (face ? Math.PI : 0)
      const x = width * round(Math.sin(theta)) + bend
      const z = depth * round(Math.cos(theta))
      position.push(x, y, z)
      // The back samples a strip of plain skin. Keep the same y so his flush wraps all the way around.
      uv.push((100 + (z >= 0 ? x : Math.sign(x) * 63)) / 400, (100 + y) / 200)
      if (row === rows || side === sides) continue
      const a = row * columns + side
      const b = row * columns + (side + 1) % columns
      indices.push(a, b, a + columns, a + columns, b, b + columns)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  if (face) {
    const normals = geometry.attributes.normal
    const blended = new THREE.Vector3()
    for (let i = 0; i < normals.count; i += columns) {
      blended.fromBufferAttribute(normals, i).add(new THREE.Vector3().fromBufferAttribute(normals, i + sides)).normalize()
      normals.setXYZ(i, blended.x, blended.y, blended.z)
      normals.setXYZ(i + sides, blended.x, blended.y, blended.z)
    }
  }
  return geometry
}

/** A die-cut shape with a rounded edge, optionally curved around the front of the head. */
export function relief(shape: THREE.Shape, depth: number, bevel: number, curve = 0, compact = false) {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: compact ? 1 : 3, curveSegments: compact ? 5 : 8,
  })
  if (curve) {
    const pos = geometry.attributes.position
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) - curve * pos.getX(i) ** 2)
  }
  // Extrusion duplicates vertices at every bevel. Weld them so their ink
  // contour remains continuous as the model turns.
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  const smooth = mergeVertices(geometry)
  smooth.computeVertexNormals()
  return smooth
}

export function patch(parent: THREE.Object3D, finish: Finish, at: XYZ, ...points: [number, number][]) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))
  return part(parent, relief(shape, 2, 1, 0, true), finish, at)
}

/** Merge static sibling meshes sharing the same material and layers into one draw call. */
export function batchStatic(parent: THREE.Object3D, exclude?: ReadonlySet<THREE.Object3D>) {
  const buckets = new Map<string, THREE.Mesh[]>()
  for (const child of parent.children) {
    if (!(child instanceof THREE.Mesh) || child.children.length > 0 || !child.visible || exclude?.has(child)) continue
    if (Array.isArray(child.material) || child.material.transparent) continue
    child.updateMatrix()
    if (child.matrix.determinant() <= 0) continue
    const mat = child.material as THREE.MeshLambertMaterial | THREE.MeshBasicMaterial
    const hasUv = !!(mat.map && child.geometry.attributes.uv)
    const hasColor = !!child.geometry.attributes.color
    const key = `${mat.id}:${child.layers.mask}:${hasUv ? 1 : 0}:${hasColor ? 1 : 0}:${child.userData.staticBackdrop ? 1 : 0}`
    let list = buckets.get(key)
    if (!list) buckets.set(key, (list = []))
    list.push(child)
  }
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue
    const mat = meshes[0].material as THREE.MeshLambertMaterial | THREE.MeshBasicMaterial
    const keepUv = !!(mat.map && meshes[0].geometry.attributes.uv)
    const anyIndexed = meshes.some(m => !!m.geometry.index)
    const allIndexed = meshes.every(m => !!m.geometry.index)
    const prepared: THREE.BufferGeometry[] = []
    for (const m of meshes) {
      let g = m.geometry.clone()
      if (anyIndexed && !allIndexed && g.index) {
        const nonIndexed = g.toNonIndexed()
        g.dispose()
        g = nonIndexed
      }
      if (!keepUv && g.attributes.uv) g.deleteAttribute('uv')
      g.applyMatrix4(m.matrix)
      prepared.push(g)
    }
    const merged = mergeGeometries(prepared, false)
    for (const g of prepared) g.dispose()
    if (!merged) continue
    const combined = new THREE.Mesh(merged, mat)
    combined.layers.mask = meshes[0].layers.mask
    if (meshes[0].userData.staticBackdrop) combined.userData.staticBackdrop = true
    if (meshes[0].userData.staticTint) combined.userData.staticTint = true
    for (const m of meshes) {
      parent.remove(m)
      if (!sharedGeometries.has(m.geometry)) m.geometry.dispose()
    }
    parent.add(combined)
  }
}

let shadowDisk: THREE.RingGeometry | undefined
function shadowGeometry() {
  if (shadowDisk) return shadowDisk
  // Vertex alpha gives the contact shadow a dense center and a soft outer edge.
  const disk = new THREE.RingGeometry(0, 1, 24, 4)
  const points = disk.attributes.position
  const colors = []
  for (let i = 0; i < points.count; i++) {
    const r = Math.hypot(points.getX(i), points.getY(i))
    colors.push(1, 1, 1, 1 - THREE.MathUtils.smoothstep(r, 0.28, 1))
  }
  disk.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  return (shadowDisk = keepShared(disk))
}

export function shadow(parent: THREE.Object3D, radius: number, depth: number) {
  const shade = new THREE.MeshBasicMaterial({ color: INK, vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false })
  const mesh = part(parent, shadowGeometry(), shade, [0, 0.6, 0], [-Math.PI / 2, 0, 0])
  mesh.scale.set(radius, depth, 1)
  return mesh
}

export function disposeModel(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return
    if (!sharedGeometries.has(object.geometry)) geometries.add(object.geometry)
    materials.add(object.material)
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) {
    if (material instanceof THREE.MeshLambertMaterial || material instanceof THREE.MeshBasicMaterial) material.map?.dispose()
    material.dispose()
  }
}
