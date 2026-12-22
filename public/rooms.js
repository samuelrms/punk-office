import * as THREE from 'three'
import { ROOMS } from './nav.js'
import { PINK, GREEN, CYAN, YELLOW, PURPLE, geo, solid, neon, decal, put } from './kit.js'
import { scrawlTexture } from './art.js'
import { createSprites, createPools } from './light.js'
import { SCREEN_GLOW } from './screens.js'

const still = matchMedia('(prefers-reduced-motion: reduce)')

const flicker = (t, seed) => (Math.sin(t * 2.3 + seed) + Math.sin(t * 5.7 + seed * 3) > 1.45 && Math.sin(t * 47) > 0 ? 0.25 : 1)
const breathe = (t, speed, depth, seed = 0) => 1 - depth + depth * Math.sin(t * speed + seed)
const heartbeat = t => 0.55 + 0.45 * Math.max(Math.pow(Math.sin(t * 3.4), 8), Math.pow(Math.sin(t * 3.4 - 0.7), 8) * 0.7)

export const AMBIENCE = {
  reading: { color: 0xffa646, power: 230, height: 3.6, wave: t => breathe(t, 0.7, 0.02) },
  coding: { color: 0xa6dcff, power: 270, height: 5, wave: () => 1 },
  running: { color: 0xff8a3a, power: 240, height: 4.4, wave: t => flicker(t, 2) * 0.3 + 0.7 },
  thinking: { color: 0xffdf6e, power: 230, height: 4.2, wave: t => breathe(t, 0.9, 0.08) },
  meeting: { color: 0xbd7bff, power: 250, height: 4.6, wave: t => breathe(t, 1.3, 0.12) },
  external: { color: 0x5c8cff, power: 280, height: 4.6, wave: t => breathe(t, 2.2, 0.06) },
  waiting: { color: 0xff5a62, power: 230, height: 4, wave: (t, occupied) => (occupied ? heartbeat(t) * 0.5 + 0.6 : 0.85) },
  idle: { color: 0xffa9c4, power: 230, height: 3.9, wave: () => 1 },
}

const BRASS = solid(0xc9a227, 0.35, 0.85)
const POLE = solid(0x1c1b23, 0.6, 0.3)
const CABLE = solid(0x0c0c11, 0.5, 0.3)

