import * as THREE from 'three'
import { arenaIntensity, isShowdown } from '@/lib/pressure'
import type { Arena } from '@/lib/roomSettings'
import type { PartyView } from '@/lib/types'
import { batchStatic, disposeModel, group, part, type XYZ } from './sculpt'
import { rooftop, texture } from './rooftop'
import { buildOffice, drawOfficeFloor, drawOfficeSky } from './boardroom'
import { buildVolcano, drawLavaFloor, drawLavaSky } from './volcano'

export type ArenaKit = {
  root: THREE.Group
  compact: boolean
  box: (size: XYZ, color: string, pos: XYZ, turn?: XYZ) => THREE.Mesh
  basic: (color: string) => THREE.MeshBasicMaterial
}

function venue(parent: THREE.Group, compact: boolean, office: boolean) {
  const scale = compact ? 0.5 : 1
  const sky = texture(1440, 960, scale, office ? drawOfficeSky : drawLavaSky)
  const deck = new THREE.MeshBasicMaterial({ map: texture(1200, 1440, scale, office ? drawOfficeFloor : drawLavaFloor) })
  const root = group(parent, [0, 0, -16])
  const floor = part(root, new THREE.PlaneGeometry(880, 1056), deck, [0, 0, 0], [-Math.PI / 2, 0, 0])
  floor.userData.staticTint = true
  const colors = new Map<string, THREE.MeshBasicMaterial>()
  const cube = new THREE.BoxGeometry()
  function basic(color: string) {
    let mat = colors.get(color)
    if (!mat) colors.set(color, mat = new THREE.MeshBasicMaterial({ color }))
    return mat
  }
  function box(size: XYZ, color: string, at: XYZ, turn?: XYZ) {
    const mesh = part(root, cube, basic(color), at, turn)
    mesh.scale.set(...size)
    return mesh
  }
  box([906, 50, 1082], office ? '#452728' : '#342338', [0, -28, 0])
  const kit = { root, compact, box, basic }
  const motion = office ? buildOffice(kit) : buildVolcano(kit)
  const moving = new Set(root.children.filter(object => object.userData.moving))
  for (const child of root.children) {
    if (!moving.has(child)) child.traverse(object => { object.userData.staticBackdrop = true })
  }
  batchStatic(root, moving)
  function animate(time: number, heat: number, surge: number) {
    deck.color.setRGB(1, 1 - heat * 0.029, 1 - heat * 0.045)
    motion(time, heat, surge)
  }
  return { sky, animate }
}

/** Two cut-paper sunbursts under the finalists, with room for their shadows. */
function spotlights(root: THREE.Group) {
  const rim = new THREE.RingGeometry(0.48, 1, 32, 2)
  const points = rim.attributes.position
  const colors = []
  const center = new THREE.Color('#fff4a7'), edge = new THREE.Color('#ffab19')
  for (let i = 0; i < points.count; i++) {
    const outer = Math.hypot(points.getX(i), points.getY(i)) > 0.99
    if (outer && i % 2 === 1) points.setXY(i, points.getX(i) * 0.76, points.getY(i) * 0.76)
    const color = outer ? edge : center
    colors.push(color.r, color.g, color.b)
  }
  rim.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true })
  return [0, 1].map(() => part(root, rim, glow, [0, 0.35, 0], [-Math.PI / 2, 0, 0]))
}

/** Only rebuild scenery between maps. The camera, avatars and renderer stay alive. */
export function createArena(scene: THREE.Scene, compact: boolean, name: Arena) {
  const root = group(scene)
  const { sky, animate } = name === 'rooftop' ? rooftop(root, compact) : venue(root, compact, name === 'boardroom')
  const lights = spotlights(root)
  let pressure = 0, duel = false, duelAt = 0, surgeAt = 0, trigger = ''
  scene.background = sky
  return {
    name,
    update(view: PartyView, seats: ReadonlyMap<string, { home: THREE.Vector3 }>, time: number) {
      pressure = arenaIntensity(view)
      const finals = isShowdown(view)
      if (finals && !duel) duelAt = time
      duel = finals
      let index = 0
      for (const light of lights) light.visible = false
      if (duel) for (const player of view.players) {
        if (player.out || player.left) continue
        const seat = seats.get(player.id)
        if (!seat) continue
        const light = lights[index++]
        light.position.set(seat.home.x, 0.35, seat.home.z)
        light.visible = true
      }
      const action = view.mapAction
      const next = action ? `${view.round}:${view.rows.length}:${action.from}` : ''
      if (next !== trigger) surgeAt = time
      trigger = next
    },
    animate(time: number, rage: number) {
      // Time is held at zero for reduced motion. Keep both gameplay cues
      // legible there, without replaying their entrance on every view update.
      const opening = time && duel ? Math.max(0, 1 - (time - duelAt) / 1.5) : 0
      if (duel) {
        const size = 89 + opening * 9 + Math.sin(time * 4) * 4
        for (const light of lights) light.scale.setScalar(size)
      }
      const boost = !trigger ? 0 : time ? Math.max(0.5, 1 - (time - surgeAt) / 4) : 0.8
      // Keep the floor tint constant between updates for the software renderer.
      animate(time, rage + (6 - rage) * pressure, Math.max(opening, boost))
    },
    frame(aspect: number) {
      // Preserve the proportions of the sun and skyline at any phone aspect ratio.
      sky.repeat.set(Math.min(1, aspect / 1.5), Math.min(1, 1.5 / aspect))
      sky.offset.set((1 - sky.repeat.x) / 2, (1 - sky.repeat.y) * 0.75)
    },
    dispose() {
      scene.remove(root)
      scene.background = null
      sky.dispose()
      disposeModel(root)
    },
  }
}
