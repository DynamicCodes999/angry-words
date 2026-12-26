import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import type { Look, PartyPlayer, PartyView } from '@/lib/types'
import type { RankFlex } from '@/lib/rankTiers'
import { stageScale } from '@/lib/framing'
import { stageRenderer } from './stageRenderer'
import { stageClock } from './stageClock'
import { INK } from './normArt'
import { hop } from './hop'
import { buildNorm } from './normModel'
import { coverRoutines, routineDuration, type Routine } from './normMotion.ts'
import { tableEffects } from './tableEffects'
import { buildPlayer } from './playerModel'
import type { Outfit } from '@/lib/outfit'
import { seatAt } from './rooftop'
import { createArena } from './arena'
import { disposeModel, paint as material, part } from './sculpt'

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
  return a.shirt === b.shirt && a.style === b.style && a.tone === b.tone &&
    a.hair === b.hair && (a.accent ?? 0) === (b.accent ?? 0) &&
    (a.reward ?? 0) === (b.reward ?? 0) && (a.shopGear ?? 0) === (b.shopGear ?? 0)
}

function figure(scene: THREE.Scene, index: number, outfit: Outfit, compact: boolean, distant: boolean, rankFlex?: RankFlex) {
  // Players across the arena need far fewer triangles than the one
  // nearest the camera. Keep the same face texture for both distances.
  const model = buildPlayer(scene, index, outfit, compact || distant, rankFlex, compact ? 1 : 2)
  const tag = label(model.root, 'tag')
  return { ...model, index, outfit, rankFlex, tag, home: new THREE.Vector3(), dressKey: '' }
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
  const lives = view.status === 'playing' && view.settings.heartCap > 1 && !player.out ? player.lives : 0
  const mad = holder && (view.duck?.phase === 'bounced' || view.dropped)
  const pose = won ? 'won' : player.out ? 'out' : mad ? 'mad' : holder ? 'panic' : 'calm'
  const key = `${player.name}|${player.bot ? 1 : 0}|${mine ? 1 : 0}|${holder ? 1 : 0}|${won ? 1 : 0}|${player.out ? 1 : 0}|${player.left ? 1 : 0}|${lives}|${player.winStreak ?? 0}|${view.settings.rated ? 1 : 0}|${player.rating ?? ''}|${pose}`
  if (model.dressKey === key) return false
  model.dressKey = key
  const tag = model.tag.element
  // Generated names already end in “Bot”. Don't spend scarce seat space
  // repeating it, but keep the role explicit for assistive technology.
  tag.textContent = mine ? 'You' : player.bot && !/bot$/i.test(player.name) ? `${player.name} · BOT` : player.name
  if (player.bot) tag.dataset.bot = '1'
  else delete tag.dataset.bot
  const prefix = [
    player.winStreak && player.winStreak >= 3 ? `🔥${player.winStreak}` : '',
    lives && !mine ? `♥${lives}` : '',
  ].filter(Boolean).join(' ')
  if (prefix) tag.dataset.hearts = prefix
  else delete tag.dataset.hearts
  if (player.winStreak && player.winStreak >= 3) tag.dataset.streak = String(player.winStreak)
  else delete tag.dataset.streak
  if (view.settings.rated && player.rating !== undefined) tag.dataset.rating = String(player.rating)
  else delete tag.dataset.rating
  tag.title = player.bot ? `${player.name} (bot)` : player.name
  tag.setAttribute('aria-label', [player.name, player.bot && 'bot', mine && 'you', player.winStreak && player.winStreak >= 3 && `${player.winStreak} win streak`, view.settings.rated && player.rating !== undefined && `rating ${player.rating}`, lives && (lives === 1 ? '1 life' : lives + ' lives'), holder && 'has Norm', won && 'winner', player.left ? 'left' : player.out && 'out'].filter(Boolean).join(', '))
  tag.toggleAttribute('data-me', mine)
  tag.toggleAttribute('data-holder', holder)
  tag.toggleAttribute('data-won', won)
  tag.toggleAttribute('data-out', player.out)
  model.pose(pose, t)
  return true
}

