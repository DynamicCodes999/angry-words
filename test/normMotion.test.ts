import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { buildNorm } from '../components/normModel.ts'
import { coverRoutines, normGesture, normSteam, routineDuration, type Routine } from '../components/normMotion.ts'

const looks = ['mad', 'smug', 'happy', 'laughing'] as const

test('hot Norm vents twice through staggered ears, including at low frame rates', () => {
  const next = coverRoutines(() => 0)
  for (const routine of [undefined, next(), next(), next()]) {
    const still = { pressure: 0, delayed: 0, tremor: 0 }
    assert.deepEqual(normSteam(null, routine), still)
    assert.deepEqual(normSteam(0, routine), still)
    assert.deepEqual(normSteam(1.89, routine), still)
    for (const fps of [15, 20, 30, 60]) {
      const frames = Array.from({ length: Math.ceil(fps * 1.9) }, (_, i) => normSteam(i / fps, routine))
      assert.ok(frames.some(({ tremor }) => Math.abs(tremor) > .5))
      const first = frames.findIndex(step => step.pressure === 1)
      const second = frames.findIndex(step => step.delayed === 1)
      assert.ok(first > 0 && second > first)
      for (const key of ['pressure', 'delayed'] as const) {
        const peaks = frames.filter((step, i) => step[key] > .5 && frames[i - 1][key] <= .5)
        assert.equal(peaks.length, 2)
      }
    }
  }
})

test('each reaction starts at rest, moves smoothly and settles without replaying', () => {
  for (const look of looks) {
    const rest = normGesture(look, true, null)
    for (const t of [-1, 0, 0.8, 1.2, 5.2, 11.2, 16.2, 22.5]) {
      assert.deepEqual(normGesture(look, true, t), rest)
    }
    let previous = rest
    for (let ms = 1; ms <= 800; ms++) {
      const pose = normGesture(look, true, ms / 1000)
      for (const key of Object.keys(pose) as (keyof typeof pose)[]) {
        const limit = key === 'dip' || key === 'brow' ? 0.08 : 0.004
        assert.ok(Math.abs(pose[key] - previous[key]) < limit, `${look} ${key} jumps at ${ms}ms`)
      }
      previous = pose
    }
  }
})

test('a room reaction recoils, then raises a fist and leans in. Other looks have their own timing', () => {
  const recoil = normGesture('mad', true, 0.11)
  const glare = normGesture('mad', true, 0.32)
  assert.ok(recoil.dip < 0 && glare.dip > 0)
  assert.ok(glare.fists > recoil.fists && glare.lead > 0)
  assert.ok(glare.fists > normGesture('mad', false, 0.32).fists)
  assert.ok(normGesture('smug', false, 0.17).brow > 0)
  assert.ok(normGesture('happy', false, 0.24).roll > 0)
  assert.ok(normGesture('laughing', false, 0.43).nod < normGesture('laughing', false, 0.3).nod)
})

test('every three cover routines use all three gags, without repeating at the boundary', () => {
  for (const roll of [0, 0.33, 0.5, 0.99]) {
    const next = coverRoutines(() => roll)
    let previous
    for (let i = 0; i < 8; i++) {
      const names = [next().name, next().name, next().name]
      assert.notEqual(names[0], previous)
      assert.equal(new Set(names).size, 3)
      previous = names.at(-1)
    }
  }
})

test('the cover punches alternate, the double take reverses and the sneeze sends the mustache flying', () => {
  for (const hot of [false, true]) {
    for (const side of [-1, 1]) {
      const pose = (name: Routine['name'], t: number) => normGesture(hot ? 'mad' : 'smug', hot, t, { name, side })
      assert.ok(side * pose('shadowbox', 0.23).punch > 0.8)
      assert.ok(side * pose('shadowbox', 0.48).punch < -0.9)
      assert.equal(side * pose('shadowbox', 1.04).punch, 1)
      assert.ok(side * pose('doubleTake', 0.19).turn > 0.7)
      assert.ok(side * pose('doubleTake', 0.57).turn < -0.9)
      assert.ok(pose('doubleTake', 1.13).brow > 10)
      assert.ok(pose('sneeze', 0.62).bow < 0 && pose('sneeze', 0.82).bow > 0)
      assert.equal(pose('sneeze', 1).whiskers, 1)
    }
  }
})

test('a second cue eases out of the current pose at different frame rates, keeping both feet planted', () => {
  const norm = buildNorm(new THREE.Scene(), true)
  const legs = norm.body.children.filter(child => child instanceof THREE.Group && child.position.y < 60)
  assert.equal(legs.length, 2)
  const feet = legs.map(leg => leg.children.find(child => child instanceof THREE.Group)!)
  const positions = () => feet.map(foot => foot.getWorldPosition(new THREE.Vector3()))
  const planted = positions()
  for (const fps of [15, 30, 60, 120]) {
    norm.animate(0, 1, null, 0.1, 0, 0)
    const rest = norm.head.position.clone()
    for (let i = 0; i <= Math.round(fps * 0.14); i++) {
      norm.animate(i / fps, 1 / fps, i / fps, 0.1, 0, 0)
      assert.deepEqual(positions(), planted)
    }
    const recoil = norm.head.position.y
    assert.ok(recoil > rest.y + 2)
    norm.animate(0.16, 1 / fps, 0, 0.1, 0, 0)
    assert.ok(norm.head.position.y > rest.y && norm.head.position.y < recoil)
    norm.animate(0, 1, null, 0.1, 0, 0)
    assert.deepEqual(norm.head.position, rest)
    assert.deepEqual(positions(), planted)

    const view = () => norm.head.getWorldPosition(new THREE.Vector3())
    const neutral = view()
    const next = coverRoutines(() => 0)
    for (let i = 0; i < 3; i++) {
      const routine = next()
      const start = normGesture('mad', true, null, routine)
      assert.deepEqual(normGesture('mad', true, 0, routine), start)
      assert.deepEqual(normGesture('mad', true, routineDuration, routine), start)
      let distance = 0
      for (let frame = 0; frame <= fps * routineDuration; frame++) {
        const t = frame / fps
        norm.animate(t, 1 / fps, t, 0.1, 0, 0, routine)
        assert.deepEqual(positions(), planted)
        distance = Math.max(distance, view().distanceTo(neutral))
      }
      assert.ok(distance > 14, routine.name)
      norm.animate(1, 1, 1, 0.1, 0, 0, routine)
      norm.animate(0, 1 / fps, null, 0.1, 0, 0, routine)
      assert.deepEqual(view(), neutral)
    }
  }
})
