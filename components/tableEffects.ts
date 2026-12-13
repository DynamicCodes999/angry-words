import * as THREE from 'three'
import { group, oval, paint, part } from './sculpt'
import { INK } from './normArt'

function tomato(parent: THREE.Group, compact: boolean) {
  const fruit = group(parent)
  oval(fruit, '#ec321c', [26, 23, 24], [0, 0, 0], undefined, compact)
  const green = paint('#53a33c', false)
  for (let i = 0; i < 5; i++) {
    const leaf = group(fruit, [0, 22, 0])
    leaf.rotation.y = i * Math.PI * 0.4
    oval(leaf, green, [6, 2.8, 12], [0, 0, 9], [0.2, 0, 0], compact)
  }
  oval(fruit, green, [3, 8, 3], [1, 27, 0], undefined, compact)
  oval(fruit, paint('#ffbbaa', false), [4, 6, 2], [-11, 9, 19], undefined, compact)
  return fruit
}

function pie(parent: THREE.Group, compact: boolean) {
  const dessert = group(parent)
  const crust = paint('#dc8135')
  const cream = paint('#fff7df')
  part(dessert, new THREE.CylinderGeometry(32, 23, 13, compact ? 14 : 20), crust)
  oval(dessert, cream, [30, 12, 30], [0, 10, 0], undefined, compact)
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4
    oval(dessert, cream, [10, 9, 10], [Math.sin(a) * 22, 11, Math.cos(a) * 22], undefined, compact)
  }
  oval(dessert, cream, [15, 13, 15], [0, 18, 0], undefined, compact)
  oval(dessert, '#d32218', [7, 7, 7], [0, 30, 0], undefined, compact)
  return dessert
}

function duck(parent: THREE.Group, compact: boolean) {
  const bird = group(parent)
  const yellow = paint('#ffd032')
  oval(bird, yellow, [29, 18, 20], [0, 0, 0], undefined, compact)
  oval(bird, yellow, [18, 18, 18], [12, 21, 0], undefined, compact)
  oval(bird, '#ff851d', [13, 5, 12], [28, 16, 0], undefined, compact)
  oval(bird, yellow, [8, 14, 9], [-22, 9, 0], [0, 0, 0.64], compact)
  for (const s of [-1, 1]) {
    oval(bird, INK, [3, 3.5, 3], [18, 24, s * 16], undefined, compact)
    oval(bird, '#ffb72c', [13, 9, 5], [-4, 0, s * 16], [0, 0, -0.2], compact)
  }
  return bird
}

/** A spectator winds up, the prop follows an arc, then the impact throws
 * debris out from Norm's actual position, even if he's already mid-pass. */
export function tableEffects(scene: THREE.Scene, compact = false) {
  const props = group(scene)
  const items = [tomato(props, compact), pie(props, compact), duck(props, compact)]
  const colors = ['#f14423', '#fff6d9', '#ffcf21']
  const chipGeom = new THREE.IcosahedronGeometry(1)
  const debris = Array.from({ length: 24 }, (_, i) => {
    const paintChip = paint(0xffffff, false)
    const piece = part(scene, chipGeom, paintChip)
    piece.visible = false
    return { piece, color: paintChip.color, velocity: new THREE.Vector3(), size: 4 + (i % 4) * 2 }
  })
  props.visible = false
  const origin = new THREE.Vector3()
  const target = new THREE.Vector3()
  let start = -10, hit = -10, action = 0, burst = -10, confetti = false, debrisShown = false

  function toss(index: number, seat: THREE.Group, time: number) {
    if (!items[index]) return
    action = index
    start = time
    origin.set(-Math.sign(seat.position.x) * 42, 93, 18)
    seat.localToWorld(origin)
    items.forEach((item, i) => { item.visible = i === index })
    props.visible = true
  }

  function scatter(point: THREE.Vector3, time: number, solved: boolean) {
    burst = time
    confetti = solved
    debrisShown = true
    for (const [i, { piece, color, velocity }] of debris.entries()) {
      const a = i * Math.PI * 2 / debris.length
      const speed = (solved ? 280 : 150) * (0.65 + Math.random() * 0.7)
      color.set(solved ? ['#42a14b', '#ffcc26', '#ff5b2a', '#58bdda'][i % 4] : colors[action])
      piece.position.copy(point)
      velocity.set(Math.sin(a) * speed, (solved ? 250 : 80) + Math.random() * 150, Math.cos(a) * speed)
    }
  }

  function animate(t: number, dt: number, face: THREE.Group, still: boolean) {
    if (still) {
      props.visible = false
      if (debrisShown) {
        debrisShown = false
        for (const { piece } of debris) piece.visible = false
      }
      return
    }
    if (props.visible) {
      const p = THREE.MathUtils.clamp((t - start - 0.1) / 0.61, 0, 1)
      target.set(0, -3, 64)
      face.localToWorld(target)
      props.position.lerpVectors(origin, target, p)
      props.position.y += 410 * p * (1 - p)
      props.rotation.z = Math.sign(origin.x) * p * Math.PI * 2
      props.rotation.y = origin.x < 0 ? 0 : Math.PI
      props.scale.setScalar(1 + 0.45 * Math.sin(p * Math.PI))
      if (p === 1) {
        props.visible = false
        hit = t
        scatter(target, t, false)
      }
    }
    const recoil = (t - hit) / 0.44
    if (recoil < 1) {
      const flinch = Math.sin(recoil * Math.PI * 2) * (1 - recoil)
      face.rotation.x -= flinch * 0.35
      face.rotation.z += Math.sign(origin.x) * flinch * 0.29
    }
    if (!debrisShown) return
    const age = (t - burst) / (confetti ? 1.35 : 0.74)
    if (age >= 1) {
      debrisShown = false
      for (const { piece } of debris) piece.visible = false
      return
    }
    for (const { piece, velocity, size } of debris) {
      piece.visible = true
      velocity.y -= (confetti ? 720 : 1040) * dt
      piece.position.addScaledVector(velocity, dt)
      if (piece.position.y < 4) {
        piece.position.y = 4
        velocity.y = Math.abs(velocity.y) * 0.34
      }
      piece.rotation.set(t * 12, t * 8, t * 4)
      const r = size * (1 - age * age)
      piece.scale.set(r, r * (confetti ? 1.85 : 0.68), confetti ? 1 : r)
    }
  }
  return {
    toss,
    celebrate: (at: THREE.Vector3, t: number) => scatter(at, t, true),
    animate,
    active: (t: number) => props.visible || debrisShown || t - hit < 0.44,
  }
}
