import * as THREE from 'three'
import type { ArenaKit } from './arena'
import { group, oval, paint, part, type XYZ } from './sculpt'
import { texture } from './rooftop'

const ink = '#1d1b2e'
const slate = '#334562'
const brass = '#e8b358'
const ivory = '#fff2ce'

/** One painted window wall. The middle pane stays visible on narrow phones. */
export function drawOfficeSky(c: CanvasRenderingContext2D) {
  const sky = c.createLinearGradient(0, 0, 0, 600)
  sky.addColorStop(0, '#1c265e')
  sky.addColorStop(0.47, '#5185c0')
  sky.addColorStop(1, '#edada7')
  c.fillStyle = sky
  c.fillRect(0, 0, 1440, 960)

  c.fillStyle = '#d3edff'
  for (let i = 0; i < 52; i++) {
    const x = i * 223 % 1440, y = 32 + i * i * 43 % 227
    c.fillRect(x, y, 3, 3)
    if (i % 7 === 0) {
      c.fillRect(x - 4, y + 1, 11, 2)
      c.fillRect(x + 1, y - 5, 2, 14)
    }
  }
  for (const r of [110, 86, 68]) {
    c.beginPath()
    c.arc(803, 193, r, 0, 2 * Math.PI)
    c.fillStyle = r === 68 ? ivory : '#bcefff20'
    c.fill()
  }
  for (const [x, y, width] of [[170, 154, 210], [728, 230, 182], [990, 182, 90], [506, 198, 154]]) {
    c.fillStyle = '#a2c7efaa'
    c.beginPath()
    c.moveTo(x - width, y)
    c.lineTo(x + width * 0.55, y - 10)
    c.lineTo(x + width, y - 4)
    c.lineTo(x + width * 0.4, y + 2)
    c.fill()
  }

  // Stagger lit offices in groups so even the distant towers read at half resolution.
  for (const [layer, color] of ['#4a689b', '#2b4278', '#1b2851'].entries()) {
    for (let i = 0, x = -22; x < 1440; i++) {
      const width = 54 + layer * 27 + (i * 41 + layer * 17) % 63
      const y = 152 + layer * 68 + (i * 83 + layer * 41) % 93 + 122 * Math.sin(x * Math.PI / 1440)
      c.fillStyle = color
      c.fillRect(x, y, width, 960)
      c.fillRect(x + 10, y - 13, width - 20, 14)
      if (i % 3 === layer) {
        c.fillRect(x + width / 3, y - 31, width / 3, 20)
        c.fillRect(x + width / 2 - 2, y - 75, 4, 57)
        c.fillStyle = '#ff827b'
        c.fillRect(x + width / 2 - 3, y - 76, 6, 6)
      }
      c.fillStyle = '#15204252'
      c.fillRect(x + width * 0.77, y, width * 0.23, 960)
      const step = 13 + 5 * layer
      for (let row = 0; row < 15; row++) {
        for (let col = 0; col * step < width - step; col++) {
          const light = (i * 13 + col * 31 + row * 11 + row * col) % 17
          if (light > 9) continue
          c.fillStyle = layer === 0 ? '#87a6da' : light < 4 ? '#ffd17f' : '#78bceb'
          c.fillRect(x + 6 + col * step, y + 10 + row * step, step - 6, step * 0.46)
        }
      }
      x += width + 5
    }
  }

  for (const x of [22, 333, 566, 931, 1180, 1400]) {
    c.fillStyle = '#c8eeff12'
    c.beginPath()
    c.moveTo(x + 30, 364)
    c.lineTo(x + 137, 0)
    c.lineTo(x + 190, 0)
    c.lineTo(x + 69, 364)
    c.fill()
    c.fillStyle = ink
    c.fillRect(x, 0, 22, 960)
    c.fillStyle = slate
    c.fillRect(x + 4, 0, 7, 960)
  }
  // Partly raised blinds and their pull cords.
  for (let y = 0; y <= 66; y += 22) {
    c.fillStyle = ink
    c.fillRect(0, y, 1440, 15)
    c.fillStyle = slate
    c.fillRect(0, y + 2, 1440, 7)
  }
  for (const x of [294, 1142]) {
    c.fillStyle = ink
    c.fillRect(x, 0, 4, 168)
    c.fillRect(x - 4, 162, 12, 22)
    c.fillStyle = brass
    c.fillRect(x - 1, 165, 6, 16)
  }
}

