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

export function texture(width: number, height: number, scale: number, draw: (c: CanvasRenderingContext2D) => void) {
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
    const skyGrad = c.createLinearGradient(0, 0, 0, 960)
    skyGrad.addColorStop(0, '#ff914a')
    skyGrad.addColorStop(0.45, '#f06a3c')
    skyGrad.addColorStop(0.76, '#5c2335')
    skyGrad.addColorStop(1, '#1d0c1a')
    c.fillStyle = skyGrad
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
      const color = ['#e36b3d', '#9b3838', '#4b2232'][layer]
      for (let i = 0, x = -14; x < 1440; i++) {
        const width = 40 + ((i * 37 + layer * 29) % 71)
        const y = 104 + layer * 78 + ((i * 97 + layer * 13) % 127) + 85 * Math.sin(x / 1440 * Math.PI)
        c.fillStyle = color
        c.fillRect(x, y, width, 960)
        if (i % 3) c.fillRect(x + 7, y - 17, 25, 19)
        if (i % 4 === 1) c.fillRect(x + 21, y - 54, 4, 57)
        c.fillStyle = '#ffd470'
        for (let j = 0; j < 8; j++) {
          for (let k = 0; k < width - 20; k += 17) {
            if ((i * j + k) % 4 === 1) c.fillRect(x + k + 7, y + 12 + j * 18, 8, 10)
          }
        }
        x += width + 4
      }
    }
    // Deep sunset abyss mist at the bottom so the skyscraper descends into a dramatic void.
    const mist = c.createLinearGradient(0, 520, 0, 960)
    mist.addColorStop(0, 'rgba(38, 14, 28, 0)')
    mist.addColorStop(0.55, 'rgba(34, 13, 27, 0.58)')
    mist.addColorStop(1, 'rgba(18, 7, 17, 0.94)')
    c.fillStyle = mist
    c.fillRect(0, 520, 1440, 440)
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

