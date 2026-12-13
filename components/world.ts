import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import type { Look, PartyPlayer, PartyView } from '@/lib/types'
import { INK } from './normArt'
import { hop } from './hop'
import { buildNorm } from './normModel'
import { tableEffects } from './tableEffects'
import { buildPlayer } from './playerModel'
import type { Outfit } from '@/lib/outfit'
import { rooftop, seatAt } from './rooftop'
import { disposeModel, part } from './sculpt'

export type Cue = { rage: number; look?: Look; says?: string; view?: PartyView; me?: string; outfit?: Outfit; angle?: number }
export type World = { show: (cue: Cue) => void; dispose: () => void }

function label(parent: THREE.Group, className: string) {
  const element = document.createElement('div')
  element.className = className
  const tag = new CSS2DObject(element)
  tag.center.set(0.5, 1)
  parent.add(tag)
  return tag
}

function sameOutfit(a: Outfit, b: Outfit) {
  return a.shirt === b.shirt && a.style === b.style && a.tone === b.tone && (a.reward ?? 0) === (b.reward ?? 0)
}

function figure(scene: THREE.Scene, index: number, outfit: Outfit) {
  const model = buildPlayer(scene, index, outfit)
  const tag = label(model.root, 'tag')
  return { ...model, index, outfit, tag, home: new THREE.Vector3() }
}

type Figure = ReturnType<typeof figure>

// Turn through the short arc, including when the target crosses behind Norm.
function turn(current: number, target: number, dt: number) {
  const delta = target - current
  return current + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-12 * dt))
}

function dress(model: Figure, player: PartyPlayer, view: PartyView, me: string, t: number) {
  const mine = player.id === me
  const holder = player.id === view.holder
  const won = view.winner === player.id
  const tag = model.tag.element
  tag.textContent = mine ? 'You' : player.name
  tag.title = player.name
  tag.setAttribute('aria-label', [player.name, mine && 'you', holder && 'has Norm', won && 'winner', player.left ? 'left' : player.out && 'out'].filter(Boolean).join(', '))
  tag.toggleAttribute('data-me', mine)
  tag.toggleAttribute('data-holder', holder)
  tag.toggleAttribute('data-won', won)
  tag.toggleAttribute('data-out', player.out)
  model.pose(won ? 'won' : player.out ? 'out' : holder ? 'panic' : 'calm', t)
}