export function drawOfficeFloor(c: CanvasRenderingContext2D) {
  const wood = c.createLinearGradient(0, 0, 0, 1440)
  wood.addColorStop(0, '#a65538')
  wood.addColorStop(0.46, '#da8750')
  wood.addColorStop(1, '#97442d')
  c.fillStyle = wood
  c.fillRect(0, 0, 1200, 1440)
  for (let i = 0; i < 94; i++) {
    const x = i * 137 % 1200, y = i * 227 % 1440 - 150
    c.fillStyle = i % 3 ? '#6c301925' : '#ffd19038'
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(x + 17, y + 157, x, y + 346)
    c.quadraticCurveTo(x + 5, y + 179, x, y)
    c.fill()
  }
  c.strokeStyle = '#682c26'
  c.lineWidth = 36
  c.strokeRect(0, 0, 1200, 1440)
  c.strokeStyle = brass
  c.lineWidth = 5
  c.strokeRect(25, 25, 1150, 1390)
  c.strokeRect(36, 36, 1128, 1368)
  c.strokeStyle = '#81371859'
  c.lineWidth = 8
  for (const r of [148, 174]) {
    c.beginPath()
    c.moveTo(600, 720 - r)
    c.lineTo(600 + r, 720)
    c.lineTo(600, 720 + r)
    c.lineTo(600 - r, 720)
    c.closePath()
    c.stroke()
  }

  // Lamp glow and the ring left by a previous cup.
  const light = c.createRadialGradient(1080, 264, 18, 1080, 264, 260)
  light.addColorStop(0, '#ffdf79ad')
  light.addColorStop(1, '#ffdc7d00')
  c.fillStyle = light
  c.fillRect(820, 0, 380, 524)
  c.beginPath()
  c.arc(150, 586, 39, 0.5, 6.04)
  c.lineWidth = 6
  c.stroke()
}