export function rooftop(root: THREE.Group, compact: boolean) {
  const scale = compact ? 0.5 : 1
  const sky = sunset(scale)
  const deck = new THREE.MeshBasicMaterial({ map: deckPaint(scale) })
  const platform = group(root, [0, 0, -16])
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
  const box = (size: XYZ, color: string, pos: XYZ, turn: XYZ = [0, 0, 0]) => {
    const mesh = part(platform, unitBox, basic(color), pos, turn)
    mesh.scale.set(...size)
    mesh.userData.staticBackdrop = true
    return mesh
  }
  const lamberts = new Map<string, THREE.MeshLambertMaterial>()
  const shaded = (color: string) => {
    let mat = lamberts.get(color)
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({ color })
      lamberts.set(color, mat)
    }
    return mat
  }
  const shadedBox = (size: XYZ, color: string, pos: XYZ, turn: XYZ = [0, 0, 0]) => {
    const mesh = part(platform, unitBox, shaded(color), pos, turn)
    mesh.scale.set(...size)
    mesh.userData.staticBackdrop = true
    return mesh
  }

  // Thick 3D rooftop cornice slab, recessed steel neck, and cantilevered front/side overhang.
  // Keep every under-deck slab cleanly below y = -2 so it never z-fights with the y = 0 deck.
  box([906, 8, 1082], INK, [0, -7, 0])
  shadedBox([900, 30, 1076], '#52242c', [0, -26, 0])
  box([912, 8, 1088], INK, [0, -45, 0])
  shadedBox([836, 56, 1012], '#301320', [0, -77, 0])
  box([892, 16, 16], INK, [0, 4, 532])
  box([884, 7, 10], '#f06921', [0, 13, 531])

  // Diagonal 3D under-deck steel gusset brackets anchoring the rooftop to the tower below.
  for (const x of [-360, -180, 0, 180, 360]) {
    shadedBox([22, 72, 22], '#29101c', [x, -74, 518], [-0.48, 0, 0])
    box([28, 12, 10], '#ff9b2b', [x, -28, 540])
  }
  for (const sx of [-1, 1]) {
    for (const z of [-420, -210, 0, 210, 420]) {
      shadedBox([22, 72, 22], '#29101c', [sx * 430, -74, z], [0, 0, sx * 0.48])
      box([10, 12, 28], '#ff9b2b', [sx * 452, -28, z])
    }
  }

  // Stepped Art-Deco 3D skyscraper tower plunging deep into the sunset abyss.
  // Each lower tier steps out slightly into a crisp industrial ledge while leaving a deep
  // vertical drop-off canyon between the arena tower and the flanking 3D city blocks.
  const tiers: { topY: number; h: number; w: number; d: number; wall: string; top: string; win: string; dim: string }[] = [
    { topY: -108, h: 310, w: 974, d: 1138, wall: '#461d2b', top: '#78383d', win: '#ffd972', dim: '#240f1b' },
    { topY: -418, h: 430, w: 1080, d: 1220, wall: '#2e1222', top: '#502332', win: '#f09441', dim: '#190915' },
    { topY: -848, h: 580, w: 1210, d: 1320, wall: '#1c0a18', top: '#321526', win: '#b34e30', dim: '#10050e' },
    { topY: -1428, h: 920, w: 1380, d: 1460, wall: '#110411', top: '#1d0a18', win: '#662823', dim: '#0a030a' },
  ]
  for (let ti = 0; ti < tiers.length; ti++) {
    const tier = tiers[ti]
    const cy = tier.topY - tier.h / 2
    // Main stepped shaft body
    shadedBox([tier.w, tier.h, tier.d], tier.wall, [0, cy, 0])
    // Crisp stepped setback roof deck cap + ink shadow trim
    shadedBox([tier.w + 18, 16, tier.d + 18], tier.top, [0, tier.topY - 8, 0])
    box([tier.w + 24, 7, tier.d + 24], INK, [0, tier.topY - 19, 0])
    // Corner buttress pylons running vertically down each stepped tier
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        shadedBox([40, tier.h + 14, 40], '#270f1b', [sx * (tier.w / 2 - 6), cy, sz * (tier.d / 2 - 6)])
      }
    }
    // Glowing corner beacons on the upper two stepped ledges
    if (ti < 2) {
      for (const sx of [-1, 1]) {
        box([14, 18, 14], INK, [sx * (tier.w / 2 - 8), tier.topY + 9, tier.d / 2 - 8])
        box([16, 8, 16], '#ffbf21', [sx * (tier.w / 2 - 8), tier.topY + 19, tier.d / 2 - 8])
      }
    }
  }

  // Industrial rooftop details sitting on Terrace 1's visible left & right ledges (y = -108).
  for (const sx of [-1, 1]) {
    // Safety rim along the outer edge of Terrace 1
    box([10, 26, 1138], INK, [sx * 488, -95, 0])
    box([8, 6, 1134], '#e86826', [sx * 488, -81, 0])
    // Steel service conduits & rooftop AC boxes tucked beside the main shaft
    for (const z of [-280, 120, 360]) {
      shadedBox([38, 34, 72], '#5e2b36', [sx * 462, -91, z])
      box([40, 6, 74], INK, [sx * 462, -72, z])
    }
    // Diagonal steel trusses bridging Terrace 1 down to Terrace 2
    for (const z of [-360, -80, 200, 440]) {
      shadedBox([22, 145, 20], '#240e1a', [sx * 516, -365, z], [0, 0, sx * 0.45])
    }
  }
  // Front Terrace 1 safety rim & glowing orange strip
  box([984, 24, 10], INK, [0, -96, 570])
  box([978, 6, 8], '#e86826', [0, -83, 570])

  // Proportional paired skyscraper windows + vertical steel pilasters across the front cliff faces.
  const frontCols = [-390, -292, -195, -98, 0, 98, 195, 292, 390]
  for (let ti = 0; ti < (compact ? 2 : 3); ti++) {
    const tier = tiers[ti]
    const frontZ = tier.d / 2 + 2
    const stories = ti === 0 ? 3 : ti === 1 ? 3 : 4
    // Vertical steel pilasters dividing the facade into crisp architectural bays
    for (const px of [-440, -244, -49, 49, 244, 440]) {
      shadedBox([14, tier.h - 28, 14], '#240e1a', [px, tier.topY - tier.h / 2 - 8, frontZ + 4])
    }
    for (let s = 0; s < stories; s++) {
      const wy = tier.topY - 56 - s * 78
      if (wy < tier.topY - tier.h + 34) break
      // Subtle floor spandrel ledge
      box([tier.w - 40, 6, 8], INK, [0, wy - 28, frontZ + 2])
      for (let ci = 0; ci < frontCols.length; ci++) {
        const wx = frontCols[ci]
        if (Math.abs(wx) > tier.w / 2 - 48) continue
        const lit = (ti * 7 + s * 5 + ci * 3) % 5 !== 0
        const color = lit ? tier.win : tier.dim
        // Paired narrow skyscraper window panes inside an ink mullion frame
        box([46, 36, 4], INK, [wx, wy, frontZ])
        box([17, 28, 6], color, [wx - 10, wy, frontZ + 2])
        box([17, 28, 6], color, [wx + 10, wy, frontZ + 2])
      }
    }
  }

  // Flanking 3D skyscraper canyon towers plunging into the void on both sides of the arena.
  // Their inner walls face directly toward the camera (x = 0), creating genuine 3D parallax depth!
  const flankTowers: { x: number; z: number; topY: number; w: number; d: number; wall: string; top: string; win: string }[] = [
    { x: 820, z: 215, topY: -240, w: 225, d: 270, wall: '#3c1829', top: '#6b323b', win: '#ffd468' },
    { x: 990, z: -140, topY: -120, w: 255, d: 300, wall: '#481e2f', top: '#7b3940', win: '#ffcb62' },
    { x: 850, z: -505, topY: -50, w: 235, d: 270, wall: '#542334', top: '#8a4244', win: '#ffdc7c' },
    { x: 1150, z: 270, topY: -390, w: 265, d: 310, wall: '#280f20', top: '#471f30', win: '#de783a' },
  ]
  const towerCount = compact ? 2 : flankTowers.length
  for (const sx of [-1, 1]) {
    for (let i = 0; i < towerCount; i++) {
      const ft = flankTowers[i]
      const h = 1900
      const cx = sx * ft.x
      const cy = ft.topY - h / 2
      shadedBox([ft.w, h, ft.d], ft.wall, [cx, cy, ft.z])
      // Rooftop parapet cap + penthouse vent + radio mast
      shadedBox([ft.w + 14, 16, ft.d + 14], ft.top, [cx, ft.topY - 8, ft.z])
      box([ft.w + 20, 6, ft.d + 20], INK, [cx, ft.topY - 19, ft.z])
      shadedBox([ft.w * 0.42, 46, ft.d * 0.36], ft.wall, [cx, ft.topY + 22, ft.z - 20])
      box([ft.w * 0.44, 6, ft.d * 0.38], INK, [cx, ft.topY + 46, ft.z - 20])
      if (i % 2 === 1) {
        box([6, 130, 6], INK, [cx - sx * 24, ft.topY + 86, ft.z - 24])
        box([12, 12, 12], '#ff5d2a', [cx - sx * 24, ft.topY + 150, ft.z - 24])
      }
      // Lit windows along the camera-facing inner canyon wall (facing x = 0!)
      const innerX = cx - sx * (ft.w / 2 + 2)
      const rows = compact ? 5 : 9
      for (let r = 0; r < rows; r++) {
        const wy = ft.topY - 62 - r * 86
        for (let k = -1; k <= 1; k++) {
          if ((r * 3 + k + i + (sx > 0 ? 1 : 0)) % 4 === 0) continue
          const wz = ft.z + k * 66
          box([4, 34, 28], INK, [innerX, wy, wz])
          box([6, 26, 20], ft.win, [innerX - sx * 2, wy, wz])
        }
      }
      // Lit windows along the +Z front facade of each flanking tower
      const frontZ = ft.z + ft.d / 2 + 2
      for (let r = 0; r < rows; r++) {
        const wy = ft.topY - 62 - r * 86
        for (let k = -1; k <= 1; k++) {
          if ((r * 5 + k * 2 + i) % 3 === 0) continue
          const wx = cx + k * 58
          box([28, 34, 4], INK, [wx, wy, frontZ])
          box([20, 26, 6], ft.win, [wx, wy, frontZ + 2])
        }
      }
    }
  }
  const chimneyRim = '#66333a'
  const bandGeom = new THREE.CylinderGeometry(33, 35, 58, compact ? 10 : 16)
  const baseGeom = new THREE.CylinderGeometry(35, 54, 640, compact ? 10 : 16)
  const rimGeom = new THREE.CylinderGeometry(40, 40, 18, compact ? 10 : 16)
  const bandMats = [new THREE.MeshLambertMaterial({ color: '#d34b2f' }), new THREE.MeshLambertMaterial({ color: '#ffdfab' })]
  bandMats[0].userData.outline = bandMats[1].userData.outline = true
  const rimMat = new THREE.MeshLambertMaterial({ color: chimneyRim })
  rimMat.userData.outline = true
  const chimneys = group(root)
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
    const puff = part(root, steamGeom, new THREE.MeshBasicMaterial({
      color: '#fff7dc', transparent: true, depthWrite: false,
    }))
    return { puff, side: i % 2 ? 1 : -1 }
  })
  // Embers lift on the updraft at the two edges as the fuse burns down.
  const emberGeom = new THREE.OctahedronGeometry(1)
  const emberHot = basic('#ff5219'), emberGold = basic('#ffdc54')
  const emberCount = compact ? 10 : 20
  const embers = Array.from({ length: emberCount }, (_, i) =>
    part(root, emberGeom, i % 3 ? emberGold : emberHot))
  // The lower vents blow inwards when a spectator opens the steam valves.
  const vents = Array.from({ length: compact ? 6 : 10 }, () =>
    part(root, steamGeom, new THREE.MeshBasicMaterial({
      color: '#edffff', transparent: true, depthWrite: false,
    })))
  function animate(t: number, heat: number, surge: number) {
    deck.color.setRGB(1, 1 - heat * 0.085, 1 - heat * 0.109)
    for (const [i, { puff, side }] of steam.entries()) {
      const p = (t * 0.29 + i / steamCount) % 1
      puff.position.set(side * (574 - 65 * p * p) + Math.sin(p * 7) * 18, 210 + side * 16 + p * 127, -656)
      puff.scale.setScalar(16 + 34 * p + heat * 2)
      puff.material.opacity = 0.83 * (1 - p)
    }
    for (const [i, puff] of vents.entries()) {
      puff.visible = surge > 0
      if (!puff.visible) continue
      const p = (t * 0.77 + i / vents.length) % 1
      const side = i % 2 ? 1 : -1
      const r = (38 + 71 * p) * surge
      puff.position.set(side * (331 - p * 242), 19 + p * 206, -520 + Math.sin(p * 5) * 28)
      puff.scale.set(r, r * 1.3, r)
      puff.material.opacity = 0.88 * (1 - p * p)
    }
    const limit = Math.max(surge * emberCount, compact ? heat * 2 : heat * 4)
    for (const [i, bit] of embers.entries()) {
      const p = (t * (0.37 + i * 0.014) + i * 0.319) % 1
      bit.visible = i < limit
      if (!bit.visible) continue
      bit.position.set((i % 2 ? 1 : -1) * (424 + Math.sin(i * 18 + p * 6) * 48), p * 340, -510 + (i * 187) % 660)
      const width = (6 + surge * 7) * Math.sin(p * Math.PI)
      bit.scale.set(width, width * 2, width)
    }
  }
  return { sky, animate }
}
