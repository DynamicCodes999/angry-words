import * as THREE from 'three'
import { INK } from './normArt'
import { batchStatic, group, part, type XYZ } from './sculpt'

/** Your seat is always at the camera. The order along the other three sides
 * is the same order the server uses to pass Norm. */
export function seatAt(seat: number, count: number) {
  if (seat === 0) return new THREE.Vector3(-126, 0, 353)
  const left = [-335, 48]
  const right = [335, 48]
  const far = (x: number) => [x, -445]
  const back = [far(-310), far(-104), far(104), far(310)]
  const rows = [
    [],
    [[286, -74]],
    [[-282, -107], [282, -107]],
    [[-311, -132], far(152), [311, -81]],
    [left, far(-210), far(210), right],
    [left, far(-284), far(-52), far(254), right],
    [left, ...back, right],
    [left, ...back, [340, -112], [279, 206]],
  ]
  const [x, z] = rows[count - 1][seat - 1]
  return new THREE.Vector3(x, 0, z)
}

function texture(width: number, height: number, scale: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.scale(scale, scale)
  draw(ctx)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

// The distant layers share one draw call. The chimneys and railings in front
// of them are geometry, so a blast moves them against the horizon.
function sunset(scale: number) {
  return texture(1440, 960, scale, (c) => {
    c.fillStyle = '#ff914a'
    c.fillRect(0, 0, 1440, 960)
    c.fillStyle = '#ffb953'
    for (let i = 0; i < 28; i++) {
      const a = i * Math.PI / 14
      c.beginPath()
      c.moveTo(700, 246)
      for (const angle of [a, a + 0.092]) c.lineTo(700 + Math.cos(angle) * 940, 246 + Math.sin(angle) * 940)
      c.fill()
    }
    c.beginPath()
    c.arc(700, 235, 168, 0, 2 * Math.PI)
    c.fillStyle = '#ffed94'
    c.fill()
    for (let y = 8; y < 178; y += 13) {
      c.fillStyle = '#de523b50'
      for (let x = y % 2 * 7; x < 1440; x += 14) c.fillRect(x, y, 5 - y / 45, 5 - y / 45)
    }
    for (let i = 0; i < 12; i++) {
      const x = 73 + (i * 395) % 1280, y = 38 + i * 43 % 158
      c.fillStyle = '#ffe9a9'
      c.beginPath()
      c.moveTo(x - 89, y)
      c.lineTo(x + 72, y - 7)
      c.lineTo(x + 48, y + 3)
      c.fill()
    }
    for (let layer = 0; layer < 3; layer++) {
      const color = ['#e36b3d', '#aa4137', '#67323a'][layer]
      for (let i = 0, x = -14; x < 1440; i++) {
        const width = 40 + ((i * 37 + layer * 29) % 71)
        const y = 104 + layer * 78 + ((i * 97 + layer * 13) % 127) + 85 * Math.sin(x / 1440 * Math.PI)
        c.fillStyle = color
        c.fillRect(x, y, width, 960)
        if (i % 3) c.fillRect(x + 7, y - 17, 25, 19)
        if (i % 4 === 1) c.fillRect(x + 21, y - 54, 4, 57)
        c.fillStyle = '#ffd470'
        for (let j = 0; j < 6; j++) {
          for (let k = 0; k < width - 20; k += 17) {
            if ((i * j + k) % 4 === 1) c.fillRect(x + k + 7, y + 12 + j * 18, 8, 10)
          }
        }
        x += width + 4
      }
    }
  })
}

function deckPaint(scale: number) {
  return texture(1200, 1440, scale, (c) => {
    c.fillStyle = '#ffd393'
    c.fillRect(0, 0, 1200, 1440)
    // Copper panels, seams and rivets.
    for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) {
      const x = i * 240, y = j * 240
      c.fillStyle = (i + j) % 2 ? '#ffcc84' : '#ffd38f'
      c.fillRect(x, y, 240, 240)
      c.strokeStyle = '#bd693c'
      c.lineWidth = 3
      c.strokeRect(x, y, 240, 240)
      c.fillStyle = '#ffe7ae'
      c.fillRect(x + 4, y + 4, 232, 4)
      for (const a of [18, 222]) for (const b of [18, 222]) {
        c.fillStyle = '#cb7640'
        c.beginPath()
        c.arc(x + a, y + b, 5, 0, Math.PI * 2)
        c.fill()
      }
    }
    c.save()
    c.translate(608, 772)
    c.beginPath()
    for (let i = 0; i < 32; i++) {
      const angle = i * Math.PI / 16
      const radius = i % 2 ? 153 : 230 + i * 7 % 61
      c.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
    }
    c.fillStyle = '#ffa139'
    c.fill()
    c.fillStyle = '#ffdf6b'
    c.beginPath()
    c.moveTo(15, -172)
    for (const [x,y] of [[100,-169],[39,-28],[111,-21],[-68,175],[-23,32],[-96,25]]) c.lineTo(x, y)
    c.fill()
    c.restore()
    // Painted hazard tape around the edge of the roof.
    for (let i = 0; i < 4; i++) {
      const width = i % 2 ? 1440 : 1200
      c.save()
      c.translate(...([[0,0],[1200,0],[1200,1440],[0,1440]] as [number, number][])[i])
      c.rotate(i * Math.PI / 2)
      c.fillStyle = INK
      c.fillRect(0, 0, width, 49)
      c.fillStyle = '#ffbf21'
      for (let x = 4; x < width - 48; x += 66) {
        c.beginPath()
        c.moveTo(x, 4)
        c.lineTo(x + 31, 4)
        c.lineTo(x + 55, 44)
        c.lineTo(x + 24, 44)
        c.fill()
      }
      c.restore()
    }
  })
}

