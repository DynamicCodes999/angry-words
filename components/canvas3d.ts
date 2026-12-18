import * as THREE from 'three'

/**
 * Small software path for the game's opaque meshes when WebGL2 is unavailable.
 * Project the same animated joints, face textures and camera into a bounded
 * depth buffer. Static rooftop pieces are cached so each frame only rasterizes
 * moving characters and effects.
 */
type Surface = THREE.MeshLambertMaterial | THREE.MeshBasicMaterial
const stride = 7 // screen x,y, reciprocal depth, texture u,v, brightness, alpha

export function canvas3d() {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('Canvas unavailable')
  const ctx = context
  const view = new THREE.Matrix4(), normal = new THREE.Matrix3()
  const light = new THREE.Vector3(-.4, .65, .65).normalize()
  const tint = new THREE.Color()
  const textures = new WeakMap<THREE.Texture, { version: number; image: ImageData }>()
  let width = 0, height = 0
  let frame: ImageData, background: ImageData | undefined
  let backdrop: THREE.Scene['background'] = null
  let depth = new Float32Array(), outlined = new Uint8Array(), vertices = new Float32Array()
  // Cached static rooftop layer (sky + deck + rails + chimneys + baked outlines).
  let staticRgba = new Uint8ClampedArray()
  let staticDepth = new Float32Array()
  let staticOutlined = new Uint8Array()
  let staticValid = false
  let staticCount = -1
  let staticColorSig = ''
  // Matrix4 stores doubles. Rounding to float32 would invalidate the cache even
  // when a stationary camera is looking at exactly the same room.
  const staticCam = new Float64Array(32)
  const staticList: THREE.Mesh[] = []
  const dynamicOpaque: THREE.Mesh[] = []
  const transparent: THREE.Mesh[] = []

  // Screen bounds touched by dynamic meshes on the current frame.
  let dirtyLeft = 0, dirtyTop = 0, dirtyRight = -1, dirtyBottom = -1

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
    const size = w * h
    depth = new Float32Array(size)
    outlined = new Uint8Array(size)
    frame = ctx.createImageData(w, h)
    staticRgba = new Uint8ClampedArray(size * 4)
    staticDepth = new Float32Array(size)
    staticOutlined = new Uint8Array(size)
    background = undefined
    staticValid = false
  }

  function mesh(
    object: THREE.Mesh,
    camera: THREE.Camera,
    dest: Uint8ClampedArray,
    depthBuf: Float32Array,
    outlineBuf: Uint8Array,
    trackDirty: boolean,
  ) {
    const geometry = object.geometry
    const props = geometry.attributes
    const material = object.material as Surface
    if (!material.visible || material.opacity <= 0) return
    const { position, normal: normals, uv, color } = props

    view.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld)
    const ve = view.elements
    const pe = camera.projectionMatrix.elements

    // Fast bounding-sphere cull in view + clip space so off-screen meshes skip vertex work.
    if (!geometry.boundingSphere) geometry.computeBoundingSphere()
    const bs = geometry.boundingSphere
    if (bs && bs.radius > 0) {
      const cx = bs.center.x, cy = bs.center.y, cz = bs.center.z
      const vx = ve[0] * cx + ve[4] * cy + ve[8] * cz + ve[12]
      const vy = ve[1] * cx + ve[5] * cy + ve[9] * cz + ve[13]
      const vz = ve[2] * cx + ve[6] * cy + ve[10] * cz + ve[14]
      const sx = Math.hypot(ve[0], ve[1], ve[2])
      const sy = Math.hypot(ve[4], ve[5], ve[6])
      const sz = Math.hypot(ve[8], ve[9], ve[10])
      const r = bs.radius * Math.max(sx, sy, sz)
      if (vz - r > 0) return // Completely behind camera.
      const clipW = pe[3] * vx + pe[7] * vy + pe[11] * vz + pe[15]
      if (vz + r < 0 && clipW > 0) {
        const invW = 1 / clipW
        const ndcX = (pe[0] * vx + pe[4] * vy + pe[8] * vz + pe[12]) * invW
        const ndcY = (pe[1] * vx + pe[5] * vy + pe[9] * vz + pe[13]) * invW
        const rx = r * Math.abs(pe[0]) * invW
        const ry = r * Math.abs(pe[5]) * invW
        if (ndcX + rx < -1.05 || ndcX - rx > 1.05 || ndcY + ry < -1.05 || ndcY - ry > 1.05) return
      }
    }

    const texture = material.map && pixels(material.map)
    const offset = material.map?.offset.x ?? 0
    const lit = material instanceof THREE.MeshLambertMaterial && !!normals
    const edge = material.userData.outline ? 1 : 0
    const depthWrite = material.depthWrite
    const hasVertexAlpha = color?.itemSize === 4
    const opaque = material.opacity >= 1 && !hasVertexAlpha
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

    let n0 = 0, n1 = 0, n2 = 0, n3 = 0, n4 = 0, n5 = 0, n6 = 0, n7 = 0, n8 = 0
    const ldx = light.x, ldy = light.y, ldz = light.z
    if (lit) {
      normal.getNormalMatrix(view)
      const ne = normal.elements
      n0 = ne[0]; n1 = ne[1]; n2 = ne[2]
      n3 = ne[3]; n4 = ne[4]; n5 = ne[5]
      n6 = ne[6]; n7 = ne[7]; n8 = ne[8]
    }

    const vertCount = position.count
    if (vertices.length < vertCount * stride) vertices = new Float32Array(vertCount * stride)
    const v = vertices
    const halfW = width * 0.5, halfH = height * 0.5
    const posArr = position.array
    const normArr = lit ? normals.array : null
    const uvArr = texture && uv ? uv.array : null
    const colArr = color ? color.array : null
    const colStride = color ? color.itemSize : 0

    const v0 = ve[0], v1 = ve[1], v2 = ve[2], v4 = ve[4], v5 = ve[5], v6 = ve[6]
    const v8 = ve[8], v9 = ve[9], v10 = ve[10], v12 = ve[12], v13 = ve[13], v14 = ve[14]
    const p0 = pe[0], p5 = pe[5], p8 = pe[8], p9 = pe[9], p11 = pe[11], p12 = pe[12], p13 = pe[13], p15 = pe[15]

    for (let i = 0, j = 0, p3 = 0, u2 = 0, cIdx = 0; i < vertCount; i++, j += stride, p3 += 3, u2 += 2, cIdx += colStride) {
      const px = posArr[p3], py = posArr[p3 + 1], pz = posArr[p3 + 2]
      const vx = v0 * px + v4 * py + v8 * pz + v12
      const vy = v1 * px + v5 * py + v9 * pz + v13
      const vz = v2 * px + v6 * py + v10 * pz + v14
      const invZ = vz < -1e-4 ? -1 / vz : 0
      v[j + 2] = invZ
      const cw = p11 * vz + p15
      const invW = cw !== 0 ? 1 / cw : 0
      const nx = (p0 * vx + p8 * vz + p12) * invW
      const ny = (p5 * vy + p9 * vz + p13) * invW
      v[j] = (nx + 1) * halfW - 0.5
      v[j + 1] = (1 - ny) * halfH - 0.5
      if (uvArr) {
        v[j + 3] = (uvArr[u2] + offset) * texW * invZ
        v[j + 4] = (1 - uvArr[u2 + 1]) * texH * invZ
      }
      if (normArr) {
        const nx0 = normArr[p3], ny0 = normArr[p3 + 1], nz0 = normArr[p3 + 2]
        const tnx = n0 * nx0 + n3 * ny0 + n6 * nz0
        const tny = n1 * nx0 + n4 * ny0 + n7 * nz0
        const tnz = n2 * nx0 + n5 * ny0 + n8 * nz0
        const nLen = Math.hypot(tnx, tny, tnz)
        const sun = nLen > 0 ? (tnx * ldx + tny * ldy + tnz * ldz) / nLen : 0
        const shade = 0.84 + 0.19 * (sun > 0 ? sun : 0) + 0.13 * sun
        v[j + 5] = colArr ? shade * Math.sqrt(colArr[cIdx + 1]) : shade
      } else {
        v[j + 5] = colArr ? Math.sqrt(colArr[cIdx + 1]) : 1
      }
      v[j + 6] = hasVertexAlpha ? colArr![cIdx + 3] : 1
    }

    const index = geometry.index?.array
    const count = index?.length ?? vertCount
    const maxW = width - 1, maxH = height - 1
    // Pixel centers inside a triangle have three nonnegative barycentric
    // weights. Interpolate inverse depth to keep the rooftop in perspective.
    for (let i = 0; i < count; i += 3) {
      const a = (index ? index[i] : i) * stride
      const b = (index ? index[i + 1] : i + 1) * stride
      const c = (index ? index[i + 2] : i + 2) * stride
      const va2 = v[a + 2], vb2 = v[b + 2], vc2 = v[c + 2]
      if (va2 <= 0 || vb2 <= 0 || vc2 <= 0) continue
      const ax = v[a], ay = v[a + 1], bx = v[b], by = v[b + 1], cx = v[c], cy = v[c + 1]
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      if (mirrored ? area <= 0 : area >= 0) continue
      const minX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx)
      const maxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx)
      const minY = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy)
      const maxY = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy)
      const left = minX > 0 ? Math.ceil(minX) : 0
      const right = maxX < maxW ? Math.floor(maxX) : maxW
      const top = minY > 0 ? Math.ceil(minY) : 0
      const bottom = maxY < maxH ? Math.floor(maxY) : maxH
      if (left > right || top > bottom) continue
      if (trackDirty) {
        if (left < dirtyLeft) dirtyLeft = left
        if (right > dirtyRight) dirtyRight = right
        if (top < dirtyTop) dirtyTop = top
        if (bottom > dirtyBottom) dirtyBottom = bottom
      }
      const invArea = 1 / area
      const dux = (by - cy) * invArea, duy = (cx - bx) * invArea
      const dhx = (cy - ay) * invArea, dhy = (ax - cx) * invArea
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
            if (d < depthBuf[pixel]) continue
            if (depthWrite) {
              depthBuf[pixel] = d
              outlineBuf[pixel] = edge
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
            if (d < depthBuf[pixel]) continue
            if (depthWrite) {
              depthBuf[pixel] = d
              outlineBuf[pixel] = edge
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
            if (d < depthBuf[pixel]) continue
            if (depthWrite) {
              depthBuf[pixel] = d
              outlineBuf[pixel] = edge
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

  function traceOutlines(
    rgba: Uint8ClampedArray,
    depthBuf: Float32Array,
    outlineBuf: Uint8Array,
    left: number,
    top: number,
    right: number,
    bottom: number,
  ) {
    const x0 = Math.max(1, left - 1)
    const x1 = Math.min(width - 2, right + 1)
    const y0 = Math.max(1, top - 1)
    const y1 = Math.min(height - 2, bottom + 1)
    if (x0 > x1 || y0 > y1) return
    for (let y = y0; y <= y1; y++) {
      let p = y * width + x0
      for (let x = x0; x <= x1; x++, p++) {
        if (!outlineBuf[p]) continue
        const dp = depthBuf[p]
        let dz = depthBuf[p - 1]
        if (depthBuf[p + 1] < dz) dz = depthBuf[p + 1]
        if (depthBuf[p - width] < dz) dz = depthBuf[p - width]
        if (depthBuf[p + width] < dz) dz = depthBuf[p + width]
        if (dp - dz < 12 * dp * dz) continue
        const idx = p * 4
        rgba[idx] = 36
        rgba[idx + 1] = 27
        rgba[idx + 2] = 24
      }
    }
  }

  function cameraMatches(camera: THREE.Camera) {
    const inv = camera.matrixWorldInverse.elements
    const proj = camera.projectionMatrix.elements
    for (let i = 0; i < 16; i++) {
      if (staticCam[i] !== inv[i] || staticCam[16 + i] !== proj[i]) return false
    }
    return true
  }

  function recordCamera(camera: THREE.Camera) {
    staticCam.set(camera.matrixWorldInverse.elements, 0)
    staticCam.set(camera.projectionMatrix.elements, 16)
  }

  function render(scene: THREE.Scene, camera: THREE.Camera) {
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    const sky = scene.background
    // A map change can leave the frame size, camera and number of static meshes unchanged.
    if (sky !== backdrop) {
      backdrop = sky
      background = undefined
      staticValid = false
    }
    if (!background && sky instanceof THREE.Texture) {
      const image = sky.image as HTMLCanvasElement
      ctx.drawImage(image, image.width * sky.offset.x, image.height * (1 - sky.repeat.y - sky.offset.y),
        image.width * sky.repeat.x, image.height * sky.repeat.y, 0, 0, width, height)
      background = ctx.getImageData(0, 0, width, height)
      staticValid = false
    }

    staticList.length = 0
    dynamicOpaque.length = 0
    transparent.length = 0
    let colorSig = ''
    scene.traverseVisible(object => {
      if (!(object instanceof THREE.Mesh)) return
      if (object.material.transparent) transparent.push(object)
      else if (object.userData.staticBackdrop) {
        staticList.push(object)
        if (object.userData.staticTint) {
          const c = (object.material as Surface).color
          colorSig += `${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)};`
        }
      } else dynamicOpaque.push(object)
    })

    if (staticList.length > 0) {
      if (!staticValid || staticCount !== staticList.length || staticColorSig !== colorSig || !cameraMatches(camera)) {
        if (background) staticRgba.set(background.data)
        else staticRgba.fill(0)
        staticDepth.fill(0)
        staticOutlined.fill(0)
        for (const object of staticList) mesh(object, camera, staticRgba, staticDepth, staticOutlined, false)
        traceOutlines(staticRgba, staticDepth, staticOutlined, 1, 1, width - 2, height - 2)
        recordCamera(camera)
        staticCount = staticList.length
        staticColorSig = colorSig
        staticValid = true
      }
      frame.data.set(staticRgba)
      depth.set(staticDepth)
      outlined.set(staticOutlined)
    } else {
      if (background) frame.data.set(background.data)
      else frame.data.fill(0)
      depth.fill(0)
      outlined.fill(0)
    }

    dirtyLeft = width
    dirtyTop = height
    dirtyRight = -1
    dirtyBottom = -1
    for (const object of dynamicOpaque) mesh(object, camera, frame.data, depth, outlined, true)
    for (const object of transparent) mesh(object, camera, frame.data, depth, outlined, true)

    // Trace the near side of a silhouette only inside the region touched by dynamic meshes.
    if (dirtyLeft <= dirtyRight && dirtyTop <= dirtyBottom) {
      traceOutlines(frame.data, depth, outlined, dirtyLeft, dirtyTop, dirtyRight, dirtyBottom)
    }
    ctx.putImageData(frame, 0, 0)
  }
  return { canvas, resize, render }
}
