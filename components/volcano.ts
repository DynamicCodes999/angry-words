import * as THREE from 'three'
import type { ArenaKit } from './arena'
import { group, part } from './sculpt'

function polygon(c: CanvasRenderingContext2D, color: string, ...points: number[]) {
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  c.closePath()
  c.fillStyle = color
  c.fill()
}

export function drawLavaSky(c: CanvasRenderingContext2D) {
  const sky = c.createLinearGradient(0, 0, 0, 490)
  sky.addColorStop(0, '#3a2658')
  sky.addColorStop(0.35, '#b74264')
  sky.addColorStop(0.79, '#ff8551')
  sky.addColorStop(1, '#ffd06b')
  c.fillStyle = sky
  c.fillRect(0, 0, 1440, 960)
  const glow = c.createRadialGradient(720, 172, 20, 720, 172, 460)
  glow.addColorStop(0, '#ffec87')
  glow.addColorStop(0.44, '#ff7d3bba')
  glow.addColorStop(1, '#fa4b4600')
  c.fillStyle = glow
  c.fillRect(0, 0, 1440, 560)
  // A plume with a reflected rim of light underneath each curl.
  for (let i = 0; i < 26; i++) {
    const x = 705 + Math.sin(i * 2.8) * (48 + i * 9) - 6 * i
    const y = 135 - 10 * i
    for (const [color, offset] of [['#ff964a', 8], ['#ad404f', 3], ['#702f50', -9]] as const) {
      c.beginPath()
      c.arc(x, y + offset, 28 + 3 * i, 0, 2 * Math.PI)
      c.fillStyle = color
      c.fill()
    }
  }
  for (let i = 0; i < 64; i++) {
    const x = (97 * i) % 1440, y = 38 + i * 71 % 310, r = 2 + i % 4
    polygon(c, '#ffb455', x, y - r * 2, x + r, y, x, y + r, x - r, y)
  }
  for (const side of [-1, 1]) {
    c.save()
    c.translate(720, 0)
    c.scale(side, 1)
    // Distant ridges, then the near crater and its rivulets.
    polygon(c, '#b53e57', 0, 410, 240, 320, 289, 260, 330, 278, 400, 220, 508, 340, 649, 181, 720, 238, 720, 501, 0, 501)
    polygon(c, '#71314d', 0, 190, 70, 181, 156, 282, 216, 310, 297, 371, 520, 455, 0, 489)
    polygon(c, '#43243e', 0, 208, 90, 193, 150, 300, 221, 327, 313, 410, 460, 468, 0, 502)
    polygon(c, '#ff5529', 0, 177, 84, 177, 162, 278, 105, 242, 182, 350, 115, 300, 76, 291, 40, 225, 0, 204)
    polygon(c, '#ffb238', 0, 188, 62, 179, 113, 281, 75, 253, 112, 298, 81, 282, 38, 216, 0, 212)
    polygon(c, '#fff1a1', 0, 178, 81, 177, 135, 248, 74, 192, 0, 201)
    for (let j = 0; j < 3; j++) {
      const x = 123 + j * 96, y = 74 + j * 53 + side * 22
      c.beginPath()
      c.moveTo(46, 183)
      c.quadraticCurveTo(x / 2, y - 105, x, y)
      c.quadraticCurveTo(x / 2, y - 83, 57, 183)
      c.fillStyle = '#ffc13d'
      c.fill()
    }
    polygon(c, '#4c2546', 150, 477, 403, 330, 461, 360, 557, 245, 610, 298, 720, 210, 720, 503)
    polygon(c, '#311e38', 227, 476, 458, 396, 554, 270, 528, 374, 720, 291, 720, 493)
    c.restore()
  }
  polygon(c, '#ff5825', 703, 179, 759, 184, 731, 261, 780, 308, 701, 388, 791, 491, 507, 492, 713, 310, 683, 276)
  polygon(c, '#ffcf45', 716, 182, 736, 186, 715, 265, 751, 310, 568, 480, 687, 349, 732, 311, 698, 272)
  const lake = c.createLinearGradient(0, 458, 0, 960)
  lake.addColorStop(0, '#ffce4b')
  lake.addColorStop(0.27, '#ff6624')
  lake.addColorStop(1, '#a92642')
  c.fillStyle = lake
  c.fillRect(0, 458, 1440, 502)
  for (let i = 0; i < 98; i++) {
    const x = i * 317 % 1570 - 90, y = 460 + i * 127 % 500
    polygon(c, i % 2 ? '#ffe167' : '#ff5628', x, y, x + 93, y - 5, x + 130, y, x + 44, y + 4)
  }
}

