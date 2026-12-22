import * as THREE from 'three'
import { YARD, GATE_Z } from './nav.js'
import { geo, solid, glow, put, random } from './kit.js'
import { asphaltTexture, scrawlTexture } from './art.js'
import { createSmoke } from './smoke.js'
import { createWeather } from './weather.js'
import { createCat } from './cat.js'

const FLAMES = [0xff3b0a, 0xff6a00, 0xff9a1f, 0xffd24a]
const SPARKS = 70
const PUFFS = 14
const EMBERS = 56
const TAIL = 0.045
const HOT = new THREE.Color(0xffa23a)
const DEEP = new THREE.Color(0xff5a14)

const flame = color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })

const jitter = (time, seed) => Math.sin(time * 7.3 + seed) * 0.5 + Math.sin(time * 13.1 + seed * 2.7) * 0.3 + Math.sin(time * 29.7 + seed * 5.3) * 0.2

function createBursts(scene, x, z) {
  const positions = new Float32Array(EMBERS * 6)
  const colors = new Float32Array(EMBERS * 6)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  const lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  lines.frustumCulled = false
  scene.add(lines)
  const point = new Float32Array(EMBERS * 3)
  const speed = new Float32Array(EMBERS * 3)
  const left = new Float32Array(EMBERS)
  let cursor = 0
  let wait = 1

  function burst(count) {
    const heading = Math.random() * Math.PI * 2
    for (let n = 0; n < count; n++) {
      const i = cursor
      cursor = (cursor + 1) % EMBERS
      const angle = heading + (Math.random() - 0.5) * 2.4
      const out = 0.5 + Math.random() * 1.8
      point[i * 3] = x
      point[i * 3 + 1] = 1.3
      point[i * 3 + 2] = z
      speed[i * 3] = Math.cos(angle) * out
      speed[i * 3 + 1] = 2.5 + Math.random() * 3
      speed[i * 3 + 2] = Math.sin(angle) * out
      left[i] = 1 + Math.random() * 1.2
    }
  }

  function update(delta, damp) {
    wait -= delta
    if (wait <= 0) {
      wait = 0.7 + Math.random() * 3.3 + damp * 3
      burst(4 + Math.floor(Math.random() * (14 - damp * 8)))
    }
    for (let i = 0; i < EMBERS; i++) {
      const a = i * 3
      const b = i * 6
      if (left[i] > 0) {
        left[i] -= delta * (1 + damp)
        speed[a + 1] -= 7 * delta
        for (let k = 0; k < 3; k++) point[a + k] += speed[a + k] * delta
        if (point[a + 1] < 0) {
          point[a + 1] = 0
          speed[a] *= 0.4
          speed[a + 1] *= -0.3
          speed[a + 2] *= 0.4
        }
      }
      const heat = Math.max(0, Math.min(1, left[i]))
      for (let k = 0; k < 3; k++) {
        positions[b + k] = point[a + k]
        positions[b + 3 + k] = point[a + k] - speed[a + k] * TAIL
      }
      colors[b] = heat
      colors[b + 1] = heat * heat * 0.7
      colors[b + 2] = heat * heat * 0.2
      colors[b + 3] = heat * 0.3
      colors[b + 4] = heat * heat * 0.1
      colors[b + 5] = 0
    }
    geometry.attributes.position.needsUpdate = true
    geometry.attributes.color.needsUpdate = true
  }

  return { update }
}