export function rooftop(scene: THREE.Scene, compact = false) {
  const scale = compact ? 0.5 : 1
  const sky = sunset(scale)
  scene.background = sky
  const deck = new THREE.MeshBasicMaterial({ map: deckPaint(scale) })
  const platform = group(scene, [0, 0, -16])
  const floor = part(platform, new THREE.PlaneGeometry(880, 1056), deck, [0, 0, 0], [-Math.PI/2, 0, 0])
  floor.userData.staticBackdrop = true
  floor.userData.staticTint = true
  const unitBox = new THREE.BoxGeometry(1, 1, 1)
  const basics = new Map<string, THREE.MeshBasicMaterial>()
  const basic = (color: string) => {
    let mat = basics.get(color)
    if (!mat) basics.set(color, (mat = new THREE.MeshBasicMaterial({ color })))
    return mat
  }
  const box = (size: XYZ, color: string, pos: XYZ) => {
    const mesh = part(platform, unitBox, basic(color), pos)
    mesh.scale.set(...size)
    mesh.userData.staticBackdrop = true
    return mesh
  }
  box([890, 38, 1066], '#532c31', [0, -20, 0])
  const chimneyRim = '#66333a'
  const bandGeom = new THREE.CylinderGeometry(33, 35, 58, compact ? 10 : 16)
  const baseGeom = new THREE.CylinderGeometry(35, 54, 640, compact ? 10 : 16)
  const rimGeom = new THREE.CylinderGeometry(40, 40, 18, compact ? 10 : 16)
  const bandMats = [new THREE.MeshLambertMaterial({ color: '#d34b2f' }), new THREE.MeshLambertMaterial({ color: '#ffdfab' })]
  bandMats[0].userData.outline = bandMats[1].userData.outline = true
  const rimMat = new THREE.MeshLambertMaterial({ color: chimneyRim })
  rimMat.userData.outline = true
  const chimneys = group(scene)
  for (const side of [-1, 1]) {
    // Steel lip with an orange running light, and railings at the back.
    box([20, 23, 1066], INK, [side * 444, 5, 0])
    box([12, 8, 1060], '#f06921', [side * 443, 15, 0])
    for (const z of [-510, -272, -34, 204, 442]) {
      box([17, 56, 17], INK, [side * 444, 25, z])
      box([19, 12, 19], '#ffbf21', [side * 444, 46, z])
    }
    box([9, 10, 963], INK, [side * 444, 40, -32])
    // A pair of striped chimneys, built up in bands.
    for (let j = 0; j < 2; j++) {
      const x = side * (574 + j * 130), z = -656 - j * 82
      const h = (j === 0 ? 172 : 92) + side * 16
      for (let band = 0; band < 5; band++) {
        part(chimneys, bandGeom, bandMats[band % 2], [x, h - band * 58, z]).userData.staticBackdrop = true
      }
      part(chimneys, baseGeom, rimMat, [x, h - 580, z]).userData.staticBackdrop = true
      part(chimneys, rimGeom, rimMat, [x, h + 33, z]).userData.staticBackdrop = true
    }
  }
  for (const x of [-432, -215, 0, 215, 432]) box([13, 62, 14], INK, [x, 26, -521])
  box([880, 9, 11], INK, [0, 46, -521])
  box([880, 6, 10], '#fff0ac', [0, 51, -521])
  batchStatic(platform)
  batchStatic(chimneys)
  unitBox.dispose()
  bandGeom.dispose()
  baseGeom.dispose()
  rimGeom.dispose()

  // Pale steam from the nearest pair of stacks, drifting above the outer seats.
  const steamGeom = new THREE.SphereGeometry(1, compact ? 7 : 10, compact ? 6 : 8)
  const steamCount = compact ? 4 : 8
  const steam = Array.from({ length: steamCount }, (_, i) => {
    const puff = part(scene, steamGeom, new THREE.MeshBasicMaterial({
      color: '#fff7dc', transparent: true, depthWrite: false,
    }))
    return { puff, side: i % 2 ? 1 : -1 }
  })
  // Embers lift on the updraft at the two edges as the fuse burns down.
  const emberGeom = new THREE.OctahedronGeometry(1)
  const emberHot = basic('#ff5219'), emberGold = basic('#ffdc54')
  const emberCount = compact ? 10 : 20
  const embers = Array.from({ length: emberCount }, (_, i) =>
    part(scene, emberGeom, i % 3 ? emberGold : emberHot))
  function animate(t: number, heat: number) {
    deck.color.setRGB(1, 1 - heat * 0.085, 1 - heat * 0.109)
    for (const [i, { puff, side }] of steam.entries()) {
      const p = (t * 0.29 + i / steamCount) % 1
      puff.position.set(side * (574 - 65 * p * p) + Math.sin(p * 7) * 18, 210 + side * 16 + p * 127, -656)
      puff.scale.setScalar(16 + 34 * p)
      puff.material.opacity = 0.83 * (1 - p)
    }
    const limit = compact ? heat * 2 : heat * 4
    for (const [i, bit] of embers.entries()) {
      const p = (t * (0.37 + i * 0.014) + i * 0.319) % 1
      bit.visible = i < limit
      if (!bit.visible) continue
      bit.position.set((i % 2 ? 1 : -1) * (424 + Math.sin(i * 18 + p * 6) * 48), p * 340, -510 + (i * 187) % 660)
      const width = 6 * Math.sin(p * Math.PI)
      bit.scale.set(width, width * 2, width)
    }
  }
  function frame(aspect: number) {
    // Crop instead of stretching the painted sun into an oval.
    sky.repeat.set(Math.min(1, aspect / 1.5), Math.min(1, 1.5 / aspect))
    sky.offset.set((1 - sky.repeat.x) / 2, (1 - sky.repeat.y) * .75)
  }
  return { animate, frame, dispose: () => sky.dispose() }
}
