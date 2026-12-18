import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import * as THREE from 'three'
import { canvas3d } from '../components/canvas3d.ts'
import { batchStatic, paint, part } from '../components/sculpt.ts'
import { stageSize } from '../components/stageRenderer.ts'
import { stageClock } from '../components/stageClock.ts'

test('Norm covers supersample both standard and high density displays within the render budget', () => {
  for (const [width, height, dpr, compact] of [[267, 261, 3, true], [520, 507, 1, false]] as const) {
    const cover = stageSize(width, height, dpr, compact, true, false, 'cover')
    const original = stageSize(width, height, dpr, compact, true, false)
    assert.ok(cover.w > original.w && cover.h > original.h)
    const cpu = stageSize(width, height, dpr, compact, true, true, 'cover')
    assert.ok(cpu.w > width * 0.8 && cpu.w * cpu.h < 201_000)
  }
  for (const compact of [true, false]) {
    const { w, h } = stageSize(3840, 2160, 3, compact, true, false, 'cover')
    assert.ok(w * h <= (compact ? 500_000 : 1_600_000) + w + h)
  }
})

test('stage cadence holds steady despite fractional display refreshes and small timing variations', () => {
  for (const hz of [60, 90, 120, 144]) {
    const paint = stageClock()
    let frames = 0
    for (let tick = 0; tick < hz * 5; tick++) {
      const stamp = tick * 1000 / hz + Math.sin(tick) * 0.25
      if (paint(stamp, 1000 / 30)) frames++
    }
    assert.equal(frames, 150)
  }
})

test('a fresh pose can render immediately without catch-up bursts after a long stall', () => {
  const paint = stageClock()
  assert.ok(paint(0, 50))
  assert.equal(paint(10, 50), false)
  assert.ok(paint(15, 50, true))
  assert.equal(paint(50, 50), false)
  assert.ok(paint(65, 50))
  assert.ok(paint(2000, 50))
  assert.equal(paint(2010, 50), false)
  assert.ok(paint(2050, 50))
})

test('shop and locker oversample phone previews while preserving the gameplay budgets', () => {
  const gpu = stageSize(390, 477, 3, true, false, false, 'preview')
  const cpu = stageSize(390, 477, 3, true, false, true, 'preview')
  assert.ok(gpu.w > cpu.w && cpu.w > 390)
  assert.ok(gpu.h > cpu.h && cpu.h > 477)
  assert.deepEqual(stageSize(390, 477, 3, true, false, false), { w: 390, h: 477 })
  assert.deepEqual(stageSize(390, 477, 3, true, false, true), { w: 281, h: 343 })
  assert.deepEqual(stageSize(80, 80, 1, true, true, true), { w: 160, h: 160 })

  for (const compact of [true, false]) {
    for (const software of [true, false]) {
      const { w, h } = stageSize(3840, 2160, 3, compact, false, software, 'preview')
      const budget = software ? (compact ? 380_000 : 900_000) : compact ? 950_000 : 3_000_000
      assert.ok(Math.abs(w * h - budget) <= w + h, 'within one row and column of the budget')
      assert.ok(Math.abs(w - h * 16 / 9) < 1.5, 'preserves the aspect ratio')
    }
  }
})

// Only stand in for the browser's pixel storage. Three projects real meshes.
function surface(t: TestContext) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original)
    else Reflect.deleteProperty(globalThis, 'document')
  })
  let frame: ImageData
  function createElement(name: string) {
    assert.equal(name, 'canvas')
    let copy: ImageData
    const ctx = {
      createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData(image: ImageData) { frame = image },
      drawImage(source: ImageData) { copy = { ...source, data: source.data.slice() } },
      getImageData: () => copy,
    }
    return { getContext: (type: string) => type === '2d' ? ctx : null }
  }
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement } })
  function pixel(x: number, y: number) {
    const start = (y * frame.width + x) * 4
    return [...frame.data.slice(start, start + 4)]
  }
  return { ...canvas3d(), pixel }
}

test('software rooftop draws mirrored models in front of the deck regardless of draw order', t => {
  const output = surface(t)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 20)
  camera.position.z = 3
  const front = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ color: 'red' }))
  front.scale.x = -1
  front.position.z = 1
  const back = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: 'blue' }))
  output.resize(16, 16)
  for (const order of [[front, back], [back, front]]) {
    scene.clear().add(...order)
    output.render(scene, camera)
    assert.deepEqual(output.pixel(8, 8), [255, 0, 0, 255])
    assert.deepEqual(output.pixel(11, 8), [0, 0, 255, 255])
    assert.deepEqual(output.pixel(0, 0), [0, 0, 0, 0])
  }
  front.visible = false
  output.render(scene, camera)
  assert.deepEqual(output.pixel(8, 8), [0, 0, 255, 255])
})

