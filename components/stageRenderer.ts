import * as THREE from 'three'
import { INK } from './normArt.ts'
import { canvas3d } from './canvas3d.ts'

type StageMode = 'game' | 'preview' | 'cover'

/** Cap the number of shaded pixels as well as density, including on large tablets. */
export function stageSize(
  width: number, height: number, dpr: number,
  compact: boolean, solo: boolean, software: boolean, mode: StageMode = 'game',
) {
  let budget: number, density: number
  if (mode === 'cover') {
    // Norm is the only model on the cover. Spend the extra pixels on the
    // face and its ink even on standard-density laptop screens.
    budget = software ? 200_000 : compact ? 500_000 : 1_600_000
    density = software ? 2 : THREE.MathUtils.clamp(dpr, 1.35, 2.25)
  } else if (mode === 'preview') {
    // Supersample the software silhouettes too, within a tighter memory budget.
    budget = software ? (compact ? 380_000 : 900_000) : compact ? 950_000 : 3_000_000
    density = software ? 1.5 : Math.min(dpr, compact ? 1.75 : 2)
  } else if (software) {
    budget = solo ? 120_000 : compact ? 115_000 : 260_000
    density = solo ? 2 : Math.min(dpr, compact ? 0.72 : 1)
  } else {
    budget = compact ? (solo ? 260_000 : 380_000) : 1_900_000
    density = compact ? (solo ? 2 : Math.min(dpr, 1)) : Math.min(dpr, 2)
  }
  const ratio = Math.min(density, Math.sqrt(budget / (width * height)))
  return { w: Math.max(1, Math.round(width * ratio)), h: Math.max(1, Math.round(height * ratio)) }
}

/** Smooth the ink on phones too, retrying without MSAA on constrained devices. */
function webgl(compact: boolean, alpha: boolean) {
  for (const antialias of [true, false]) {
    const canvas = document.createElement('canvas')
    let context: WebGL2RenderingContext | null = null
    try {
      context = canvas.getContext('webgl2', {
        alpha,
        antialias,
        stencil: false,
        preserveDrawingBuffer: false,
        failIfMajorPerformanceCaveat: true,
        powerPreference: compact ? 'low-power' : 'default',
      })
      if (!context) continue
      return new THREE.WebGLRenderer({ canvas, context, alpha, antialias })
    } catch {
      context?.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
  return null
}

export function stageRenderer(
  compact: boolean, solo: boolean, software: boolean, onFailure: () => void,
  mode: StageMode = 'game',
) {
  // The rooftop paints an opaque sky behind the scene, so skipping canvas alpha
  // avoids blending the full WebGL buffer against the page on every frame.
  const gl = software ? null : webgl(compact, solo)
  const cpu = gl ? null : canvas3d()
  const canvas = gl?.domElement ?? cpu!.canvas
  canvas.setAttribute('aria-hidden', 'true')
  canvas.dataset.renderer = gl ? 'webgl' : 'canvas'
  // A driver can accept context creation but lose it on the first large
  // allocation, or fail to compile a shader. Switch once to software.
  if (gl) {
    gl.debug.onShaderError = onFailure
    canvas.addEventListener('webglcontextlost', onFailure)
  }

  // Ink only the silhouettes on layer 1. Expanding in view space keeps the
  // contour even around flattened shapes like the tie, ears and hair.
  const ink = gl && new THREE.ShaderMaterial({
    uniforms: { ink: { value: new THREE.Color(INK) }, width: { value: solo ? 2.05 : 2.5 } },
    vertexShader: `
      uniform float width;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        p.xy += normalize(normalMatrix * normal).xy * width;
        p.z -= width * 2.62;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.);
        #include <colorspace_fragment>
      }`,
  })

  let lastW = 0, lastH = 0
  function resize(width: number, height: number) {
    // Set both dimensions together to avoid allocating an intermediate
    // full-size back buffer on every orientation change.
    const { w, h } = stageSize(width, height, devicePixelRatio, compact, solo, !!cpu, mode)
    if (w === lastW && h === lastH) return
    lastW = w
    lastH = h
    if (gl) gl.setSize(w, h, false)
    else cpu!.resize(w, h)
  }

  function render(scene: THREE.Scene, camera: THREE.Camera) {
    if (!gl) return cpu!.render(scene, camera)
    gl.render(scene, camera)
    // Keep the color and depth buffers while tracing the silhouette.
    const background = scene.background
    const autoUpdate = scene.matrixWorldAutoUpdate
    scene.background = null
    // The ink pass uses exactly the same transforms as the fill pass.
    scene.matrixWorldAutoUpdate = false
    gl.autoClear = false
    scene.overrideMaterial = ink
    camera.layers.set(1)
    try {
      gl.render(scene, camera)
    } finally {
      camera.layers.set(0)
      scene.overrideMaterial = null
      scene.background = background
      scene.matrixWorldAutoUpdate = autoUpdate
      gl.autoClear = true
    }
  }

  function dispose() {
    canvas.removeEventListener('webglcontextlost', onFailure)
    ink?.dispose()
    gl?.dispose()
    if (gl && !gl.getContext().isContextLost()) gl.forceContextLoss()
    canvas.remove()
    canvas.width = canvas.height = 0
  }

  return { canvas, software: !!cpu, resize, render, dispose }
}
