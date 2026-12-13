import * as THREE from 'three'

/**
 * Small software path for the game's opaque meshes when WebGL2 is unavailable.
 * Project the same animated joints, face textures and camera into a bounded
 * depth buffer. Even a browser with GPU acceleration off can spin the outfit.
 */
type Surface = THREE.MeshLambertMaterial | THREE.MeshBasicMaterial
const stride = 7 // screen x,y, reciprocal depth, texture u,v, brightness, alpha

export function canvas3d() {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas unavailable')
  const ctx = context
  const view = new THREE.Matrix4(), normal = new THREE.Matrix3()
  const point = new THREE.Vector3(), light = new THREE.Vector3(-.4, .65, .65).normalize()
  const tint = new THREE.Color()
  const textures = new WeakMap<THREE.Texture, { version: number; image: ImageData }>()
  let width = 0, height = 0
  let frame: ImageData, background: ImageData | undefined
  let depth = new Float32Array(), outlined = new Uint8Array(), vertices = new Float32Array()

  // The game uses only its own local canvases and its inline SVG face.
  function pixels(map: THREE.Texture) {
    const saved = textures.get(map)
    if (saved?.version === map.version) return saved.image
    const source = map.image as HTMLCanvasElement | HTMLImageElement
    const buffer = document.createElement('canvas')
    buffer.width = source.width
    buffer.height = source.height
    const copy = buffer.getContext('2d', { willReadFrequently: true })!
    copy.drawImage(source, 0, 0)
    const image = copy.getImageData(0, 0, buffer.width, buffer.height)
    buffer.width = buffer.height = 0
    textures.set(map, { version: map.version, image })
    return image
  }

  function resize(w: number, h: number) {
    if (width === w && height === h) return
    canvas.width = width = w
    canvas.height = height = h
    depth = new Float32Array(w * h)
    outlined = new Uint8Array(w * h)
    frame = ctx.createImageData(w, h)
    background = undefined
  }

  function mesh(object: THREE.Mesh, camera: THREE.Camera) {
    const props = object.geometry.attributes
    const material = object.material as Surface
    if (!material.visible || material.opacity <= 0) return
    const { position, normal: normals, uv, color } = props
    const texture = material.map && pixels(material.map)
    const offset = material.map?.offset.x ?? 0
    const lit = material instanceof THREE.MeshLambertMaterial
    const edge = material.userData.outline ? 1 : 0
    view.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld)
    normal.getNormalMatrix(view)
    const mirrored = view.determinant() < 0
    tint.copy(material.color).convertLinearToSRGB()
    if (vertices.length < position.count * stride) vertices = new Float32Array(position.count * stride)
    const v = vertices
    for (let i = 0, j = 0; i < position.count; i++, j += stride) {
      point.fromBufferAttribute(position, i).applyMatrix4(view)
      v[j + 2] = -1 / point.z
      point.applyMatrix4(camera.projectionMatrix)
      v[j] = (point.x + 1) * width * .5 - .5
      v[j + 1] = (1 - point.y) * height * .5 - .5
      if (texture) {
        v[j + 3] = (uv.getX(i) + offset) * texture.width * v[j + 2]
        v[j + 4] = (1 - uv.getY(i)) * texture.height * v[j + 2]
      }
      const sun = lit ? point.fromBufferAttribute(normals, i).applyNormalMatrix(normal).dot(light) : 0
      const shade = lit ? .84 + .19 * Math.max(0, sun) + .13 * sun : 1
      v[j + 5] = color ? shade * Math.sqrt(color.getY(i)) : shade
      v[j + 6] = color?.itemSize === 4 ? color.getW(i) : 1
    }
    const index = object.geometry.index?.array
    const count = index?.length ?? position.count
    const dest = frame.data
    // Pixel centers inside a triangle have three nonnegative barycentric
    // weights. Interpolate inverse depth to keep the rooftop in perspective.
    for (let i = 0; i < count; i += 3) {
      const a = (index ? index[i] : i) * stride
      const b = (index ? index[i + 1] : i + 1) * stride
      const c = (index ? index[i + 2] : i + 2) * stride
      const ax = v[a], ay = v[a + 1], bx = v[b], by = v[b + 1], cx = v[c], cy = v[c + 1]
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (mirrored ? area <= 0 : area >= 0) continue
      const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx)))
      const right = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx)))
      const top = Math.max(0, Math.ceil(Math.min(ay, by, cy)))
      const bottom = Math.min(height - 1, Math.floor(Math.max(ay, by, cy)))
      if (left > right || top > bottom) continue
      for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / area
        const h = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / area
        const k = 1 - u - h
        if (u < -1e-6 || h < -1e-6 || k < -1e-6) continue
        const pixel = y * width + x
        const d = u * v[a + 2] + h * v[b + 2] + k * v[c + 2]
        if (d < depth[pixel]) continue
        if (material.depthWrite) {
          depth[pixel] = d
          outlined[pixel] = edge
        }
        let r = 255, g = 255, blue = 255
        if (texture) {
          const s = (u * v[a + 3] + h * v[b + 3] + k * v[c + 3]) / d
          const t = (u * v[a + 4] + h * v[b + 4] + k * v[c + 4]) / d
          const texel = (Math.min(texture.height - 1, t | 0) * texture.width + Math.min(texture.width - 1, s | 0)) * 4
          r = texture.data[texel]
          g = texture.data[texel + 1]
          blue = texture.data[texel + 2]
        }
        const alpha = material.opacity * (u * v[a + 6] + h * v[b + 6] + k * v[c + 6])
        const p = pixel * 4, behind = dest[p + 3] / 255 * (1 - alpha)
        const opacity = alpha + behind
        if (!opacity) continue
        const shade = (u * v[a + 5] + h * v[b + 5] + k * v[c + 5]) * alpha
        dest[p] = (r * tint.r * shade + dest[p] * behind) / opacity
        dest[p + 1] = (g * tint.g * shade + dest[p + 1] * behind) / opacity
        dest[p + 2] = (blue * tint.b * shade + dest[p + 2] * behind) / opacity
        dest[p + 3] = opacity * 255
      }
    }
  }

  function render(scene: THREE.Scene, camera: THREE.Camera) {
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    const sky = scene.background
    if (!background && sky instanceof THREE.Texture) {
      const image = sky.image as HTMLCanvasElement
      ctx.drawImage(image, image.width * sky.offset.x, image.height * (1 - sky.repeat.y - sky.offset.y),
        image.width * sky.repeat.x, image.height * sky.repeat.y, 0, 0, width, height)
      background = ctx.getImageData(0, 0, width, height)
    }
    if (background) frame.data.set(background.data)
    else frame.data.fill(0)
    depth.fill(0)
    outlined.fill(0)
    const transparent: THREE.Mesh[] = []
    scene.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh)) return
      if (object.material.transparent) transparent.push(object)
      else mesh(object, camera)
    })
    for (const object of transparent) mesh(object, camera)

    // Trace the near side of a silhouette, without a second geometry pass.
    const rgba = frame.data
    for (let p = width + 1; p < depth.length - width - 1; p++) {
      if (!outlined[p]) continue
      const dz = Math.min(depth[p - 1], depth[p + 1], depth[p - width], depth[p + width])
      if (depth[p] - dz < 12 * depth[p] * dz) continue
      rgba[p * 4] = 36
      rgba[p * 4 + 1] = 27
      rgba[p * 4 + 2] = 24
    }
    ctx.putImageData(frame, 0, 0)
  }
  return { canvas, resize, render }
}