export function buildYard(office) {
  const scene = new THREE.Scene()
  const { x, z } = YARD
  const next = random(2024)

  const map = asphaltTexture()
  map.repeat.set(6, 4)
  const floor = put(scene, geo.box(22, 0.3, 13), new THREE.MeshStandardMaterial({ map, color: 0xb0a8a0, roughness: 0.95 }), x, -0.21, GATE_Z + 6.6)
  floor.castShadow = false

  const fire = new THREE.PointLight(0xff7a22, 70, 12, 1.5)
  fire.position.set(x, 2.1, z)
  fire.castShadow = true
  fire.shadow.mapSize.set(512, 512)
  fire.shadow.bias = -0.01
  scene.add(fire)

  const rust = solid(0x6a4632, 0.65, 0.55)
  const can = put(scene, new THREE.CylinderGeometry(0.62, 0.52, 1.25, 18, 1, true), new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide }), x, 0.63, z)
  can.castShadow = false
  for (const [y, r] of [[0.08, 0.54], [0.62, 0.59], [1.25, 0.64]]) put(scene, geo.torus(r, 0.045, 6, 20), rust, x, y, z, Math.PI / 2).castShadow = false
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2
    put(scene, geo.sphere(0.06, 8, 8), flame(FLAMES[2]), x + Math.cos(angle) * 0.57, 0.38 + (i % 2) * 0.2, z + Math.sin(angle) * 0.57)
  }
  put(scene, geo.cylinder(0.56, 0.56, 0.05, 18), new THREE.MeshBasicMaterial({ color: 0xff5a10 }), x, 1.05, z)

  const tongues = Array.from({ length: 16 }, (_, i) => {
    const spread = i < 4 ? 0.1 : 0.38
    const tongue = put(scene, geo.cone(0.2, 0.9, 7), flame(FLAMES[i < 4 ? 3 : i % 3]), x + (next() - 0.5) * spread * 2, 1.45, z + (next() - 0.5) * spread * 2)
    tongue.castShadow = false
    return { tongue, phase: next() * 7, height: i < 4 ? 0.7 : 0.55 + next() * 0.7 }
  })
  const blaze = put(scene, geo.plane(3.4, 3.4), glow(0xff6a1a, 0.55), x, 1.7, z)

  const positions = new Float32Array(SPARKS * 3)
  const embers = new THREE.BufferGeometry()
  embers.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  const sparks = new THREE.Points(embers, new THREE.PointsMaterial({ color: 0xffb04a, size: 4, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  sparks.frustumCulled = false
  scene.add(sparks)
  const seeds = Array.from({ length: SPARKS }, () => [next(), next() * Math.PI * 2, 0.4 + next()])

  const smoke = Array.from({ length: PUFFS }, () => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(0xffffff, 1).map, color: 0x35302e, transparent: true, depthWrite: false }))
    scene.add(puff)
    return puff
  })

  for (const [dx, dz, size, turn] of [[-6, -2.4, 1.3, 0.3], [-6.9, -1, 0.9, -0.5], [6.2, 2.4, 1.1, 0.8], [5.4, -3.6, 0.8, 0.2]]) {
    put(scene, geo.box(size, size, size), solid(0x6a5134, 0.85), x + dx, size / 2 - 0.06, z + dz, 0, turn)
  }
  for (let i = 0; i < 70; i++) {
    const angle = next() * Math.PI * 2
    const reach = 1 + next() * 4.5
    put(scene, geo.cylinder(0.025, 0.025, 0.16, 5), solid(i % 3 ? 0xd8d0c0 : 0xc07a30, 0.9), x + Math.cos(angle) * reach, -0.03, z + Math.sin(angle) * reach, Math.PI / 2, 0, next() * 3)
  }
  const painted = new THREE.MeshStandardMaterial({ map: scrawlTexture('FUMÓDROMO', 0xe8e0d0, 0), transparent: true, depthWrite: false, roughness: 1 })
  put(scene, geo.plane(5.2, 1.3), painted, x, -0.04, z + 5, -Math.PI / 2)

  const puffs = createSmoke(fire.position)
  scene.add(puffs.mesh)

  const spill = put(scene, geo.plane(8, 8), glow(0xff6a1a, 0.17), x, -0.035, z, -Math.PI / 2)
  const bursts = createBursts(scene, x, z)
  const weather = createWeather({ yard: scene, office })
  const cat = createCat(scene)
  const still = matchMedia('(prefers-reduced-motion: reduce)')

  let life = 0
  let damp = 0
  return {
    scene,
    puffs,
    animate(delta, time) {
      life += delta
      const calm = still.matches ? 0.25 : 1
      const gust = Math.max(0, Math.sin(life * 0.9) * Math.sin(life * 2.3))
      const flicker = (jitter(life, 1) * 0.16 - gust * 0.14) * calm
      const sky = weather.update(delta, time, (1 + flicker) * (1 - damp * 0.2))
      damp = sky.rain
      floor.material.roughness = 0.95 - sky.wet * 0.5
      cat.update(delta, time, sky)
      fire.intensity = 70 * (0.98 + flicker) * (1 - damp * 0.18)
      fire.position.set(x + jitter(life * 0.8, 3) * 0.2 * calm, 2.1 + jitter(life * 0.7, 5) * 0.16 * calm, z + jitter(life * 0.9, 8) * 0.2 * calm)
      fire.color.lerpColors(DEEP, HOT, 0.6 + flicker * 2)
      spill.scale.setScalar((1 + flicker) * (1 - damp * 0.15))
      bursts.update(delta, damp)
      blaze.scale.setScalar(1 + flicker * 0.6)
      blaze.lookAt(blaze.position.x + 17, blaze.position.y + 40, blaze.position.z + 37)
      for (const { tongue, phase, height } of tongues) {
        const wave = 0.75 + Math.sin(time * 9 + phase) * 0.22 + Math.sin(time * 15 + phase * 3) * 0.12
        const reach = height * wave * 1.4 * (1 - damp * 0.22)
        tongue.scale.set(1.1 - wave * 0.25, reach, 1.1 - wave * 0.25)
        tongue.position.y = 1.05 + 0.45 * reach
        tongue.rotation.z = Math.sin(time * 6 + phase) * 0.18
      }
      for (let i = 0; i < SPARKS; i++) {
        const [offset, angle, speed] = seeds[i]
        const age = (time * 0.45 * speed + offset) % 1
        const reach = 0.15 + age * 0.9
        positions[i * 3] = x + Math.cos(angle + age * 3) * reach
        positions[i * 3 + 1] = 1.3 + age * 3.6
        positions[i * 3 + 2] = z + Math.sin(angle + age * 3) * reach
      }
      embers.attributes.position.needsUpdate = true
      smoke.forEach((puff, i) => {
        const age = (time * 0.16 + i / PUFFS) % 1
        puff.position.set(x + Math.sin(age * 5 + i) * 0.35 - age * 1.2, 2.2 + age * 4, z - age * 0.8)
        puff.scale.setScalar(0.7 + age * 2.3)
        puff.material.opacity = (0.42 + damp * 0.2) * Math.sin(age * Math.PI)
      })
      puffs.update(delta, 0.95 + flicker)
    },
  }
}
