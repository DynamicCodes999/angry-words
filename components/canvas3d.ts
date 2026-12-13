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
  const transparent: THREE.Mesh[] = []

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
    const depthWrite = material.depthWrite
    const hasVertexAlpha = color?.itemSize === 4
    const opaque = material.opacity >= 1 && !hasVertexAlpha
    view.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld)
    normal.getNormalMatrix(view)
    const mirrored = view.determinant() < 0
    tint.copy(material.color).convertLinearToSRGB()
    const tr = tint.r, tg = tint.g, tb = tint.b
    const tr255 = 255 * tr, tg255 = 255 * tg, tb255 = 255 * tb
    const texW = texture ? texture.width : 0
    const texH = texture ? texture.height : 0
    const texMaxX = texW - 1
    const texMaxY = texH - 1
    const texData = texture?.data
    const matOpacity = material.opacity
    if (vertices.length < position.count * stride) vertices = new Float32Array(position.count * stride)
    const v = vertices
    const halfW = width * 0.5, halfH = height * 0.5
    for (let i = 0, j = 0; i < position.count; i++, j += stride) {
      point.fromBufferAttribute(position, i).applyMatrix4(view)
      const invZ = -1 / point.z
      v[j + 2] = invZ
      point.applyMatrix4(camera.projectionMatrix)
      v[j] = (point.x + 1) * halfW - 0.5
      v[j + 1] = (1 - point.y) * halfH - 0.5
      if (texture) {
        v[j + 3] = (uv.getX(i) + offset) * texW * invZ
        v[j + 4] = (1 - uv.getY(i)) * texH * invZ
      }
      const sun = lit ? point.fromBufferAttribute(normals, i).applyNormalMatrix(normal).dot(light) : 0
      const shade = lit ? 0.84 + 0.19 * Math.max(0, sun) + 0.13 * sun : 1
      v[j + 5] = color ? shade * Math.sqrt(color.getY(i)) : shade
      v[j + 6] = hasVertexAlpha ? color.getW(i) : 1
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
      const invArea = 1 / area
      const dux = (by - cy) * invArea, duy = (cx - bx) * invArea
      const dhx = (cy - ay) * invArea, dhy = (ax - cx) * invArea
      const va2 = v[a + 2], vb2 = v[b + 2], vc2 = v[c + 2]
      const va5 = v[a + 5], vb5 = v[b + 5], vc5 = v[c + 5]
      let rowU = ((by - cy) * (left - cx) + (cx - bx) * (top - cy)) * invArea
      let rowH = ((cy - ay) * (left - cx) + (ax - cx) * (top - cy)) * invArea
      if (opaque && !texData) {
        for (let y = top; y <= bottom; y++, rowU += duy, rowH += dhy) {
          let u = rowU, h = rowH, pixel = y * width + left
          for (let x = left; x <= right; x++, u += dux, h += dhx, pixel++) {
            const k = 1 - u - h
            if (u < -1e-6 || h < -1e-6 || k < -1e-6) continue
            const d = u * va2 + h * vb2 + k * vc2
            if (d < depth[pixel]) continue
            if (depthWrite) {
              depth[pixel] = d
              outlined[pixel] = edge
            }
            const shade = u * va5 + h * vb5 + k * vc5
            const p = pixel * 4
            dest[p] = tr255 * shade
            dest[p + 1] = tg255 * shade
            dest[p + 2] = tb255 * shade
            dest[p + 3] = 255
          }
        }
      } else if (opaque && texData) {
        const va3 = v[a + 3], vb3 = v[b + 3], vc3 = v[c + 3]
        const va4 = v[a + 4], vb4 = v[b + 4], vc4 = v[c + 4]
        for (let y = top; y <= bottom; y++, rowU += duy, rowH += dhy) {
          let u = rowU, h = rowH, pixel = y * width + left
          for (let x = left; x <= right; x++, u += dux, h += dhx, pixel++) {
            const k = 1 - u - h
            if (u < -1e-6 || h < -1e-6 || k < -1e-6) continue
            const d = u * va2 + h * vb2 + k * vc2
            if (d < depth[pixel]) continue
            if (depthWrite) {
              depth[pixel] = d
              outlined[pixel] = edge
            }
            const invD = 1 / d
            const s = (u * va3 + h * vb3 + k * vc3) * invD
            const t = (u * va4 + h * vb4 + k * vc4) * invD
            const tx = s <= 0 ? 0 : s >= texMaxX ? texMaxX : s | 0
            const ty = t <= 0 ? 0 : t >= texMaxY ? texMaxY : t | 0
            const texel = (ty * texW + tx) * 4
            const shade = u * va5 + h * vb5 + k * vc5
            const p = pixel * 4
            dest[p] = texData[texel] * tr * shade
            dest[p + 1] = texData[texel + 1] * tg * shade
            dest[p + 2] = texData[texel + 2] * tb * shade
            dest[p + 3] = 255
          }
        }
      } else {
        const va3 = v[a + 3], vb3 = v[b + 3], vc3 = v[c + 3]
        const va4 = v[a + 4], vb4 = v[b + 4], vc4 = v[c + 4]
        const va6 = v[a + 6], vb6 = v[b + 6], vc6 = v[c + 6]
        for (let y = top; y <= bottom; y++, rowU += duy, rowH += dhy) {
          let u = rowU, h = rowH, pixel = y * width + left
          for (let x = left; x <= right; x++, u += dux, h += dhx, pixel++) {
            const k = 1 - u - h
            if (u < -1e-6 || h < -1e-6 || k < -1e-6) continue
            const d = u * va2 + h * vb2 + k * vc2
            if (d < depth[pixel]) continue
            if (depthWrite) {
              depth[pixel] = d
              outlined[pixel] = edge
            }
            let r = 255, g = 255, blue = 255
            if (texData) {
              const invD = 1 / d
              const s = (u * va3 + h * vb3 + k * vc3) * invD
              const t = (u * va4 + h * vb4 + k * vc4) * invD
              const tx = s <= 0 ? 0 : s >= texMaxX ? texMaxX : s | 0
              const ty = t <= 0 ? 0 : t >= texMaxY ? texMaxY : t | 0
              const texel = (ty * texW + tx) * 4
              r = texData[texel]
              g = texData[texel + 1]
              blue = texData[texel + 2]
            }
            const alpha = matOpacity * (u * va6 + h * vb6 + k * vc6)
            const p = pixel * 4, behind = dest[p + 3] * (1 / 255) * (1 - alpha)
            const opacity = alpha + behind
            if (!opacity) continue
            const invOpacity = 1 / opacity
            const shade = (u * va5 + h * vb5 + k * vc5) * alpha
            dest[p] = (r * tr * shade + dest[p] * behind) * invOpacity
            dest[p + 1] = (g * tg * shade + dest[p + 1] * behind) * invOpacity
            dest[p + 2] = (blue * tb * shade + dest[p + 2] * behind) * invOpacity
            dest[p + 3] = opacity * 255
          }
        }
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
    transparent.length = 0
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