export function drawLavaFloor(c: CanvasRenderingContext2D) {
  c.fillStyle = '#ff7435'
  c.fillRect(0, 0, 1200, 1440)
  // Broken slabs with a warm bevel. Keep the middle quiet under the players.
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 300, y = row * 240
      const d = 11 + ((col + row * 7) % 4) * 4
      c.save()
      c.translate(x, y)
      polygon(c, '#ffcb69', 2, d, d, 1, 275, 1, 298, 22, 298, 225, 282, 239, d, 239, 2, 223)
      polygon(c, '#432837', 3, d + 5, d + 4, 5, 276, 5, 298, 24, 298, 225, 282, 239, d, 239, 3, 222)
      polygon(c, (col + row) % 2 ? '#936076' : '#895871', 9, d + 6, d + 8, 9, 275, 9, 292, 27, 292, 215, 276, 227, d, 227, 9, 215)
      polygon(c, '#ac7280', 9, d + 6, d + 8, 9, 275, 9, 245, 18, 21, 20, 9, 111)
      c.restore()
    }
  }
  c.lineWidth = 8
  c.strokeStyle = '#ffc474'
  c.strokeRect(30, 30, 1140, 1380)
  polygon(c, '#d47869', 643, 502, 601, 688, 685, 624, 756, 808, 708, 922, 610, 954, 477, 898, 438, 762, 506, 645, 512, 741)
  polygon(c, '#ffa454', 623, 727, 696, 848, 657, 918, 603, 947, 531, 897, 508, 806, 566, 847)
}

export function buildVolcano({ root, compact, basic, box }: ArenaKit) {
  const hex = new THREE.CylinderGeometry(1, 1, 1, 6)
  const rock = new THREE.MeshLambertMaterial({ color: '#362038', flatShading: true })
  function column(x: number, z: number, top: number, radius: number) {
    const h = top + 430
    part(root, hex, rock, [x, top - h / 2, z]).scale.set(radius, h, radius)
    part(root, hex, basic('#ff7839'), [x, top + 2, z]).scale.set(radius, 6, radius)
    part(root, hex, basic('#693b52'), [x, top + 6, z]).scale.set(radius * 0.91, 5, radius * 0.91)
  }
  box([896, 9, 1068], '#ffb441', [0, -6, 0])
  box([884, 375, 1054], '#301d34', [0, -240, 0])
  for (const side of [-1, 1]) {
    column(side * 615, -725, 176, 91)
    column(side * 497, -654, 94, 65)
    column(side * 593, -545, 53, 84)
    for (let j = 0; j < 8; j++) column(side * 506, -442 + 126 * j, -30 - (j * 77 % 114), 70)
  }
  const motion = group(root)
  motion.userData.moving = true
  const spark = new THREE.OctahedronGeometry(1)
  const embers = Array.from({ length: compact ? 8 : 16 }, (_, i) =>
    part(motion, spark, basic(i % 3 ? '#ffec73' : '#fe5529')))
  // Double-sided lava fountains behind the back row, never in front of a face.
  const plume = new THREE.CylinderGeometry(0.09, 1, 1, 6)
  const jets = Array.from({ length: 6 }, (_, i) =>
    part(motion, plume, basic(i < 2 ? '#ff5a1f' : i < 4 ? '#ff982e' : '#ffea5b')))
  return (time: number, heat: number, surge: number) => {
    const lift = Math.max(surge, (heat - 3) * 0.13)
    for (const [i, jet] of jets.entries()) {
      jet.visible = lift > 0
      if (!jet.visible) continue
      const side = i % 2 ? 1 : -1, n = Math.floor(i / 2)
      const h = (337 - n * 38 + 45 * Math.sin(time * 6 + i * 1.2)) * lift
      const r = (82 - n * 17) * lift
      const tilt = side * (0.13 + n * 0.14)
      jet.rotation.z = tilt
      jet.scale.set(r, h, r)
      jet.position.set(side * (279 - n * 27) - Math.sin(tilt) * h / 2, h * 0.48 - 21, -598 + n * 24)
    }
    for (const [i, ember] of embers.entries()) {
      const p = (time * (0.47 + i * 0.012) + i * 0.39) % 1
      const height = 150 + i * 8 + heat * 18 + surge * 190
      const inward = i % 4 < 2 ? surge : 0
      ember.position.set((i % 2 ? -1 : 1) * (480 + 194 * p - inward * p * 490),
        4 * p * (1 - p) * height - 53, -532 + (i * 97 % 660) * (1 - inward))
      const r = (7 + 10 * surge) * Math.sin(p * Math.PI)
      ember.scale.set(r, r * 1.8, r)
    }
  }
}