export function createWorld(box: HTMLElement, ready: () => void, fail: () => void, software: boolean): World {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const compact = matchMedia('(pointer: coarse), (max-width: 700px)').matches
  const solo = !!box.parentElement?.hasAttribute('data-solo')
  const labels = solo ? null : new CSS2DRenderer()
  if (labels) labels.domElement.className = 'labels'
  const sightline = box.closest('.arena')?.querySelector<HTMLElement>('.sightline')
  const quip = sightline?.querySelector<HTMLElement>('.quip')
  const crown = new THREE.Vector3()
  const spotVec = new THREE.Vector3()
  let voice: { center: number; top: number; limit: number; height: number; ceiling: number } | undefined
  const preview = box.parentElement?.hasAttribute('data-preview')
  const thumbnail = !!box.closest('.profile-figure')
  const fitting = !!box.closest('.closet')
  let wardrobe: HTMLDialogElement | null = null
  const svg = box.querySelector<SVGSVGElement>('.face-paint')
  const scene = new THREE.Scene()
  const camera = solo ? new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 4000) : new THREE.PerspectiveCamera(34, 1, 8, 4500)
  const key = new THREE.DirectionalLight(0xfff6ed, 2.25)
  key.position.set(-4, 7, 7)
  const rim = new THREE.DirectionalLight(0xffda95, 2.3)
  rim.position.set(3, 4, -6)
  scene.add(new THREE.HemisphereLight(0xfffaff, 0xffdfda, 1.83), key, rim)
  let sample: ReturnType<typeof buildPlayer> | undefined
  let arena: ReturnType<typeof createArena> | undefined
  const effects = solo ? null : tableEffects(scene, compact)
  let spin = 0
  const figures = new Map<string, Figure>()
  const sparkGeom = solo ? null : new THREE.OctahedronGeometry(6)
  const sparkMats = solo ? [] : ['#f4531c', '#ffcc31', INK].map(color => material(color))
  const sparks = Array.from({ length: solo ? 0 : 18 }, (_, i) => {
    const bit = part(scene, sparkGeom!, sparkMats[i % 3])
    bit.visible = false
    return { bit, velocity: new THREE.Vector3(), born: -9 }
  })
  let sparksShown = false
  // The small profile button needs just one pose. Reserve the phone's
  // WebGL contexts for the cover, rooftop and interactive fitting room.
  const renderer = stageRenderer(compact, solo, software || (compact && thumbnail), fail, solo && !preview ? 'cover' : 'game')
  const norm = preview ? null : buildNorm(scene, compact && (!solo || renderer.software))
  const nextRoutine = solo && norm && box.closest('.cover') ? coverRoutines() : null
  let routine: Routine | undefined
  let routineAt = 0, wake = 0
  box.append(renderer.canvas)
  if (labels) box.append(labels.domElement)
  let cue: Cue = { rage: 0 }
  let tilt = 0, width = 0, height = 0
  let last = 0, frame = 0, changed = 0, frameDelay = 0, avgSpent = 0, yieldUntil = 0
  let visible = true, dirty = true, loaded = false, disposed = false, shown = false
  let resizing = false
  let lastVoiceX = '', lastVoiceY = '', lastVoiceOpacity = ''
  let targetAngle = 0, targetPitch = 0, pitch = 0
  const from = new THREE.Vector3(), to = new THREE.Vector3(), headPos = new THREE.Vector3()
  const rebound = new THREE.Vector3()
  let takeoff = -9, jump = 0, shakeUntil = 0, gestureAt = -1
  const now = () => performance.now() / 1000
  const shouldPaint = stageClock()
  const yieldInput = !solo && renderer.software
  const onInput = (event: Event) => {
    if (event.type === 'pointerdown') {
      const target = event.target instanceof Element ? event.target : null
      if (!target?.closest('.keyboard, .heckles')) return
    }
    yieldUntil = now() + 0.16
  }
  if (yieldInput) {
    document.addEventListener('pointerdown', onInput, { passive: true })
    document.addEventListener('keydown', onInput, { passive: true })
  }

  function invalidate() {
    if (wake) {
      clearTimeout(wake)
      wake = 0
    }
    dirty = true
    if (!frame && visible && !document.hidden && !disposed) frame = requestAnimationFrame(draw)
  }

  function fit() {
    const nextWidth = box.clientWidth
    const nextHeight = box.clientHeight
    if (!nextWidth || !nextHeight) return
    if (nextWidth !== width || nextHeight !== height) {
      width = nextWidth
      height = nextHeight
      resizing = true
    }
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
      // of the viewport still renders the scenery and the front of the stage.
      const distance = 1150
      const count = figures.size
      const stage = box.getBoundingClientRect()
      const safe = sightline?.getBoundingClientRect() ?? stage
      const speech = quip?.offsetHeight ?? 0
      // Leave a fixed amount of sky for the balloon. In a small match Norm
      // jumps further upstage, so allow for his flames at the farthest mark.
      const reserve = speech ? (speech + 21) * (count === 1 ? 0.2 : 1) : 0
      const safeHeight = Math.max(1, safe.height - reserve)
      const safeWidth = Math.max(1, safe.width)
      const { scale, spanY, offsetX } = stageScale(safeWidth, safeHeight, count, cue.view?.status === 'playing')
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
      camera.setViewOffset(width, height, width / 2 - centerX - offsetX, height / 2 - centerY, width, height)
      arena?.frame(aspect)
      tilt = 0.43
      camera.aspect = aspect
      camera.fov = 2 * Math.atan(span / (2 * distance)) * 180 / Math.PI
      camera.position.set(0, Math.sin(tilt) * distance + 96, Math.cos(tilt) * distance)
      camera.lookAt(0, 96, 0)
      norm?.root.scale.setScalar(count < 4 ? 1.02 : 0.89)
      for (const [id, model] of figures) {
        const own = id === cue.me
        const far = model.home.z < -100
        const scale = own ? 1.26 : count < 4 ? 1.37 : count < 6 ? 1.13 : 0.98
        model.root.scale.setScalar(scale)
        model.tag.element.toggleAttribute('data-compact', count >= 5)
        model.tag.position.set(0, own ? 20 : far ? (cue.view?.winner === id ? 217 : 175) : -3, 0)
        // The small-room seats sit at ~15% and ~85% of the sightline.
        // Keep names legible when a taller HUD reduces the model scale.
        const slot = Math.floor((count < 4 ? 220 : count < 6 ? 162 : 135) * height / span)
        // In tight rooms keep two-line names clear of the back row on
        // the right, and lower "You" below the neighbour on the left.
        const rightFlank = count === 8 && far && model.home.z > -300 && slot < 52
        const lowerSelf = own && count >= 5 && slot < 48
        model.tag.center.set(rightFlank ? 0 : 0.5, lowerSelf ? 0.5 : far || own ? 1 : 0)
        // An ellipsis with no room for a single letter just obscures the
        // player. The turn banner still identifies the holder.
        model.tag.element.style.clipPath = !own && count >= 4 && slot < 34 ? 'inset(50%)' : ''
        model.tag.element.style.maxWidth = own ? 'none' : count < 4
          ? `min(max(8.5em, ${slot}px), ${Math.floor(safeWidth * 0.29)}px)`
          : `${slot}px`
      }
    }
    camera.updateProjectionMatrix()
    invalidate()
  }

  function explode(size: number) {
    if (reduce.matches || !norm) return
    const at = norm.head.getWorldPosition(headPos)
    const born = now()
    for (const spark of sparks) {
      spark.bit.position.copy(at)
      spark.velocity.set((Math.random() - 0.5) * 700, 175 + Math.random() * 250, (Math.random() - 0.5) * 500).multiplyScalar(size)
      spark.born = born
    }
    sparksShown = true
    shakeUntil = born + 0.55 * size
  }

  function show(next: Cue) {
    const { view, me } = next
    const prev = cue
    // Starting a match unmounts the lobby dialog, even if a guest was
    // trying on gear. A detached dialog can retain its open attribute.
    if (!fitting && (!changed || view?.status !== prev.view?.status)) {
      modal.disconnect()
      wardrobe = box.closest('main')?.querySelector<HTMLDialogElement>('.closet') ?? null
      if (wardrobe) modal.observe(wardrobe, { attributes: true, attributeFilter: ['open'] })
    }
    cue = next
    const map = view?.arena ?? 'rooftop'
    const newMap = !solo && !!view && arena?.name !== map
    if (newMap) {
      arena?.dispose()
      arena = createArena(scene, compact, map)
      box.dataset.map = map
    }
    const outfit = next.outfit
    const previous = prev.outfit
    if (outfit) {
      const needsModel = !sample || !previous || !sameOutfit(outfit, previous)
      if (needsModel) {
        const angle = sample?.root.rotation.y ?? 0.18
        if (sample) {
          scene.remove(sample.root)
          disposeModel(sample.root)
        }
        sample = buildPlayer(scene, 0, outfit, compact)
        sample.root.rotation.y = angle
        sample.pose('calm', now())
      }
      if (preview) {
        if (!needsModel && prev.angle === next.angle) return
        loaded = true
        changed = now()
        invalidate()
        if (!width) fit()
        return
      }
    }
    if (!norm || !svg) return
    norm.pose(next.rage, next.look ?? 'mad', svg, () => {
      if (disposed) return
      loaded = true
      invalidate()
    }, fail)
    const players = view?.players ?? []
    const mine = Math.max(0, players.findIndex((p) => p.id === me))
    let redressed = false, rebuilt = false
    for (const [id, model] of figures) {
      const current = players[model.index]
      if (current?.id === id && sameOutfit(current.outfit, model.outfit) && current.rankFlex === model.rankFlex) continue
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
        model = figure(scene, index, player.outfit, compact, player.id !== me, player.rankFlex)
        rebuilt = true
        model.root.position.copy(home)
        if (player.id === me) model.root.rotation.y = Math.PI - 0.27
        figures.set(player.id, model)
      }
      model.home.copy(home)
      if (dress(model, player, view, me, now())) redressed = true
    })
    const old = prev.view
    const actionChanged = view?.mapAction?.from !== old?.mapAction?.from ||
      view?.mapAction?.target !== old?.mapAction?.target
    const reframe = newMap || !width || rebuilt || view?.status !== old?.status || view?.winner !== old?.winner ||
      view?.players.length !== old?.players.length || (!view && next.rage !== prev.rage)
    // A draft, a clock correction or reconnect can resupply the same room.
    // Only wake the models for visible changes. The quip has its own observer.
    if (!reframe && !redressed && !actionChanged && view?.rows.length === old?.rows.length &&
        next.rage === prev.rage && next.look === prev.look &&
        (!solo || next.says === prev.says) && me === prev.me && view?.holder === old?.holder &&
        view?.round === old?.round && view?.ended?.how === old?.ended?.how && view?.faking === old?.faking &&
        view?.duck?.phase === old?.duck?.phase && view?.heckle?.at === old?.heckle?.at) return
    changed = now()
    invalidate()
    if (reframe) fit()
    if (view) {
      arena?.update(view, figures, changed)
      if (actionChanged && view.mapAction && !reduce.matches) figures.get(view.mapAction.from)?.toss(changed)
    }

    const target = view?.holder
    const seat = target && figures.get(target)
    // Offset Norm from the sightline to the seat directly opposite us.
    const spot = spotVec.set(0, 0, 0)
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
    const bounced = view?.duck?.phase === 'bounced' && prev.view?.duck?.phase !== 'bounced'
    const speaking = solo && next.says && next.says !== prev.says
    // A fresh poke interrupts the current bit. Clearing the speech bubble
    // leaves the performance alone, as do drafts and room refreshes.
    const reacting = prev.view && (next.rage !== prev.rage || next.look !== prev.look)
    if (speaking && nextRoutine) routineAt = 0
    else if (reacting || passed || bounced) gestureAt = changed
    if (view && !prev.view) {
      // Join an existing room in place, even when arriving mid-turn.
      norm.root.position.copy(spot)
      from.copy(spot)
      to.copy(spot)
    } else if (view && (moving || passed || bounced)) {
      from.copy(norm.root.position)
      to.copy(spot)
      takeoff = now()
      // The duck sends Norm out toward mid-deck, then back to the same seat.
      if (bounced) rebound.set(-spot.x, 0, 65 - spot.z).setLength(76)
      else rebound.set(0, 0, 0)
      spin = bounced ? -1 : passed && view.rows.at(-1)?.angry ? Math.sign(spot.x - from.x) || 1 : 0
      jump = spin ? 84 : passed ? 62 : 45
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
      effects?.celebrate(norm.head.getWorldPosition(headPos), now())
    }
  }

  function draw(stampMs: number) {
    frame = 0
    if (!loaded || !width || !height || !visible || document.hidden || disposed || (wardrobe?.isConnected && wardrobe.open)) return
    try {
      paint(stampMs)
    } catch {
      fail()
    }
  }

  function paint(stampMs: number) {
    const t = now()
    const still = reduce.matches || thumbnail
    // Start on the first drawable frame, after the portrait and size are
    // ready. Vary the pause between bits independently of the poke text.
    if (!still && nextRoutine && t >= routineAt) {
      routine = nextRoutine()
      gestureAt = t
      routineAt = t + routineDuration + 1.4 + Math.random() * 2.6
    }
    const performing = routine && t - gestureAt < routineDuration + 0.22
    const idle = t - takeoff > 1 && (solo || cue.view?.status === 'lobby')
    const active = performing || resizing || t - takeoff < 1.1 || t - changed < 1.1 || shakeUntil > t || sparksShown || !!effects?.active(t)
    // Leave time for input on software-rendered devices. Park idle previews
    // after the turn has settled, until a new look or camera position arrives.
    const parked = renderer.software && idle && !performing && t - changed > 1.2
    if (!still && !parked) frame = requestAnimationFrame(draw)
    // A parked software cover needs only one wake-up, no polling frames.
    if (!still && parked && nextRoutine) wake = window.setTimeout(invalidate, Math.ceil((routineAt - t) * 1000))
    // Let thumb taps and typing win the main thread before non-urgent idle repaints.
    if (!active && !dirty && t < yieldUntil && frame) return
    const fps = renderer.software
      ? (solo ? 20 : active ? 15 : 6)
      : !compact && (performing || (!solo && active)) ? 60 : 30
    const immediate = !frame || resizing || (dirty && (!renderer.software || t - last > 0.075))
    if (!shouldPaint(stampMs, Math.max(1000 / fps, frameDelay * 1000), immediate)) return
    if (resizing) {
      renderer.resize(width, height)
      labels?.setSize(width, height)
      resizing = false
    }
    const updateLabels = dirty
    const dt = still || !last || parked ? 1 : Math.min(t - last, 0.2)
    last = t
    dirty = false
    const time = still || parked ? 0 : t
    const { progress, lift, tuck, squash, swing } = hop(t - takeoff, still ? 0 : jump)
    if (norm) {
      norm.root.position.lerpVectors(from, to, progress).addScaledVector(rebound, tuck)
      norm.body.position.y = lift
      norm.shade.material.opacity = 0.36 - tuck * 0.22
      norm.shade.scale.set(75 - 14 * tuck, 43 - 9 * tuck, 1)
      const stretch = 1 / Math.sqrt(squash)
      norm.body.scale.set(stretch, squash, stretch)
      norm.root.rotation.y = solo ? 0.12 : turn(norm.root.rotation.y, targetAngle, dt)
      norm.body.rotation.y = spin && progress < 1 ? spin * 2 * Math.PI * progress : 0
      norm.body.rotation.z = Math.sign(from.x - to.x) * swing * 0.23
      pitch = THREE.MathUtils.damp(pitch, solo || !cue.view?.holder ? tilt : targetPitch, 12, dt)
      norm.animate(time, dt, still || parked ? null : t - gestureAt, pitch, tuck, swing, routine)
      effects?.animate(t, dt, norm.head, still)
    }
    if (sample) {
      const yaw = cue.angle === undefined ? 0.16 + Math.sin(time * 1.5) * 0.16 : THREE.MathUtils.degToRad(cue.angle)
      sample.root.rotation.y = still ? yaw : turn(sample.root.rotation.y, yaw, dt)
      sample.animate(time, dt, tilt * Math.max(0, Math.cos(sample.root.rotation.y)))
    }
    arena?.animate(time, cue.rage)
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
    if (sparksShown) {
      let any = false
      for (const spark of sparks) {
        const age = t - spark.born
        spark.bit.visible = !still && age < 0.95
        if (!spark.bit.visible) continue
        any = true
        spark.velocity.y -= 900 * dt
        spark.bit.position.addScaledVector(spark.velocity, dt)
        spark.bit.scale.setScalar(1 - age)
      }
      sparksShown = any
    }
    renderer.render(scene, camera)
    // Leave the main thread free for the keyboard between expensive frames.
    const spent = now() - t
    avgSpent = avgSpent ? avgSpent * 0.75 + spent * 0.25 : spent
    if (renderer.software) frameDelay = Math.min(0.45, Math.max(spent * 2.5, avgSpent * 2.2))
    else frameDelay = avgSpent > 0.014 ? Math.min(0.14, avgSpent * 2.4) : 0
    // Project the animated head after Three updates the matrices. Don't read
    // DOM layout during a frame. The observer handles text and size changes.
    if (norm && quip && voice) {
      crown.set(0, cue.rage >= 5 ? 140 : 90, 0).applyMatrix4(norm.head.matrixWorld).project(camera)
      const x = (1 + crown.x) * width / 2 - voice.center
      const headY = (1 - crown.y) * height / 2
      const space = voice.top + voice.height + 21
      const y = Math.min(headY, voice.ceiling) - space
      const nextX = Math.round(THREE.MathUtils.clamp(x, -voice.limit, voice.limit)) + 'px'
      const nextY = Math.max(0, Math.round(y)) + 'px'
      const nextOpacity = tuck && headY < space ? String(THREE.MathUtils.smoothstep(headY - space, -14, 0)) : ''
      if (nextX !== lastVoiceX) { lastVoiceX = nextX; quip.style.setProperty('--voice-x', nextX) }
      if (nextY !== lastVoiceY) { lastVoiceY = nextY; quip.style.setProperty('--voice-y', nextY) }
      if (nextOpacity !== lastVoiceOpacity) { lastVoiceOpacity = nextOpacity; quip.style.opacity = nextOpacity }
    }
    if (figures.size && (updateLabels || seating || shakeUntil + 0.1 > t)) labels?.render(scene, camera)
    if (!shown) {
      shown = true
      ready()
    }
  }

  // Opening a modal doesn't change intersections. Pause the covered stages
  // until the dialog closes rather than drawing three scenes at once.
  const modal = new MutationObserver(invalidate)
  const resize = new ResizeObserver(fit)
  resize.observe(box)
  if (sightline) resize.observe(sightline)
  if (quip) resize.observe(quip)
  const onVisibility = () => {
    if (visible && !document.hidden) invalidate()
    else clearTimeout(wake)
  }
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    onVisibility()
  })
  visibility.observe(box)
  document.addEventListener('visibilitychange', onVisibility)
  reduce.addEventListener('change', invalidate)
  return {
    show(next) {
      try { show(next) } catch { fail() }
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      clearTimeout(wake)
      modal.disconnect()
      resize.disconnect()
      visibility.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      if (yieldInput) {
        document.removeEventListener('pointerdown', onInput)
        document.removeEventListener('keydown', onInput)
      }
      reduce.removeEventListener('change', invalidate)
      arena?.dispose()
      norm?.dispose()
      disposeModel(scene)
      renderer.dispose()
      quip?.style.removeProperty('--voice-x')
      quip?.style.removeProperty('--voice-y')
      quip?.style.removeProperty('opacity')
      labels?.domElement.remove()
    },
  }
}
