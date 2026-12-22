import * as THREE from 'three'
import { YARD } from './nav.js'
import { geo, solid, put } from './kit.js'

const LOOP = 5.2
const SPEED = 1.7
const LEAP = 0.55
const STEP = 0.4

const around = angle => ({ x: YARD.x + Math.cos(angle) * LOOP, z: YARD.z + Math.sin(angle) * LOOP })
const between = (low, high) => low + Math.random() * (high - low)
const facingFire = (x, z) => Math.atan2(YARD.x - x, YARD.z - z)

const roam = angle => {
  const { x, z } = around(angle)
  return { angle, x, y: 0, z, face: facingFire(x, z) }
}

const crate = { angle: Math.atan2(-2.4, -6), x: YARD.x - 6, y: 1.24, z: YARD.z - 2.4, face: 0.5, leap: true }
const shelter = { angle: Math.atan2(-4.4, 7.6), x: YARD.x + 7.6, y: 0, z: YARD.z - 4.5, face: 0.2 }
const SPOTS = [roam(0.45), roam(1.25), roam(2.1), roam(2.8), roam(-0.3), crate]

function box(scene) {
  const card = solid(0x7a5c38, 0.95)
  const { x, z } = shelter
  put(scene, geo.box(1.7, 0.07, 1.5), card, x, 1.08, z - 0.1, 0.06)
  put(scene, geo.box(1.6, 1.1, 0.07), card, x, 0.5, z - 0.8)
  put(scene, geo.box(0.07, 1.1, 1.35), card, x - 0.8, 0.5, z - 0.12)
  put(scene, geo.box(0.07, 1.1, 1.35), card, x + 0.8, 0.5, z - 0.12)
}

function build() {
  const fur = solid(0x6b6675, 0.9, 0, 0.16)
  const dark = solid(0x35303d, 0.9, 0, 0.18)
  const eye = new THREE.MeshBasicMaterial({ color: 0xc8ff3c })
  const group = new THREE.Group()
  const hips = new THREE.Group()
  group.add(hips)

  const torso = new THREE.Group()
  hips.add(torso)
  put(torso, geo.capsule(0.2, 0.42, 3, 8), fur, 0, 0, 0, Math.PI / 2)
  put(torso, geo.sphere(0.21, 10, 8), fur, 0, 0.02, 0.2)

  const head = new THREE.Group()
  hips.add(head)
  put(head, geo.sphere(0.18, 12, 10), fur, 0, 0, 0)
  put(head, geo.sphere(0.08, 8, 6), dark, 0, -0.05, 0.14)
  for (const side of [-1, 1]) put(head, geo.cone(0.07, 0.16, 4), dark, side * 0.1, 0.18, -0.01, 0, 0, -side * 0.3)
  const eyes = [-1, 1].map(side => put(head, geo.sphere(0.034, 8, 6), eye, side * 0.075, 0.025, 0.165))
  put(hips, geo.torus(0.13, 0.028, 6, 14), solid(0xff2bd6, 0.4, 0.2, 0.7), 0, 0.09, 0.33, 0.5)

  const legs = [[-0.12, 0.24], [0.12, 0.24], [-0.12, -0.24], [0.12, -0.24]].map(([x, z]) => {
    const leg = new THREE.Group()
    leg.position.set(x, 0, z)
    hips.add(leg)
    put(leg, geo.cylinder(0.052, 0.045, 0.34, 6), fur, 0, -0.17, 0)
    put(leg, geo.sphere(0.06, 6, 5), dark, 0, -0.33, 0.02)
    return leg
  })

  const tail = []
  let joint = new THREE.Group()
  joint.position.set(0, 0.05, -0.38)
  hips.add(joint)
  for (let i = 0; i < 5; i++) {
    put(joint, geo.cylinder(0.04, 0.048, 0.19, 6), i === 4 ? dark : fur, 0, 0.085, 0)
    tail.push(joint)
    const next = new THREE.Group()
    next.position.y = 0.17
    joint.add(next)
    joint = next
  }

  group.scale.setScalar(1.3)
  return { group, hips, torso, head, eyes, legs, tail }
}

