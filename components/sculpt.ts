import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { INK } from './normArt'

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

const sphere = new THREE.SphereGeometry(1, 24, 16)
export function oval(parent: THREE.Object3D, finish: Finish, size: XYZ, at: XYZ, turn?: XYZ) {
  const mesh = part(parent, sphere, finish, at, turn)
  mesh.scale.set(...size)
  return mesh
}

export function stroke(parent: THREE.Object3D, finish: Finish, radius: number, ...points: XYZ[]) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
  return part(parent, new THREE.TubeGeometry(curve, points.length * 4, radius, 8, false), finish)
}

/** Horizontal cross sections, bottom to top. A fourth value bends the spine sideways.
 * An exponent below 1 flattens the front, giving painted features room on the cheeks. */
type Section = [width: number, height: number, depth: number, offset?: number]
export function sculpt(sections: Section[], exponent = 1, face = false) {
  const sides = face ? 64 : 28
  // The two halves of the face texture must meet at the back without
  // interpolating across the eyes or mouth. Give each half its own UV there.
  const columns = face ? sides + 1 : sides
  const rows = sections.length * 3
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
export function relief(shape: THREE.Shape, depth: number, bevel: number, curve = 0) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 8 })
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
  return part(parent, relief(shape, 2, 1), finish, at)
}

export function shadow(parent: THREE.Object3D, radius: number, depth: number) {
  // Vertex alpha gives the contact shadow a dense center and a soft outer edge.
  const disk = new THREE.RingGeometry(0, 1, 40, 8)
  const points = disk.attributes.position
  const colors = []
  for (let i = 0; i < points.count; i++) {
    const r = Math.hypot(points.getX(i), points.getY(i))
    colors.push(1, 1, 1, 1 - THREE.MathUtils.smoothstep(r, 0.28, 1))
  }
  disk.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  const shade = new THREE.MeshBasicMaterial({ color: INK, vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false })
  const mesh = part(parent, disk, shade, [0, 0.6, 0], [-Math.PI / 2, 0, 0])
  mesh.scale.set(radius, depth, 1)
  return mesh
}

export function disposeModel(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return
    if (object.geometry !== sphere) geometries.add(object.geometry)
    materials.add(object.material)
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) {
    if (material instanceof THREE.MeshLambertMaterial || material instanceof THREE.MeshBasicMaterial) material.map?.dispose()
    material.dispose()
  }
}
