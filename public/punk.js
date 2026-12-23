import * as THREE from 'three'
import { geo, solid, neon, glow, decal, put, css, canvasTexture, FONT } from './kit.js'
import { skull } from './art.js'
import { still, frame, temper, act, blinking, breathing } from './life.js'

const HAIR = [0xff2bd6, 0x39ff14, 0xb026ff, 0x00e5ff, 0xff6a00, 0xff1f3d, 0xf5f500, 0xf4f4f8]
const SKIN = [0xf2c9a1, 0xd9a074, 0xa9714b, 0x7a4f35]
const SUB = 0x00e5ff
const GREEN = 0x39ff14
const SUB_SCALE = 0.78
const HIP = 1.02
const SEAT = 0.72

const BLACK = solid(0x0b0b0f, 0.5, 0.3)
const STEEL = solid(0xc9ccd6, 0.25, 0.85)
const DENIM = solid(0x2b2f47, 0.85)

const PAPER = neon(0xf1e9da)
const FILTER = neon(0xd9822b)
const ASH = neon(0x8d8781)
const EMBER = neon(0xff6a1f)
const HOT = neon(0xffc24a)
const HALO = new THREE.SpriteMaterial({ map: glow(0xff7a22, 1).map, color: 0xff7a22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
const DRAG = { lift: -1.15, turn: -0.15, spread: -0.9, bend: -1.25 }
const HOLD = { lift: -0.3, bend: -1.15 }

const chain = new THREE.Quaternion()
const lean = new THREE.Quaternion()
const RIGHT_AXIS = new THREE.Vector3(1, 0, 0)
const source = new THREE.Vector3()
const ahead = new THREE.Vector3()

const patches = new Map()
function patch(color, variant) {
  const key = `${color}:${variant}`
  return patches.get(key) ?? patches.set(key, decal(canvasTexture(128, 128, ctx => {
    skull(ctx, 64, 44, 30, css(color))
    ctx.fillStyle = css(color)
    ctx.font = `28px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillText(['PUNK', 'ROOT', 'CAOS', 'NULL'][variant], 64, 118)
  }))).get(key)
}

function pivot(parent, x, y, z) {
  const group = new THREE.Group()
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

function spike(parent, radius, length, look, x, y, z, rx = 0, rz = 0) {
  return put(parent, geo.cone(radius, length, 6), look, x, y, z, rx, 0, rz)
}

function fin(head, look, x, lean) {
  for (let i = 0; i < 7; i++) {
    const angle = -1.2 + i * 0.38
    spike(head, 0.11, 0.55 - Math.abs(angle) * 0.13, look, x, Math.cos(angle) * 0.52, Math.sin(angle) * 0.5, angle, lean)
  }
}

const UP = new THREE.Vector3(0, 1, 0)
const HAIRSTYLES = [
  (head, look) => fin(head, look, 0, 0),
  (head, look) => {
    for (const [x, y, z] of [[0, 1, 0], [-0.75, 0.65, 0], [0.75, 0.65, 0], [0, 0.65, 0.7], [0, 0.55, -0.85], [-0.55, 0.65, -0.55], [0.55, 0.65, -0.55], [-0.4, 0.75, 0.45], [0.4, 0.75, 0.45]]) {
      const direction = new THREE.Vector3(x, y, z).normalize()
      spike(head, 0.11, 0.6, look, direction.x * 0.6, direction.y * 0.6, direction.z * 0.6).quaternion.setFromUnitVectors(UP, direction)
    }
  },
  (head, look) => {
    fin(head, look, -0.22, 0.4)
    fin(head, look, 0.22, -0.4)
  },
  (head, look) => {
    put(head, geo.sphere(0.445, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), look, 0, 0.02, 0)
    for (let i = 0; i < 5; i++) spike(head, 0.1, 0.5, look, 0.36, 0.14 - i * 0.07, 0.22 - i * 0.13, 0, -2.45)
    put(head, geo.box(0.5, 0.14, 0.12), look, 0.12, 0.3, 0.34, 0, 0, -0.35)
  },
]

const dimmed = new Map()
function dim(material) {
  return dimmed.get(material) ?? dimmed.set(material, new THREE.MeshStandardMaterial({
    color: material.color, map: material.map, transparent: material.transparent, depthWrite: material.depthWrite, roughness: 0.8,
  })).get(material)
}

export function takeOutside(person, outside) {
  person.group.traverse(object => {
    if (!object.isMesh && !object.isSprite) return
    if (object.userData.keep) return
    if (outside) {
      object.userData.indoor = object.material
      object.material = dim(object.material)
    } else if (object.userData.indoor) object.material = object.userData.indoor
  })
}

export function markOrigin(person, color) {
  for (const mark of person.marks ?? []) mark.removeFromParent()
  person.marks = []
  if (color === null) return
  const look = neon(color)
  person.marks.push(put(person.group, geo.torus(0.92, 0.075, 6, 32), look, 0, 0.07, 0, Math.PI / 2))
  for (const { shoulder } of person.arms) person.marks.push(put(shoulder, geo.box(0.26, 0.13, 0.29), look, 0, -0.16, 0))
  for (const mark of person.marks) mark.userData.keep = true
}

export const labelHeight = (agent, sit) => (3.35 - sit * 0.5) * (agent.parent ? 0.85 : 1)

const RESIDENT_STYLES = {
  mohawk: HAIRSTYLES[0],
  spikes: HAIRSTYLES[1],
  twin: HAIRSTYLES[2],
  side: HAIRSTYLES[3],
  long(head, look) {
    put(head, geo.sphere(0.46, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), look, 0, 0.03, -0.02)
    put(head, geo.box(0.72, 0.85, 0.2), look, 0, -0.3, -0.34, 0.08)
    for (const side of [-1, 1]) put(head, geo.capsule(0.11, 0.55, 3, 8), look, side * 0.41, -0.22, -0.08, 0, 0, side * 0.08)
    put(head, geo.box(0.5, 0.13, 0.12), look, -0.08, 0.32, 0.32, 0, 0, 0.3)
  },
  curly(head, look) {
    put(head, geo.sphere(0.455, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), look, 0, 0.03, -0.03)
    for (let i = 0; i < 90; i++) {
      const y = 1 - (i / 89) * 1.05
      const turn = i * 2.39996
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const x = Math.cos(turn) * ring
      const z = Math.sin(turn) * ring
      if ((z > 0.45 && y < 0.62) || (z > 0 && y < 0.3)) continue
      put(head, geo.sphere(0.075 + (i % 3) * 0.008, 6, 5), look, x * 0.45, y * 0.45 + 0.02, z * 0.45 - 0.02)
    }
  },
  wavy(head, look) {
    put(head, geo.sphere(0.452, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), look, 0, 0.03, -0.03)
    for (const [x, y, z, tilt] of [[-0.24, 0.4, 0.12, 0.5], [-0.08, 0.45, 0.18, 0.2], [0.1, 0.45, 0.18, -0.2], [0.25, 0.39, 0.12, -0.5], [-0.17, 0.46, -0.06, 0.3], [0.17, 0.46, -0.06, -0.3], [0, 0.48, -0.16, 0], [-0.34, 0.28, -0.1, 0.8], [0.34, 0.28, -0.1, -0.8], [-0.2, 0.3, -0.3, 0.4], [0.2, 0.3, -0.3, -0.4]]) put(head, geo.capsule(0.085, 0.13, 3, 8), look, x, y, z, Math.PI / 2 - 0.35, 0, tilt)
  },
  coils(head, look) {
    put(head, geo.sphere(0.47, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.6), look, 0, 0.05, -0.04)
    for (let i = 0; i < 110; i++) {
      const y = 1 - (i / 109) * 1.15
      const turn = i * 2.39996
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const x = Math.cos(turn) * ring
      const z = Math.sin(turn) * ring
      if ((z > 0.45 && y < 0.62) || (z > 0 && y < 0.3)) continue
      put(head, geo.sphere(0.095 + (i % 3) * 0.012, 6, 5), look, x * 0.5, y * 0.52 + 0.04, z * 0.5 - 0.03)
    }
  },
  crop(head, look) {
    put(head, geo.sphere(0.432, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.5), look, 0, 0.012, -0.015)
    for (let i = 0; i < 40; i++) {
      const y = 1 - (i / 39) * 0.32
      const turn = i * 2.39996
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      put(head, geo.sphere(0.06, 6, 5), look, Math.cos(turn) * ring * 0.43, y * 0.44 + 0.02, Math.sin(turn) * ring * 0.43 + 0.02)
    }
  },
  short(head, look) {
    put(head, geo.sphere(0.445, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2.7), look, 0, 0.03, -0.02)
    put(head, geo.box(0.42, 0.11, 0.14), look, 0.02, 0.35, 0.28, -0.3)
  },
}

export function createPunk(agent, seed, look = {}) {
  const sub = Boolean(agent.parent)
  const group = new THREE.Group()
  const body = pivot(group, 0, 0, 0)
  const color = look.hairColor ?? HAIR[seed % HAIR.length]
  const hair = solid(color, 0.55, 0, 0.45)
  const skin = solid(look.skin ?? SKIN[(seed >>> 3) % SKIN.length], 0.7)
  const jacket = look.outfit !== undefined ? solid(look.outfit, 0.45, 0.35, 0.16) : sub ? solid(0x14465a, 0.7, 0, 0.3) : solid([0x302d3b, 0x3a2030, 0x23303a][(seed >>> 7) % 3], 0.32, 0.55, 0.12)
  const accent = sub ? SUB : look.trim ?? color
  const trim = neon(accent)
  const tee = Boolean(look.tee)

  const hips = pivot(body, 0, HIP, 0)
  put(hips, geo.box(0.66, 0.24, 0.42), DENIM, 0, 0, 0)
  put(hips, geo.box(0.7, 0.09, 0.46), BLACK, 0, 0.1, 0)
  for (let i = -2; i <= 2; i++) put(hips, geo.box(0.06, 0.06, 0.04), STEEL, i * 0.13, 0.1, 0.25)
  put(hips, geo.torus(0.2, 0.022, 5, 14, Math.PI), STEEL, 0.2, 0.02, 0.23, 0, 0, Math.PI)

  const legs = [-0.2, 0.2].map(x => {
    const thigh = pivot(hips, x, 0, 0)
    put(thigh, geo.box(0.27, 0.52, 0.3), DENIM, 0, -0.24, 0)
    put(thigh, geo.box(0.2, 0.05, 0.02), solid(0x9aa0b8, 0.9), 0.02, -0.34, 0.155)
    const knee = pivot(thigh, 0, -0.48, 0)
    put(knee, geo.box(0.24, 0.34, 0.27), DENIM, 0, -0.14, 0)
    put(knee, geo.box(0.3, 0.3, 0.34), BLACK, 0, -0.38, 0.01)
    put(knee, geo.box(0.31, 0.16, 0.5), BLACK, 0, -0.45, 0.09)
    put(knee, geo.box(0.33, 0.05, 0.52), trim, 0, -0.52, 0.09)
    put(knee, geo.box(0.32, 0.04, 0.36), STEEL, 0, -0.3, 0.01)
    return { thigh, knee }
  })

  const torso = pivot(hips, 0, 0.1, 0)
  put(torso, geo.capsule(0.36, 0.36, 6, 16), jacket, 0, 0.45, 0)
  put(torso, geo.box(0.86, 0.24, 0.46), jacket, 0, 0.72, 0)
  if (tee) {
    put(torso, geo.box(0.24, 0.09, 0.02), neon(GREEN), -0.02, 0.6, 0.365, 0, 0, 0.12)
    put(torso, geo.box(0.18, 0.04, 0.02), neon(0xff2bd6), 0.02, 0.52, 0.365, 0, 0, -0.1)
  } else {
    put(torso, geo.box(0.2, 0.55, 0.04), solid(sub ? 0x0b0b0f : 0xe8e8ee, 0.9), 0, 0.5, 0.35)
    for (const x of [-0.16, 0.16]) put(torso, geo.box(0.08, 0.55, 0.05), trim, x, 0.55, 0.36, 0, 0, x * 1.7)
    put(torso, geo.plane(0.54, 0.54), patch(accent, seed % 4), 0, 0.55, -0.375, 0, Math.PI)
    if (!sub) for (let i = -3; i <= 3; i++) put(torso, geo.sphere(0.025, 6, 6), STEEL, i * 0.11, 0.84, -0.22)
  }
  put(torso, geo.torus(0.19, 0.06, 6, 16), sub ? jacket : BLACK, 0, 0.87, 0, Math.PI / 2)

  const arms = [-0.52, 0.52].map(x => {
    const shoulder = pivot(torso, x, 0.74, 0)
    put(shoulder, geo.sphere(0.15, 10, 8), jacket, 0, 0, 0)
    put(shoulder, geo.box(0.2, 0.42, 0.23), jacket, 0, -0.2, 0)
    if (!sub && !tee) for (const [dx, dz] of [[-0.07, 0.04], [0.07, -0.04], [0, 0]]) spike(shoulder, 0.055, 0.22, STEEL, dx, 0.2, dz, 0, -dx * 3)
    const elbow = pivot(shoulder, 0, -0.4, 0)
    put(elbow, geo.box(tee ? 0.15 : 0.18, 0.34, tee ? 0.17 : 0.2), tee ? skin : jacket, 0, -0.14, 0)
    if (!tee) put(elbow, geo.box(0.21, 0.08, 0.23), STEEL, 0, -0.3, 0)
    const hand = pivot(elbow, 0, -0.38, 0)
    put(hand, geo.box(0.17, 0.13, 0.13), BLACK, 0, -0.03, 0)
    const fingers = [-0.055, 0, 0.055].map(dx => put(hand, geo.box(0.045, 0.14, 0.05), skin, dx, -0.14, 0.02))
    put(hand, geo.box(0.05, 0.1, 0.05), skin, -Math.sign(x) * 0.1, -0.06, 0.04)
    return { shoulder, elbow, hand, fingers }
  })

  const head = pivot(torso, 0, 1.21, 0)
  head.scale.setScalar(0.86)
  put(head, geo.cylinder(0.13, 0.14, 0.2, 8), skin, 0, -0.36, 0)
  put(head, geo.sphere(0.42, 20, 16), skin, 0, 0, 0)
  for (const x of [-0.42, 0.42]) {
    put(head, geo.sphere(0.09, 8, 8), skin, x, -0.02, 0)
    put(head, geo.torus(0.055, 0.015, 5, 10), STEEL, x * 1.08, -0.12, 0, 0, Math.PI / 2)
  }
  const eyes = []
  if (sub) {
    put(head, geo.box(0.62, 0.15, 0.12), BLACK, 0, 0.04, 0.38)
    eyes.push(put(head, geo.box(0.52, 0.06, 0.02), neon(SUB), 0, 0.04, 0.45))
  } else {
    for (const x of [-0.15, 0.15]) {
      put(head, geo.box(0.18, 0.09, 0.04), BLACK, x, 0.03, 0.39)
      eyes.push(put(head, geo.sphere(0.035, 8, 8), neon(0xffffff), x, 0.03, 0.42))
      put(head, geo.box(0.2, 0.045, 0.05), BLACK, x, 0.13, 0.39, 0, 0, x * 1.3)
    }
    put(head, geo.sphere(0.028, 6, 6), STEEL, 0.06, -0.08, 0.42)
  }
  if (look.glasses) {
    for (const x of [-0.15, 0.15]) put(head, geo.torus(0.115, 0.022, 6, 18), STEEL, x, 0.03, 0.45)
    put(head, geo.box(0.07, 0.018, 0.018), STEEL, 0, 0.05, 0.45)
    for (const x of [-0.34, 0.34]) put(head, geo.box(0.018, 0.018, 0.3), STEEL, x, 0.04, 0.3, 0, -x * 0.9)
  }
  if (look.beard) {
    for (const side of [-1, 1]) put(head, geo.box(0.12, 0.035, 0.04), hair, side * 0.06, -0.135, 0.4, 0, side * 0.15, -side * 0.18)
    put(head, geo.box(0.17, 0.11, 0.08), hair, 0, -0.3, 0.29, 0.5)
  }
  if (look.beard === 'full') {
    put(head, geo.sphere(0.432, 20, 8, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.66, Math.PI * 0.26), hair, 0, 0, 0)
    for (const side of [-1, 1]) put(head, geo.box(0.06, 0.26, 0.11), hair, side * 0.375, -0.13, 0.13, 0, side * 0.5)
  }
  const mouth = put(head, geo.box(0.17, 0.035, 0.03), BLACK, 0, -0.19, 0.38)
  const style = RESIDENT_STYLES[look.hairStyle] ?? HAIRSTYLES[(seed >>> 5) % HAIRSTYLES.length]
  style(head, hair)

  const mug = pivot(arms[1].hand, 0, -0.12, 0.1)
  put(mug, geo.cylinder(0.09, 0.08, 0.2, 10), solid(color, 0.4, 0.4, 0.4), 0, 0, 0)
  const cigarette = pivot(arms[1].hand, -0.05, -0.17, 0.05)
  const tip = put(cigarette, geo.sphere(0.06, 8, 8), EMBER, 0, 0, 0.32)
  const ember = new THREE.Sprite(HALO)
  ember.position.set(0, 0, 0.33)
  cigarette.add(ember)
  for (const part of [
    put(cigarette, geo.cylinder(0.042, 0.042, 0.13, 8), FILTER, 0, 0, -0.045, Math.PI / 2),
    put(cigarette, geo.cylinder(0.038, 0.038, 0.26, 8), PAPER, 0, 0, 0.15, Math.PI / 2),
    put(cigarette, geo.cylinder(0.039, 0.039, 0.035, 8), ASH, 0, 0, 0.285, Math.PI / 2),
    tip,
    ember,
  ]) part.userData.keep = true
  cigarette.visible = false
  const book = pivot(torso, 0, 0.36, 0.72)
  book.rotation.x = 0.7
  for (const side of [-0.19, 0.19]) put(book, geo.box(0.36, 0.46, 0.04), solid(0xe0d8ec, 0.9), side, 0, 0, 0, -side * 1.4)
  put(book, geo.box(0.76, 0.5, 0.02), solid(color, 0.6, 0, 0.3), 0, 0, -0.07)

  const phone = pivot(arms[1].hand, -0.02, -0.12, 0.09)
  put(phone, geo.box(0.13, 0.34, 0.06), BLACK, 0, 0, 0)
  put(phone, geo.box(0.09, 0.24, 0.02), neon(GREEN), 0, 0, 0.035)
  phone.visible = false

  if (sub) {
    body.scale.setScalar(SUB_SCALE)
    put(group, geo.torus(0.72, 0.045, 6, 28), neon(SUB), 0, 0.05, 0, Math.PI / 2)
  }

  return { group, body, hips, torso, head, eyes, mouth, temper: temper(seed), partner: null, settled: false, legs, arms, mug, book, cigarette, phone, tip, ember, smoking: false, wisp: 0, breath: 0, scale: sub ? SUB_SCALE : 1 }
}

const POSES = {
  stand: { lean: 0, head: 0, shoulder: 0.05, elbow: -0.15, spread: 0.06 },
  type: { lean: 0.12, head: 0.05, shoulder: -0.55, elbow: -1.05, spread: 0.02 },
  read: { lean: 0.02, head: 0.3, shoulder: -0.45, elbow: -1.25, spread: -0.1 },
  sit: { lean: -0.03, head: 0, shoulder: -0.35, elbow: -0.9, spread: 0.08 },
  lounge: { lean: -0.22, head: 0.08, shoulder: -0.15, elbow: -0.8, spread: 0.2 },
  smoke: { lean: -0.04, head: 0.02, shoulder: 0, elbow: -0.3, spread: 0.1 },
  drink: { lean: -0.03, head: -0.05, shoulder: 0, elbow: -0.3, spread: 0.08 },
}

const mix = (value, target) => value + (target - value) * 0.2

function level({ shoulder, elbow }, object, pitch) {
  chain.copy(shoulder.quaternion).multiply(elbow.quaternion).invert()
  object.quaternion.copy(chain).multiply(lean.setFromAxisAngle(RIGHT_AXIS, pitch))
}

function smoke(person, puffs, delta, dragging, exhaling) {
  const { cigarette, tip, head, scale } = person
  tip.getWorldPosition(source)
  if (still.matches) {
    for (let i = 0; i < 3; i++) puffs.mark(source.x + (i % 2) * 0.1, source.y + 0.22 + i * 0.36, source.z, (0.3 + i * 0.2) * scale, 0.7 - i * 0.18)
    return
  }
  person.wisp += delta * (dragging ? 2 : 6)
  if (person.wisp >= 1) {
    person.wisp %= 1
    puffs.emit(person, source, (Math.random() - 0.5) * 0.12, 0.8 + Math.random() * 0.25, (Math.random() - 0.5) * 0.12, 2.8, 0.16 * scale, 0.7 * scale, 0.6)
  }
  person.breath = exhaling ? person.breath + delta * 15 : 0
  if (person.breath < 1) return
  person.breath %= 1
  head.updateWorldMatrix(true, false)
  head.localToWorld(source.set(0, -0.19, 0.46))
  head.localToWorld(ahead.set(0, -0.3, 1.46)).sub(source).normalize()
  const push = 1.3 + Math.random() * 0.5
  puffs.emit(person, source, ahead.x * push + (Math.random() - 0.5) * 0.25, ahead.y * push + 0.55, ahead.z * push + (Math.random() - 0.5) * 0.25, 2.4, 0.22 * scale, (1.05 + Math.random() * 0.4) * scale, 0.48)
}

export function animate(person, time, delta, puffs) {
  const { hips, torso, head, eyes, mouth, legs, arms, mug, book, cigarette, tip, ember, body, sit, walking, pose, seed, scale } = person
  const upright = pose === 'stand' || pose === 'drink' || pose === 'smoke'
  const settled = !walking && !person.path.length && (sit > 0.98 || upright)
  const active = walking ? POSES.stand : sit > 0 || upright ? POSES[pose] : POSES.stand
  const stride = walking ? Math.sin(time * 10 + seed) : 0
  person.settled = settled

  const smoking = pose === 'smoke' && !walking && !person.path.length && !person.onCall && person.group.visible
  const breath = (time + (seed % 11)) % 7
  const dragging = smoking && !still.matches && breath < 1.8
  const exhaling = smoking && !still.matches && breath > 2.3 && breath < 3.3

  act(person, time, active, settled)

  hips.position.y = HIP - (HIP - SEAT) * sit
  hips.rotation.y = mix(hips.rotation.y, frame.swivel)
  body.position.y = sit * SEAT * (1 - scale) + (walking ? Math.abs(Math.cos(time * 10 + seed)) * 0.08 : 0)
  for (let i = 0; i < legs.length; i++) {
    const { thigh, knee } = legs[i]
    const swing = i ? -stride : stride
    thigh.rotation.x = -1.52 * sit + swing * 0.65
    knee.rotation.x = 1.52 * sit + Math.max(0, -swing) * 0.9
    thigh.rotation.z = pose === 'lounge' ? (i ? 0.1 : -0.1) * sit : 0
  }
  const air = breathing(person, time)
  torso.rotation.x = mix(torso.rotation.x, frame.lean * (sit || (settled ? 1 : 0)) + (walking ? 0.08 : 0))
  torso.scale.set(1 + air * 0.012, 1 + air * 0.018, 1 + air * 0.03)

  head.rotation.x = mix(head.rotation.x, frame.headX - (exhaling ? 0.28 : 0))
  head.rotation.y = mix(head.rotation.y, dragging || (smoking && still.matches) ? 0 : frame.headY)
  const shut = blinking(person, time) ? 0.12 : 1
  for (let i = 0; i < eyes.length; i++) eyes[i].scale.y = shut
  mouth.scale.y = frame.mouth

  const coffee = !walking && !person.onCall && (pose === 'drink' || (pose === 'lounge' && person.room === 'idle' && settled && seed % 3 > 0))
  const sipping = coffee && settled && !still.matches && (time * person.temper.pace + person.temper.offset) % 8 < 1.6
  for (let i = 0; i < arms.length; i++) {
    const { shoulder, elbow, hand, fingers } = arms[i]
    const target = frame.arms[i]
    let { lift, bend, turn, spread } = target
    if (walking) lift += (i ? stride : -stride) * 0.55
    if (coffee && i) {
      lift = sipping ? -0.75 : -0.15
      bend = sipping ? -1.7 : -1.3
      spread = sipping ? -0.28 : 0.08
      turn = 0
    }
    if (smoking && i) {
      if (dragging) ({ lift, turn, spread, bend } = DRAG)
      else ({ lift, bend } = HOLD)
    }
    const phoning = person.onCall && !walking && i
    if (phoning) {
      lift = -0.75
      bend = -1.95
    }
    shoulder.rotation.x = mix(shoulder.rotation.x, lift)
    shoulder.rotation.y = mix(shoulder.rotation.y, turn)
    shoulder.rotation.z = phoning ? -0.12 : mix(shoulder.rotation.z, spread)
    elbow.rotation.x = mix(elbow.rotation.x, bend)
    hand.rotation.x = target.wrist
    for (let f = 0; f < fingers.length; f++) fingers[f].rotation.x = target.tap ? -0.5 - Math.max(0, Math.sin(time * 21 + f * 2.1 + i * 3 + seed)) * 0.6 * target.tap : 0
  }
  person.phone.visible = Boolean(person.onCall) && !walking
  person.smoking = smoking
  cigarette.visible = smoking
  if (smoking) {
    level(arms[1], cigarette, dragging ? 0.12 : -0.35)
    const heat = dragging ? 1 : 0.35 + (still.matches ? 0 : Math.sin(time * 5 + seed) * 0.08)
    tip.material = heat > 0.8 ? HOT : EMBER
    tip.scale.setScalar(0.9 + heat * 0.4)
    ember.scale.setScalar(0.18 + heat * 0.34)
    smoke(person, puffs, delta, dragging, exhaling)
  }
  mug.visible = coffee
  if (coffee) level(arms[1], mug, sipping ? -0.6 : 0)
  book.visible = pose === 'read' && sit > 0.9
}