export function createWorld(box: HTMLElement, svg: SVGSVGElement, ready: (value: boolean) => void): World {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  // MSAA already smooths the ink at native resolution. Avoid supersampling
  // a large desktop canvas, especially when WebGL runs in software.
  renderer.setPixelRatio(THREE.MathUtils.clamp(devicePixelRatio, 1, 2))
  renderer.domElement.setAttribute('aria-hidden', 'true')
  const labels = new CSS2DRenderer()
  labels.domElement.className = 'labels'
  const solo = box.parentElement?.hasAttribute('data-solo')
  const sightline = box.closest('.arena')?.querySelector<HTMLElement>('.sightline')
  const quip = sightline?.querySelector<HTMLElement>('.quip')
  const crown = new THREE.Vector3()
  let voice: { center: number; top: number; limit: number; height: number; ceiling: number } | undefined
  const preview = box.parentElement?.hasAttribute('data-preview')
  // Ink only the silhouettes on layer 1. Expanding in view space keeps the
  // contour even around flattened shapes like the tie, ears and hair.
  const ink = new THREE.ShaderMaterial({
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
  const scene = new THREE.Scene()
  const camera = solo ? new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000) : new THREE.PerspectiveCamera(34, 1, 8, 4500)
  const key = new THREE.DirectionalLight(0xfff6ed, 2.25)
  key.position.set(-4, 7, 7)
  const rim = new THREE.DirectionalLight(0xffda95, 2.3)
  rim.position.set(3, 4, -6)
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xffdfda, 1.83), key, rim)
  const norm = buildNorm(scene)
  norm.root.visible = !preview
  let sample: ReturnType<typeof buildPlayer> | undefined
  const roof = solo ? null : rooftop(scene)
  const effects = solo ? null : tableEffects(scene)
  let spin = 0
  const figures = new Map<string, Figure>()
  const sparks = Array.from({ length: 18 }, (_, i) => {
    const bit = part(scene, new THREE.OctahedronGeometry(6), ['#f4531c', '#ffcc31', INK][i % 3])
    bit.visible = false
    return { bit, velocity: new THREE.Vector3(), born: -9 }
  })
  box.append(renderer.domElement, labels.domElement)
  let cue: Cue = { rage: 0 }
  let tilt = 0, width = 0, height = 0
  let last = 0, frame = 0
  let visible = true, dirty = true, loaded = false, disposed = false, shown = false
  let resizing = false
  let targetAngle = 0, targetPitch = 0, pitch = 0
  const from = new THREE.Vector3(), to = new THREE.Vector3()
  let takeoff = -9, jump = 0, shakeUntil = 0
  const now = () => performance.now() / 1000

  function invalidate() {
    dirty = true
    if (!frame && visible && !disposed) frame = requestAnimationFrame(draw)
  }

  function fit() {
    width = box.clientWidth
    height = box.clientHeight
    if (!width || !height) return
    resizing = true
    const aspect = width / height
    if (camera instanceof THREE.OrthographicCamera) {
      tilt = preview ? 0.19 : 0.1
      const span = preview ? 214 : cue.rage >= 5 ? 342 : 292
      const h = Math.max(span, (preview ? 164 : 244) / aspect)
      camera.top = h / 2
      camera.bottom = -camera.top
      camera.right = h * aspect / 2
      camera.left = -camera.right
      const focus = preview ? 84 : span * 0.47
      camera.position.set(0, Math.sin(tilt) * 2000 + focus, Math.cos(tilt) * 2000)
      camera.lookAt(0, focus, 0)
    } else {
      // Keep the players in the clear space between the controls. The rest
      // of the viewport still renders the city and the foreground of the roof.
      const distance = 1150
      const count = figures.size
      const stage = box.getBoundingClientRect()
      const safe = sightline?.getBoundingClientRect() ?? stage
      const speech = quip?.offsetHeight ?? 0
      // Leave a fixed amount of sky for the balloon. In a small match Norm
      // jumps further upstage, so allow for his flames at the farthest mark.
      const upstage = count < 4 && cue.view?.status === 'playing'
      const reserve = speech ? (speech + 21) * (count === 1 ? 0.2 : 1) : 0
      const safeHeight = Math.max(1, safe.height - reserve)
      const safeWidth = Math.max(1, safe.width)
      const spanY = count >= 4 ? 613 : upstage ? 610 : 546
      const scale = Math.min(safeWidth / (count < 4 ? 838 : 972), safeHeight / spanY)
      const span = height / scale
      const centerX = safe.left - stage.left + safeWidth / 2
      const feet = count < 4 ? 331 : 345
      const centerY = safe.top - stage.top + reserve + safeHeight / 2 + (spanY / 2 - feet) * scale
      voice = quip && speech ? {
        center: centerX,
        top: safe.top - stage.top,
        limit: Math.max(0, (safeWidth - quip.offsetWidth) / 2),
        height: speech,
        // The seats on the back rail have names directly above Norm.
        ceiling: count < 3 ? Infinity : centerY - (count === 3 ? 173 : 214) * scale - 24,
      } : undefined
      camera.setViewOffset(width, height, width / 2 - centerX, height / 2 - centerY, width, height)
      roof?.frame(aspect)
      tilt = 0.43
      camera.aspect = aspect
      camera.fov = 2 * Math.atan(span / (2 * distance)) * 180 / Math.PI
      camera.position.set(0, Math.sin(tilt) * distance + 96, Math.cos(tilt) * distance)
      camera.lookAt(0, 96, 0)
      norm.root.scale.setScalar(count < 4 ? 1.02 : 0.89)
      for (const [id, model] of figures) {
        const own = id === cue.me
        const far = model.home.z < -100
        const scale = own ? 1.26 : count < 4 ? 1.37 : count < 6 ? 1.13 : 0.98
        model.root.scale.setScalar(scale)
        model.tag.center.set(0.5, far || own ? 1 : 0)
        model.tag.position.set(0, own ? 20 : far ? (cue.view?.winner === id ? 217 : 175) : -3, 0)
        const max = own ? 92 : count < 4 ? 220 : count < 6 ? 162 : 135
        model.tag.element.style.maxWidth = own ? 'none' : Math.floor(max * height / span) + 'px'
      }
    }
    camera.updateProjectionMatrix()
    invalidate()
  }

  function explode(size: number) {
    if (reduce.matches) return
    const at = norm.head.getWorldPosition(new THREE.Vector3())
    for (const spark of sparks) {
      spark.bit.position.copy(at)
      spark.velocity.set((Math.random() - 0.5) * 700, 175 + Math.random() * 250, (Math.random() - 0.5) * 500).multiplyScalar(size)
      spark.born = now()
    }
    shakeUntil = now() + 0.55 * size
  }

  function show(next: Cue) {
    const { view, me } = next
    const prev = cue
    cue = next
    invalidate()
    const outfit = next.outfit
    const previous = prev.outfit
    if (outfit) {
      if (!sample || !previous || !sameOutfit(outfit, previous)) {
        const angle = sample?.root.rotation.y ?? 0.18
        if (sample) {
          scene.remove(sample.root)
          disposeModel(sample.root)
        }
        sample = buildPlayer(scene, 0, outfit)
        sample.root.rotation.y = angle
        sample.pose('calm', now())
      }
      if (preview) {
        loaded = true
        if (!width) fit()
        return
      }
    }
    norm.pose(next.rage, next.look ?? 'mad', svg, () => {
      if (disposed) return
      loaded = true
      invalidate()
    })
    const players = view?.players ?? []
    const mine = Math.max(0, players.findIndex((p) => p.id === me))
    for (const [id, model] of figures) {
      const current = players[model.index]
      if (current?.id === id && sameOutfit(current.outfit, model.outfit)) continue
      model.tag.element.remove()
      scene.remove(model.root)
      disposeModel(model.root)
      figures.delete(id)
    }
    if (view && me) players.forEach((player, index) => {
      const home = seatAt((index - mine + players.length) % players.length, players.length)
      if (player.id === me && (player.out || view.winner === me)) home.z -= 46
      let model = figures.get(player.id)
      if (!model) {
        model = figure(scene, index, player.outfit)
        model.root.position.copy(home)
        if (player.id === me) model.root.rotation.y = Math.PI - 0.27
        figures.set(player.id, model)
      }
      model.home.copy(home)
      dress(model, player, view, me, now())
    })
    if (!width || view?.status !== prev.view?.status || view?.winner !== prev.view?.winner || view?.players.some((p, i) => {
      const old = prev.view?.players[i]
      return !old || p.id !== old.id || !sameOutfit(old.outfit, p.outfit)
    }) || prev.view?.players.length !== view?.players.length || (!view && next.rage !== prev.rage)) fit()

    const target = view?.holder
    const seat = target && figures.get(target)
    // Offset Norm from the sightline to the seat directly opposite us.
    const spot = new THREE.Vector3()
    if (view) {
      spot.set(0, 0, 65)
      if (target === me) spot.set(47, 0, 158)
      else if (seat) {
        const { x, z } = seat.home
        if (players.length <= 3) spot.set(-Math.sign(x) * 28, 0, -131)
        else if (z < -200) spot.set(-Math.sign(x) * 7, 0, 186)
        else spot.set(x < 0 ? -39 : 56, 0, z < 100 ? 48 : 111)
      }
      if (view.ended || view.winner) spot.set(14, 0, 126)
    }
    const moving = spot.distanceToSquared(to) > 1
    const passed = view && view.holder && prev.view?.holder !== view.holder && view.rows.length > 0
    if (view && !prev.view) {
      // Join an existing room in place, even when arriving mid-turn.
      norm.root.position.copy(spot)
      from.copy(spot)
      to.copy(spot)
    } else if (moving || passed || (solo && next.says && next.says !== prev.says)) {
      from.copy(norm.root.position)
      to.copy(spot)
      takeoff = now()
      spin = passed && view.rows.at(-1)?.angry ? Math.sign(spot.x - from.x) || 1 : 0
      jump = solo ? 10 : spin ? 84 : passed ? 62 : 45
    }
    targetAngle = 0
    targetPitch = tilt
    if (seat) {
      const dx = seat.home.x - spot.x, dz = seat.home.z - spot.z
      targetAngle = Math.atan2(dx, dz)
      const eyes = 190 * norm.root.scale.y
      targetPitch = Math.atan2(102 * seat.root.scale.y - eyes, Math.hypot(dx, dz))
    }
    if (view?.ended?.how === 'boom' && (!prev.view?.ended || view.round !== prev.view.round)) explode(1)
    if (view?.faking && !prev.view?.faking) explode(0.55)
    if (!reduce.matches && view?.heckle && view.heckle.at !== prev.view?.heckle?.at) {
      const thrower = figures.get(view.heckle.from)
      if (thrower) {
        thrower.toss(now())
        effects?.toss(view.heckle.line, thrower.root, now())
      }
    }
    if (!reduce.matches && view?.ended?.how === 'solved' && !prev.view?.ended) {
      effects?.celebrate(norm.head.getWorldPosition(new THREE.Vector3()), now())
    }
  }

  function draw() {
    frame = 0
    if (!loaded || !width || !height || !visible || disposed || labels.domElement.hidden) return
    const t = now()
    const still = reduce.matches
    if (!still) frame = requestAnimationFrame(draw)
    // Guests on the join screen and waiting players only need idle motion.
    // Give a second tab or a live character preview time to render too.
    const idle = t - takeoff > 1 && (solo || cue.view?.status === 'lobby')
    if (!dirty && t - last < 1 / (idle ? 18 : 45)) return
    // setSize clears the canvas. Resize in the same frame as the redraw.
    if (resizing) {
      // Limit fill cost on high-density desktop displays.
      if (!solo) {
        const density = Math.min(devicePixelRatio, 2, Math.sqrt(2_600_000 / (width * height)))
        if (renderer.getPixelRatio() !== density) renderer.setPixelRatio(density)
      }
      renderer.setSize(width, height)
      labels.setSize(width, height)
      resizing = false
    }
    const updateLabels = dirty
    const dt = still || !last ? 1 : Math.min(t - last, 0.1)
    last = t
    dirty = false
    const time = still ? 0 : t
    const { progress, lift, tuck, squash, swing } = hop(t - takeoff, still ? 0 : jump)
    norm.root.position.lerpVectors(from, to, progress)
    norm.body.position.y = lift
    norm.shade.material.opacity = 0.36 - tuck * 0.22
    norm.shade.scale.set(75 - 14 * tuck, 43 - 9 * tuck, 1)
    const stretch = 1 / Math.sqrt(squash)
    norm.body.scale.set(stretch, squash + Math.sin(time * 2.5) * 0.01, stretch)
    const yaw = solo ? 0.12 + Math.sin(time * 0.72) * 0.19 : targetAngle
    norm.root.rotation.y = turn(norm.root.rotation.y, yaw, dt)
    norm.body.rotation.y = spin && progress < 1 ? spin * 2 * Math.PI * progress : 0
    norm.body.rotation.z = Math.sign(from.x - to.x) * swing * 0.23
    if (sample) {
      const yaw = cue.angle === undefined ? 0.16 + Math.sin(time * 1.5) * 0.16 : THREE.MathUtils.degToRad(cue.angle)
      sample.root.rotation.y = still ? yaw : turn(sample.root.rotation.y, yaw, dt)
      sample.animate(time, dt, tilt * Math.max(0, Math.cos(sample.root.rotation.y)))
    }
    pitch = THREE.MathUtils.damp(pitch, solo || !cue.view?.holder ? tilt : targetPitch, 12, dt)
    if (!preview) norm.animate(time, dt, pitch, tuck, swing)
    roof?.animate(time, cue.rage)
    effects?.animate(t, dt, norm.head, still)
    let seating = false
    for (const [id, model] of figures) {
      if (!model.root.position.equals(model.home)) {
        seating = true
        if (still || model.root.position.distanceToSquared(model.home) < 0.01) model.root.position.copy(model.home)
        else model.root.position.lerp(model.home, 1 - Math.exp(-dt * 9))
      }
      const own = id === cue.me
      const turnToCamera = cue.view?.winner === id || cue.view?.players[model.index].out
      const yaw = turnToCamera ? Math.atan2(-model.home.x, camera.position.z - model.home.z)
        : own ? Math.PI - 0.27 : -Math.atan2(model.home.x, 377 - model.home.z) * 0.86
      model.root.rotation.y = turn(model.root.rotation.y, yaw, dt)
      if (own) {
        // Keep the name on the left even when this player turns to celebrate.
        model.tag.position.set(-84 * Math.cos(model.root.rotation.y), 20, -84 * Math.sin(model.root.rotation.y))
      }
      model.animate(time, dt, own && !turnToCamera ? 0 : tilt * (own ? 1.18 : 0.74))
    }
    camera.position.x = still ? 0 : Math.max(shakeUntil - t, 0) * (Math.random() - 0.5) * 32
    for (const spark of sparks) {
      const age = t - spark.born
      spark.bit.visible = !still && age < 0.95
      if (!spark.bit.visible) continue
      spark.velocity.y -= 900 * dt
      spark.bit.position.addScaledVector(spark.velocity, dt)
      spark.bit.scale.setScalar(1 - age)
    }
    renderer.render(scene, camera)
    // Project the animated head after Three updates the matrices. Don't read
    // DOM layout during a frame. The observer handles text and size changes.
    if (quip && voice) {
      crown.set(0, cue.rage >= 5 ? 140 : 90, 0).applyMatrix4(norm.head.matrixWorld).project(camera)
      const x = (1 + crown.x) * width / 2 - voice.center
      const headY = (1 - crown.y) * height / 2
      const space = voice.top + voice.height + 21
      const y = Math.min(headY, voice.ceiling) - space
      quip.style.setProperty('--voice-x', Math.round(THREE.MathUtils.clamp(x, -voice.limit, voice.limit)) + 'px')
      quip.style.setProperty('--voice-y', Math.max(0, Math.round(y)) + 'px')
      // If a leap reaches the header, let the line pop back in on the
      // descent instead of covering his face. Never hide stationary speech.
      quip.style.opacity = tuck && headY < space ? String(THREE.MathUtils.smoothstep(headY - space, -14, 0)) : ''
    }
    // The ink pass reuses the color and depth buffers. A scene background
    // would paint a second sky over the finished characters and deck.
    const background = scene.background
    scene.background = null
    renderer.autoClear = false
    scene.overrideMaterial = ink
    camera.layers.set(1)
    renderer.render(scene, camera)
    camera.layers.set(0)
    scene.overrideMaterial = null
    scene.background = background
    renderer.autoClear = true
    if (figures.size && (updateLabels || seating || shakeUntil + 0.1 > t)) labels.render(scene, camera)
    if (!shown) {
      shown = true
      ready(true)
    }
  }

  function lost() {
    shown = false
    labels.domElement.hidden = true
    cancelAnimationFrame(frame)
    frame = 0
    ready(false)
  }
  function restored() {
    labels.domElement.hidden = false
    invalidate()
  }
  renderer.domElement.addEventListener('webglcontextlost', lost)
  renderer.domElement.addEventListener('webglcontextrestored', restored)
  const resize = new ResizeObserver(fit)
  resize.observe(box)
  if (sightline) resize.observe(sightline)
  if (quip) resize.observe(quip)
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) invalidate()
  })
  visibility.observe(box)
  reduce.addEventListener('change', invalidate)
  return {
    show,
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      resize.disconnect()
      visibility.disconnect()
      reduce.removeEventListener('change', invalidate)
      roof?.dispose()
      ink.dispose()
      disposeModel(scene)
      renderer.domElement.removeEventListener('webglcontextlost', lost)
      renderer.domElement.removeEventListener('webglcontextrestored', restored)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
      labels.domElement.remove()
    },
  }
}
