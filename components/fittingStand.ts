import * as THREE from 'three'
import { paint, part, shadow } from './sculpt'

/** Both fitting rooms have the same brass trim. Inking the flat caps with
 * expanded normals paints a black wedge over the top at grazing angles. */
export function fittingStand(
  podium: THREE.Group, radius: number, height: number,
  palette: { base: string; velvet: string }, compact: boolean,
) {
  const segments = compact ? 32 : 64
  const trim = paint('#ffc441', false)
  const base = paint(palette.base, false)
  const top = paint(palette.velvet, false)
  const lip = height * 0.54
  const glow = shadow(podium, radius * 1.82, radius * 1.58)
  if (glow.material instanceof THREE.MeshBasicMaterial) glow.material.color.set('#ffd76b')
  glow.material.opacity = 0.35
  const contact = shadow(podium, radius * 1.37, radius * 1.31)
  contact.position.y = 1
  contact.material.opacity = 0.65

  part(podium, new THREE.CylinderGeometry(radius + 8, radius + 13, lip, segments), base, [0, lip / 2, 0])
  part(podium, new THREE.CylinderGeometry(radius, radius + 2, height - lip, segments), top, [0, (height + lip) / 2, 0])
  for (const [r, y] of [[radius + 9, lip - 1], [radius, height - 2], [radius - 8, height]]) {
    part(podium, new THREE.TorusGeometry(r, r < radius ? 0.85 : 2.6, 8, segments), trim, [0, y, 0], [Math.PI / 2, 0, 0])
  }
  const feet = shadow(podium, radius * 0.84, radius * 0.42)
  feet.position.y = height + 0.5
  feet.material.opacity = 0.58
}
