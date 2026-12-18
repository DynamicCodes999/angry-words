import * as THREE from 'three'
import type { Arena } from '@/lib/roomSettings'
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
  if (office) buildOffice(kit)
  const motion = office ? undefined : buildVolcano(kit)
  const moving = new Set(root.children.filter(object => object.userData.moving))
  for (const child of root.children) {
    if (!moving.has(child)) child.traverse(object => { object.userData.staticBackdrop = true })
  }
  batchStatic(root, moving)
  function animate(time: number, heat: number) {
    deck.color.setRGB(1, 1 - heat * 0.029, 1 - heat * 0.045)
    motion?.(time, heat)
  }
  return { sky, animate }
}

/** Only rebuild scenery between maps. The camera, avatars and renderer stay alive. */
export function createArena(scene: THREE.Scene, compact: boolean, name: Arena) {
  const root = group(scene)
  const { sky, animate } = name === 'rooftop' ? rooftop(root, compact) : venue(root, compact, name === 'boardroom')
  scene.background = sky
  return {
    name, animate,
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