test('software preview tracks face atlas blinks, repainted expressions and orientation changes', t => {
  const output = surface(t)
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.z = 3
  const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255])
  const map = new THREE.Texture({ width: 2, height: 1, data })
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ map })))
  output.resize(16, 8)
  output.render(scene, camera)
  assert.deepEqual(output.pixel(6, 4), [255, 0, 0, 255])
  map.offset.x = 0.5
  output.render(scene, camera)
  assert.deepEqual(output.pixel(6, 4), [0, 255, 0, 255])
  data.set([0, 0, 255, 255], 4)
  map.needsUpdate = true
  output.resize(8, 16)
  output.render(scene, camera)
  assert.deepEqual(output.pixel(3, 8), [0, 0, 255, 255])
  assert.deepEqual(output.pixel(0, 0), [0, 0, 0, 0])
})

test('software rasterizer blends translucent meshes over opaque ones accurately', t => {
  const output = surface(t)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 20)
  camera.position.z = 3
  const back = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: '#0000ff' }))
  const veil = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial({ color: '#ff0000', transparent: true, opacity: 0.5, depthWrite: false }),
  )
  veil.position.z = 1
  scene.add(back, veil)
  output.resize(16, 16)
  output.render(scene, camera)
  const [r, g, b, a] = output.pixel(8, 8)
  assert.ok(r >= 120 && r <= 135, `expected blended red around 128, got ${r}`)
  assert.equal(g, 0)
  assert.ok(b >= 120 && b <= 135, `expected blended blue around 128, got ${b}`)
  assert.equal(a, 255)
})

test('software rasterizer caches static backdrop and invalidates on tint or camera changes', t => {
  const output = surface(t)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(90, 1, 0.1, 20)
  camera.position.z = 3
  const mat = new THREE.MeshBasicMaterial({ color: '#0000ff' })
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), mat)
  // Visibility is read when rasterizing this mesh, never when copying cached pixels.
  let draws = 0
  Object.defineProperty(mat, 'visible', { get() { draws++; return true } })
  deck.userData.staticBackdrop = true
  deck.userData.staticTint = true
  const actor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ff0000' }))
  actor.position.set(0, 0, 1)
  scene.add(deck, actor)
  output.resize(16, 16)
  output.render(scene, camera)
  assert.deepEqual(output.pixel(8, 8), [255, 0, 0, 255])
  assert.deepEqual(output.pixel(11, 8), [0, 0, 255, 255])
  // Move actor out of center; cached static backdrop must still fill center.
  actor.position.set(0, 0, -5)
  output.render(scene, camera)
  assert.deepEqual(output.pixel(8, 8), [0, 0, 255, 255])
  assert.equal(draws, 1)
  // Tint change must invalidate the static cache.
  mat.color.set('#00ff00')
  output.render(scene, camera)
  assert.deepEqual(output.pixel(8, 8), [0, 255, 0, 255])
  assert.equal(draws, 2)
  camera.position.x = 0.1
  output.render(scene, camera)
  assert.equal(draws, 3)
  camera.fov = 43
  camera.updateProjectionMatrix()
  output.render(scene, camera)
  output.render(scene, camera)
  assert.equal(draws, 4)
  output.resize(16, 20)
  output.render(scene, camera)
  assert.equal(draws, 5)
})

test('batchStatic merges matching static sibling meshes and keeps mirrored meshes intact', () => {
  const root = new THREE.Group()
  const mat = paint('#ff8800')
  const g = new THREE.BoxGeometry(2, 2, 2)
  part(root, g, mat, [-5, 0, 0])
  part(root, g, mat, [5, 0, 0])
  const mirrored = part(root, g, mat, [0, 5, 0])
  mirrored.scale.x = -1
  batchStatic(root)
  assert.equal(root.children.length, 2)
  assert.ok(root.children.includes(mirrored))
  const merged = root.children.find(c => c !== mirrored) as THREE.Mesh
  assert.equal(merged.material, mat)
  assert.equal(merged.layers.mask, mirrored.layers.mask)
})

test('a new map replaces the software sky and deck even with the same camera and mesh count', t => {
  const output = surface(t)
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20)
  camera.position.z = 3
  output.resize(8, 8)
  for (const channel of [0, 2]) {
    const sky = new Uint8ClampedArray(8 * 8 * 4)
    for (let i = 0; i < sky.length; i += 4) {
      sky[i + channel] = 255
      sky[i + 3] = 255
    }
    scene.background = new THREE.Texture({ width: 8, height: 8, data: sky } as ImageData)
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ color: channel ? 'white' : 'black' }))
    deck.userData.staticBackdrop = true
    scene.clear().add(deck)
    output.render(scene, camera)
    assert.deepEqual(output.pixel(0, 0), [...sky.slice(0, 4)])
    assert.deepEqual(output.pixel(4, 4), channel ? [255, 255, 255, 255] : [0, 0, 0, 255])
  }
})