export function createAmbience(scene, statics, lamps, monitors) {
  const dots = []
  const pools = []
  const movers = []
  const signs = []
  const dot = (x, y, z, size, tone, power, motion) => {
    dots.push({ at: [x, y, z], size: [size, size], tone, power, motion })
    return dots.length - 1
  }
  const pool = (x, z, w, d, tone, power, motion) => pools.push({ at: [x, 0.02, z], size: [w, d], tone, power, motion })
  const mover = step => movers.push(step)

  const festoon = (x0, z0, x1, z1, y, count, tones, speed) => {
    for (let i = 0; i <= count; i++) {
      const k = i / count
      const sag = Math.sin(((k * 3) % 1) * Math.PI) * 0.22
      const x = x0 + (x1 - x0) * k
      const z = z0 + (z1 - z0) * k
      put(statics, geo.sphere(0.055, 6, 6), neon(tones[i % tones.length]), x, y - sag, z)
      dot(x, y - sag, z, 0.34, tones[i % tones.length], 0.6, t => breathe(t, speed, 0.3, i * 1.7))
    }
  }

  const floorLamp = (x, z, tone) => {
    put(statics, geo.cylinder(0.2, 0.24, 0.07, 10), POLE, x, 0.04, z)
    put(statics, geo.cylinder(0.03, 0.03, 1.9, 6), BRASS, x, 1, z)
    put(statics, geo.cone(0.34, 0.4, 12), neon(0xffc56e), x, 2.05, z)
    dot(x, 1.85, z, 1, tone, 0.55, t => breathe(t, 1.1, 0.04, x))
    pool(x, z, 2.8, 2.8, tone, 0.3)
  }

  const tube = (x, y, z, length, tone, motion, upright = false) => {
    put(statics, geo.cylinder(0.05, 0.05, length, 6), neon(tone), x, y, z, upright ? 0 : Math.PI / 2)
    for (let i = -1; i <= 1; i++) dot(x, y + (upright ? (i * length) / 3 : 0), z + (upright ? 0 : (i * length) / 3), 0.85, tone, 0.35, motion)
  }

  const neonSign = (text, tone, x, y, z, width, seed) => {
    const material = decal(scrawlTexture(text, tone)).clone()
    put(scene, geo.plane(width, width / 4), material, x, y, z, 0, Math.PI / 2)
    signs.push({ material, base: 1, wave: t => flicker(t, seed) })
    dot(x + 0.1, y, z, width * 0.6, tone, 0.28, t => flicker(t, seed))
  }

  const builders = {
    reading({ x, z }) {
      put(statics, geo.box(9.6, 0.008, 7.6), solid(0x3a1620, 0.95), x, 0.004, z - 0.1)
      put(statics, geo.box(9.9, 0.006, 7.9), solid(0x8a6a2a, 0.9), x, 0.003, z - 0.1)
      for (const [dx, dz] of [[-4.95, -4.35], [4.95, -4.35], [4.9, 0.6]]) floorLamp(x + dx, z + dz, 0xffa646)
      for (const [dx, dz, n] of [[-4.85, 0.1, 6], [-4.8, -2.9, 4], [4.85, 3, 5]])
        for (let i = 0; i < n; i++) put(statics, geo.box(0.55, 0.11, 0.4), solid([0x7a1f55, 0x1f5a3a, 0x3a2a7a, 0x6a5010][i % 4], 0.8), x + dx, 0.07 + i * 0.115, z + dz, 0, i * 0.4)
    },
    coding({ x, z }) {
      for (const dx of [-4.95, 4.95]) tube(x + dx, 1.3, z - 4.6, 2.3, 0xbfe8ff, t => breathe(t, 1.6, 0.04, dx), true)
      put(statics, geo.sphere(0.34, 14, 10), solid(0xf5d300, 0.4, 0, 0.35), x + 4.85, 0.36, z + 0.6)
      put(statics, geo.sphere(0.21, 12, 8), solid(0xf5d300, 0.4, 0, 0.35), x + 4.78, 0.8, z + 0.68)
      put(statics, geo.cone(0.08, 0.2, 8), neon(0xff6a00), x + 4.66, 0.77, z + 0.86, Math.PI / 2, 0, 0.5)
      let can = 0
      for (let level = 0; level < 3; level++)
        for (let i = 0; i < 3 - level; i++) put(statics, geo.cylinder(0.11, 0.11, 0.26, 8), solid([0x00a8c0, 0x2d7dff, 0x8b8fa0][can++ % 3], 0.3, 0.7, 0.2), x - 4.85, 0.14 + level * 0.27, z - 1.3 + i * 0.24 + level * 0.12)
      for (const dx of [-1.7, 1.7]) {
        put(statics, geo.box(0.06, 0.012, 8.4), neon(0x0b6f7d), x + dx, 0.012, z - 0.2)
        for (let i = 0; i < 3; i++) {
          const index = dot(0, 0, 0, 0.3, CYAN, 0.55)
          mover((t, sprites) => sprites.move(index, x + dx, 0.08, z - 4.4 + ((t * 1.1 + i * 2.8 + dx) % 8.4 + 8.4) % 8.4))
        }
      }
    },
    running({ x, z }) {
      for (let i = 0; i < 16; i++) put(statics, geo.box(0.32, 0.012, 0.32), i % 2 ? neon(0xb08a00) : CABLE, x - 4.8 + i * 0.64, 0.012, z - 4.35, 0, Math.PI / 4)
      for (const [dx, dz, turn, length] of [[-4.7, -1.6, 0.08, 4.6], [-4.45, -1, -0.12, 3.4], [4.6, -3.2, 0.2, 2.2]])
        put(statics, geo.box(0.07, 0.05, length), CABLE, x + dx, 0.03, z + dz, 0, turn)
      tube(x - 5.05, 1.75, z + 0.6, 2.6, 0xff9a3a, t => flicker(t, 5))
      tube(x - 5.05, 1.75, z - 2.8, 2.6, 0xff9a3a, t => flicker(t, 11))
      const bx = x + 4.85
      const bz = z + 0.6
      put(statics, geo.cylinder(0.16, 0.2, 0.9, 8), POLE, bx, 0.45, bz)
      put(statics, geo.sphere(0.17, 10, 8), neon(0xff6a00), bx, 1, bz)
      dot(bx, 1.05, bz, 0.9, 0xff6a00, 0.6, t => breathe(t, 5, 0.3))
      for (const turn of [0, Math.PI]) {
        const index = pools.length
        pool(bx, bz, 1.8, 1.8, 0xff6a00, 0.45)
        mover((t, sprites, floor) => floor.move(index, bx + Math.cos(t * 2.6 + turn) * 1.05, 0.022, bz + Math.sin(t * 2.6 + turn) * 1.05, 1.8, 1.8))
      }
    },
    thinking({ x, z }) {
      festoon(x - 4.9, z - 5.12, x + 4.9, z - 5.12, 2.75, 21, [0xffe27a, 0xfff2c4], 1.4)
      festoon(x - 5.12, z - 4.6, x - 5.12, z + 4.6, 2.75, 18, [0xffe27a, 0xfff2c4], 1.4)
      for (const [dx, dz, tone] of [[4.9, -4.4, PINK], [-4.9, -4.4, GREEN]]) {
        put(statics, geo.cylinder(0.14, 0.26, 0.35, 10), BRASS, x + dx, 0.18, z + dz)
        put(statics, geo.cylinder(0.12, 0.17, 1.1, 10, 1, true), solid(0x5a4a70, 0.15, 0.6, 0.5), x + dx, 0.9, z + dz)
        put(statics, geo.cone(0.16, 0.22, 10), BRASS, x + dx, 1.56, z + dz)
        pool(x + dx, z + dz, 2.2, 2.2, tone, 0.28, t => breathe(t, 0.8, 0.2, dx))
        for (let i = 0; i < 3; i++) {
          const index = dot(x + dx, 0.9, z + dz, 0.42 - i * 0.07, tone, 0.85)
          mover((t, sprites) => sprites.move(index, x + dx, 0.9 + Math.sin(t * (0.5 + i * 0.17) + i * 2 + dx) * 0.45, z + dz + 0.05))
        }
      }
      for (let i = 0; i < 14; i++) put(statics, geo.box(0.04, 0.3, 0.3), neon([0xd8d000, 0xd84ab8, 0x2fbf9a][i % 3]), x - 5.08, 0.85 + (i % 2) * 0.38, z + 1.4 + Math.floor(i / 2) * 0.44, (i % 5) * 0.06 - 0.12)
    },
    meeting({ x, z }) {
      const centre = z - 0.3
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.35, 1.7, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: PURPLE, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
      beam.position.set(x, 1.95, centre)
      scene.add(beam)
      signs.push({ material: beam.material, base: 0.09, wave: t => breathe(t, 2.1, 0.25) * flicker(t, 8) })
      put(statics, geo.torus(2.35, 0.05, 6, 40), neon(PURPLE), x, 0.03, centre, Math.PI / 2)
      pool(x, centre, 7.5, 7.5, PURPLE, 0.24, t => breathe(t, 1.3, 0.3))
      for (let i = 0; i < 10; i++) {
        const index = dot(x, 2, centre, 0.3, i % 2 ? CYAN : PURPLE, 0.7)
        mover((t, sprites) => {
          const angle = t * 0.5 + (i / 10) * Math.PI * 2
          sprites.move(index, x + Math.cos(angle) * 1.15, 2 + Math.sin(angle * 3 + t) * 0.18, centre + Math.sin(angle) * 1.15)
        })
      }
      for (const dx of [-4.9, 4.9]) tube(x + dx, 1.2, z - 4.6, 2.1, PURPLE, t => breathe(t, 1.3, 0.3, dx), true)
    },
    external({ x, z }) {
      const dx = x + 4.8
      const dz = z + 0.6
      put(statics, geo.cylinder(0.06, 0.1, 1.2, 8), POLE, dx, 0.6, dz)
      put(statics, geo.cone(0.6, 0.28, 18, 1, true), solid(0x8b8fa0, 0.3, 0.8, 0.25), dx, 1.4, dz, Math.PI - 0.7, 0, 0.5)
      put(statics, geo.sphere(0.08, 8, 8), neon(CYAN), dx - 0.2, 1.68, dz + 0.25)
      for (let i = 0; i < 3; i++) dot(dx - 0.2, 1.68, dz + 0.25, 0.5 + i * 0.45, CYAN, 0.55, t => Math.max(0, Math.sin(t * 3 - i * 1.1)))
      const ax = x - 4.95
      const az = z - 4.5
      put(statics, geo.cylinder(0.035, 0.06, 2.7, 6), solid(0x8b8fa0, 0.3, 0.8), ax, 1.35, az)
      for (const y of [1.7, 2.1, 2.45]) put(statics, geo.box(0.7 - (y - 1.7) * 0.5, 0.035, 0.035), solid(0x8b8fa0, 0.3, 0.8), ax, y, az)
      put(statics, geo.sphere(0.08, 8, 8), neon(0xff2e4d), ax, 2.75, az)
      dot(ax, 2.75, az, 0.75, 0xff2e4d, 0.8, t => (Math.sin(t * 3.1) > 0.6 ? 1 : 0.1))
      for (const lane of [-1.7, 1.7]) {
        put(statics, geo.box(0.09, 0.012, 8.8), neon(0x1d4fb0), x + lane, 0.012, z - 0.4)
        for (let i = 0; i < 4; i++) {
          const index = dot(0, 0, 0, 0.42, i % 2 ? CYAN : 0x2d7dff, 0.85)
          mover((t, sprites) => sprites.move(index, x + lane, 0.1, z - 4.8 + ((t * (lane > 0 ? 3 : -3) + i * 2.2) % 8.8 + 8.8) % 8.8))
        }
      }
    },
    waiting({ x, z }) {
      put(statics, geo.box(1.5, 0.008, 1.3), solid(0x5a0f18, 0.95), x + 4.3, 0.005, z)
      for (const side of [-0.85, 0.85]) {
        for (const at of [3.35, 4.85]) {
          put(statics, geo.cylinder(0.18, 0.2, 0.05, 10), BRASS, x + at, 0.03, z + side)
          put(statics, geo.cylinder(0.035, 0.035, 0.95, 6), BRASS, x + at, 0.5, z + side)
          put(statics, geo.sphere(0.07, 8, 8), BRASS, x + at, 1, z + side)
        }
        put(statics, geo.box(1.5, 0.08, 0.06), solid(0xa01530, 0.8, 0, 0.3), x + 4.1, 0.86, z + side)
      }
      const sx = x + 4.6
      const sz = z - 2.5
      put(statics, geo.cylinder(0.3, 0.34, 0.06, 10), POLE, sx, 0.03, sz)
      put(statics, geo.cylinder(0.05, 0.05, 1.2, 6), BRASS, sx, 0.62, sz)
      put(statics, geo.box(1.32, 0.88, 0.1), CABLE, sx, 1.62, sz)
      const screen = monitors.get('ticket')
      put(scene, geo.plane(1.2, 0.76), screen.material, sx, 1.62, sz + 0.06)
      signs.push({ screen })
      dot(sx, 1.62, sz + 0.1, 1.5, SCREEN_GLOW.ticket, 0.3, t => breathe(t, 2, 0.15))
      neonSign('AGUARDE', 0xff2e4d, x - 5.12, 2.75, z - 1.6, 3.4, 1)
      pool(x, z, 9, 9, 0xff2e4d, 0.2, (t, occupied) => (occupied ? heartbeat(t) : 0.3))
    },
    idle({ x, z }) {
      festoon(x - 4.9, z - 5.12, x + 4.9, z - 5.12, 2.5, 18, [PINK, YELLOW, CYAN, GREEN], 2.2)
      neonSign('CAFÉ', 0xffb86b, x - 5.12, 2.75, z - 3.3, 3.2, 3)
      pool(x - 1.4, z - 3.9, 3.4, 2.4, 0xffb86b, 0.35)
      put(statics, geo.box(7, 0.008, 4.6), solid(0x3a1a3a, 0.95), x + 0.2, 0.004, z)
      for (let i = 0; i < 5; i++) {
        const index = dot(x - 1.4, 2.2, z - 4.55, 0.36, 0xbfb6c8, 0.3)
        mover((t, sprites) => {
          const age = (t * 0.35 + i / 5) % 1
          sprites.move(index, x - 1.4 + Math.sin(age * 5 + i) * 0.12, 1.45 + age * 1.2, z - 4.45)
          sprites.tint(index, 0xbfb6c8, 0.32 * Math.sin(age * Math.PI))
        })
      }
      ;[PINK, CYAN, YELLOW].forEach((tone, i) => {
        const index = pools.length
        pool(x, z, 2.4, 2.4, tone, 0.2)
        mover((t, sprites, floor) => floor.move(index, x + Math.cos(t * 0.6 + i * 2.1) * 3, 0.022, z + Math.sin(t * 0.6 + i * 2.1) * 2.4, 2.4, 2.4))
      })
    },
  }

  for (const [key, room] of Object.entries(ROOMS)) builders[key](room)

  let sprites = null
  let floor = null
  const paint = (t, occupied) => {
    movers.forEach(step => step(t, sprites, floor))
    dots.forEach(({ tone, power, motion }, i) => motion && sprites.tint(i, tone, power * motion(t)))
    pools.forEach(({ tone, power, motion }, i) => motion && floor.tint(i, tone, power * motion(t, occupied)))
    for (const sign of signs) if (sign.material) sign.material.opacity = sign.base * sign.wave(t)
    for (const [key, { light, look }] of Object.entries(lamps)) light.intensity = look.power * look.wave(t, key === 'waiting' && occupied)
  }

  return {
    start() {
      sprites = createSprites(scene, dots)
      floor = createPools(scene, pools)
      dots.forEach(({ tone, power }, i) => sprites.tint(i, tone, power))
      pools.forEach(({ tone, power }, i) => floor.tint(i, tone, power))
      paint(0, false)
    },
    animate(time, busy) {
      for (const sign of signs) if (sign.screen) sign.screen.used = true
      if (still.matches) return
      let occupied = false
      for (const id of busy) occupied ||= id.startsWith('waiting:')
      paint(time, occupied)
    },
  }
}