export function createCat(scene) {
  box(scene)
  const { group, hips, torso, head, eyes, legs, tail } = build()
  scene.add(group)

  let spot = SPOTS[1]
  let path = []
  let leap = null
  let rest = between(4, 9)
  let mood = 'sit'
  let stride = 0
  let sit = 1
  let lie = 0
  let jolt = 0
  let startled = false
  group.position.set(spot.x, spot.y, spot.z)
  group.rotation.y = spot.face

  function travel(next) {
    if (next === spot) return
    const from = spot
    const gap = Math.atan2(Math.sin(next.angle - from.angle), Math.cos(next.angle - from.angle))
    const steps = Math.ceil(Math.abs(gap) / STEP)
    path = []
    if (from.leap) path.push({ ...around(from.angle), y: 0, leap: true })
    else if (from === shelter) path.push({ ...around(from.angle), y: 0 })
    for (let i = 1; i <= steps; i++) path.push({ ...around(from.angle + (gap * i) / steps), y: 0 })
    path.push({ x: next.x, y: next.y, z: next.z, leap: next.leap })
    spot = next
  }

  function walk(delta, hurry) {
    const next = path[0]
    const { position } = group
    if (next.leap) {
      leap ??= { x: position.x, y: position.y, z: position.z, t: 0 }
      leap.t = Math.min(1, leap.t + delta / LEAP)
      position.set(
        THREE.MathUtils.lerp(leap.x, next.x, leap.t),
        THREE.MathUtils.lerp(leap.y, next.y, leap.t) + Math.sin(leap.t * Math.PI) * 0.9,
        THREE.MathUtils.lerp(leap.z, next.z, leap.t),
      )
      group.rotation.y = Math.atan2(next.x - leap.x, next.z - leap.z)
      if (leap.t < 1) return
      leap = null
      path.shift()
      return
    }
    const dx = next.x - position.x
    const dz = next.z - position.z
    const length = Math.hypot(dx, dz)
    const budget = SPEED * hurry * delta
    if (length > 1e-3) turn(Math.atan2(dx, dz), delta * 10)
    if (length <= budget) {
      position.set(next.x, next.y, next.z)
      path.shift()
    } else {
      position.x += (dx / length) * budget
      position.z += (dz / length) * budget
    }
    stride += delta * 11 * hurry
  }

  function turn(angle, rate) {
    const gap = Math.atan2(Math.sin(angle - group.rotation.y), Math.cos(angle - group.rotation.y))
    group.rotation.y += gap * Math.min(1, rate)
  }

  function choose(soaked) {
    const roll = Math.random()
    if (soaked) {
      mood = roll < 0.6 ? 'sleep' : roll < 0.8 ? 'groom' : 'sit'
      rest = between(10, 20)
      return
    }
    if (roll < 0.45) travel(SPOTS[Math.floor(Math.random() * SPOTS.length)])
    mood = Math.random() < 0.3 ? 'sleep' : Math.random() < 0.4 ? 'groom' : 'sit'
    rest = mood === 'sleep' ? between(20, 45) : between(6, 16)
  }

  function update(delta, time, weather) {
    const soaked = weather.rain > 0.25
    if (soaked && spot !== shelter) {
      travel(shelter)
      mood = 'sit'
      rest = between(4, 8)
    }
    if (weather.flash > 0.4 && !startled) {
      jolt = 1
      mood = 'sit'
      rest = between(5, 9)
    }
    startled = weather.flash > 0.05
    jolt = Math.max(0, jolt - delta * 1.8)

    const moving = path.length > 0
    if (moving) walk(delta, soaked ? 1.8 : 1)
    else {
      turn(spot.face, delta * 4)
      rest -= delta
      if (rest <= 0) choose(soaked)
    }

    const ease = Math.min(1, delta * 5)
    sit += ((!moving && mood !== 'sleep' ? 1 : 0) - sit) * ease
    lie += ((!moving && mood === 'sleep' ? 1 : 0) - lie) * ease

    const breath = Math.sin(time * 2.2) * 0.012 * (1 - Number(moving))
    hips.position.y = 0.37 - lie * 0.19 + Math.sin(jolt * Math.PI) * 0.35 + (moving ? Math.abs(Math.sin(stride)) * 0.035 : 0)
    torso.rotation.x = -sit * 0.5
    torso.position.y = -sit * 0.03
    torso.scale.set(1 + breath * 3 + jolt * 0.25, 1 + breath * 5 + jolt * 0.25, 1)

    const groom = !moving && mood === 'groom' ? (Math.sin(time * 6) + 1) / 2 : 0
    head.position.set(lie * 0.1, 0.19 + sit * 0.13 - lie * 0.2 - groom * 0.1, 0.42 - sit * 0.08 - lie * 0.02)
    head.rotation.set(groom * 0.6 + lie * 0.25, moving || lie > 0.5 ? 0 : Math.sin(time * 0.45) * 0.55 * (1 - groom), lie * 0.3)
    const blink = lie > 0.5 || time % 4.3 < 0.12 ? 0.12 : 1
    for (const eye of eyes) eye.scale.y = blink

    legs.forEach((leg, i) => {
      const hind = i > 1
      const swing = moving ? Math.sin(stride + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 : 0
      leg.position.y = hind ? -sit * 0.14 : sit * 0.02
      leg.rotation.x = swing - (hind ? sit * 1.35 : 0) - (hind ? -1 : 1) * lie * 1.4
    })

    tail.forEach((segment, i) => {
      const sway = Math.sin(time * (moving ? 3 : 1.4) - i * 0.6) * (moving ? 0.1 : 0.18) * (1 - lie * 0.8)
      const base = i ? 0.22 - sit * 0.45 + jolt * -0.2 : -0.6 - sit * 1.15 - lie * 1.05 + jolt * 0.6
      segment.rotation.set(base, 0, sway + lie * 0.45)
    })
  }

  return { update }
}