export function buildOffice({ root, box, basic, compact }: ArenaKit) {
  const metal = paint(brass)
  const green = paint('#178472')
  const china = paint(ivory)
  const cylinder = (top: number, bottom: number, height: number, material: THREE.Material, at: XYZ) =>
    part(root, new THREE.CylinderGeometry(top, bottom, height, compact ? 10 : 20), material, at)

  // Window ledge, paneled wall and carpet below the tabletop.
  box([4400, 16, 2500], ink, [0, -496, -320])
  box([4400, 400, 42], slate, [0, -317, -924])
  box([4400, 18, 180], ink, [0, -114, -870])
  box([4400, 5, 182], '#647599', [0, -103, -870])
  for (let x = -1900; x <= 1900; x += 190) box([14, 380, 12], ink, [x, -316, -902])
  box([830, 48, 1008], '#542634', [0, -72, 0])
  for (const side of [-1, 1]) {
    box([158, 395, 856], '#492233', [side * 289, -291, 0])
    box([162, 11, 860], brass, [side * 289, -112, 0])
  }

  // A plant on the sill. Offset from the far seats even with eight players.
  cylinder(60, 45, 86, china, [-739, -57, -860])
  cylinder(62, 62, 12, metal, [-739, -17, -860])
  for (let i = -2; i <= 2; i++) {
    const angle = i * 0.53
    oval(root, green, [29, 89, 14], [-739 + 74 * Math.sin(angle), -6 + 74 * Math.cos(angle), -859 + i * 7],
      [0, 0, -angle], true)
  }

  // Put the lamp on the sill, clear of the far seats and their name tags.
  cylinder(51, 63, 14, metal, [790, -93, -860])
  cylinder(13, 30, 24, metal, [790, -74, -860])
  cylinder(8, 8, 122, metal, [790, -2, -860])
  box([130, 11, 11], brass, [790, 58, -860])
  for (const x of [730, 850]) box([9, 35, 9], brass, [x, 71, -860])
  oval(root, green, [80, 42, 54], [790, 89, -860], undefined, compact)
  oval(root, basic(ivory), [74, 11, 50], [790, 64, -860], undefined, compact)

  // A slightly crooked pile of manila folders, with a pen on the top sheet.
  for (let i = 0; i < 3; i++) {
    const turn: XYZ = [0, (i - 1) * 0.11, 0]
    box([89, 4, 111], i === 1 ? '#be482d' : brass, [-381, 2 + i * 14, -320], turn)
    box([80, 10, 104], ivory, [-381, 9 + i * 14, -320], turn)
  }
  box([6, 6, 76], ink, [-370, 45, -323], [0, -0.36, 0])
  box([7, 7, 6], brass, [-361, 45, -348], [0, -0.36, 0])

  // A side table keeps the cup out of the left player's silhouette.
  box([167, 355, 155], '#502e3b', [-585, -202, -180])
  box([176, 12, 164], brass, [-585, -21, -180])
  box([182, 13, 170], '#a45833', [-585, -10, -180])
  cylinder(30, 26, 61, china, [-585, 27, -180])
  cylinder(26, 26, 2, basic('#52272a'), [-585, 58, -180])
  part(root, new THREE.TorusGeometry(17, 5, 6, 12, Math.PI), china, [-559, 28, -180], [0, 0, -Math.PI / 2])

  // Loose memos from the stack at the left. One shared print and geometry
  // for all the sheets, even during an ink spill.
  const motion = group(root)
  motion.userData.moving = true
  const memo = texture(64, 88, 1, c => {
    c.fillStyle = ink
    c.fillRect(0, 0, 64, 88)
    c.fillStyle = ivory
    c.fillRect(2, 2, 60, 84)
    c.fillStyle = '#d13724'
    c.fillRect(8, 10, 29, 7)
    c.fillStyle = slate
    for (let i = 0; i < 6; i++) c.fillRect(8, 27 + 8 * i, i === 5 ? 27 : 48, 3)
  })
  const paper = new THREE.MeshBasicMaterial({ map: memo, side: THREE.DoubleSide })
  const sheet = new THREE.PlaneGeometry(58, 79)
  const pages = Array.from({ length: compact ? 8 : 12 }, () => part(motion, sheet, paper))
  const drop = new THREE.IcosahedronGeometry(1)
  const splashes = Array.from({ length: compact ? 6 : 10 }, () => part(motion, drop, basic('#271a43')))
  return (time: number, heat: number, surge: number) => {
    const count = pages.length * Math.max(heat / 10, surge)
    for (const [i, page] of pages.entries()) {
      page.visible = i < count
      if (!page.visible) continue
      const p = (time * (0.23 + i * 0.007) + i * 0.38) % 1
      const arc = 4 * p * (1 - p)
      page.position.set(-390 + p * 852, 43 + arc * (53 + i * 11 + surge * 42),
        -323 - arc * 188 - p * 151)
      page.rotation.set(Math.sin(i + p * 11) - 0.24, Math.sin(i + p * 7), i + p * 5)
      page.scale.setScalar(Math.min(1, arc * 2) * (0.7 + surge * 0.75))
    }
    for (const [i, blob] of splashes.entries()) {
      blob.visible = surge > 0
      if (!blob.visible) continue
      const p = (time * 0.65 + i * 0.37) % 1
      const radius = (15 + 4 * (i % 3)) * surge * Math.sin(p * Math.PI)
      blob.position.set((i % 2 ? 1 : -1) * (322 - 244 * p), 4 * p * (1 - p) * (228 - i * 12), -516)
      blob.scale.set(radius, radius * 1.64, radius)
      blob.rotation.z = (i % 2 ? 1 : -1) * Math.atan(6 * p - 3)
    }
  }
}
