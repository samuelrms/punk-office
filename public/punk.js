import * as THREE from 'three'
import { geo, solid, neon, glow, decal, put, css, canvasTexture, FONT } from './kit.js'
import { skull } from './art.js'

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

export function createPunk(agent, seed) {
  const sub = Boolean(agent.parent)
  const group = new THREE.Group()
  const body = pivot(group, 0, 0, 0)
  const color = HAIR[seed % HAIR.length]
  const hair = solid(color, 0.55, 0, 0.45)
  const skin = solid(SKIN[(seed >>> 3) % SKIN.length], 0.7)
  const jacket = sub ? solid(0x14465a, 0.7, 0, 0.3) : solid([0x302d3b, 0x3a2030, 0x23303a][(seed >>> 7) % 3], 0.32, 0.55, 0.12)
  const trim = neon(sub ? SUB : color)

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
  put(torso, geo.box(0.2, 0.55, 0.04), solid(sub ? 0x0b0b0f : 0xe8e8ee, 0.9), 0, 0.5, 0.35)
  for (const x of [-0.16, 0.16]) put(torso, geo.box(0.08, 0.55, 0.05), trim, x, 0.55, 0.36, 0, 0, x * 1.7)
  put(torso, geo.plane(0.54, 0.54), patch(sub ? SUB : color, seed % 4), 0, 0.55, -0.375, 0, Math.PI)
  if (!sub) for (let i = -3; i <= 3; i++) put(torso, geo.sphere(0.025, 6, 6), STEEL, i * 0.11, 0.84, -0.22)
  put(torso, geo.torus(0.19, 0.06, 6, 16), sub ? jacket : BLACK, 0, 0.87, 0, Math.PI / 2)

  const arms = [-0.52, 0.52].map(x => {
    const shoulder = pivot(torso, x, 0.74, 0)
    put(shoulder, geo.sphere(0.15, 10, 8), jacket, 0, 0, 0)
    put(shoulder, geo.box(0.2, 0.42, 0.23), jacket, 0, -0.2, 0)
    if (!sub) for (const [dx, dz] of [[-0.07, 0.04], [0.07, -0.04], [0, 0]]) spike(shoulder, 0.055, 0.22, STEEL, dx, 0.2, dz, 0, -dx * 3)
    const elbow = pivot(shoulder, 0, -0.4, 0)
    put(elbow, geo.box(0.18, 0.34, 0.2), jacket, 0, -0.14, 0)
    put(elbow, geo.box(0.21, 0.08, 0.23), STEEL, 0, -0.3, 0)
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
  if (sub) {
    put(head, geo.box(0.62, 0.15, 0.12), BLACK, 0, 0.04, 0.38)
    put(head, geo.box(0.52, 0.06, 0.02), neon(SUB), 0, 0.04, 0.45)
  } else {
    for (const x of [-0.15, 0.15]) {
      put(head, geo.box(0.18, 0.09, 0.04), BLACK, x, 0.03, 0.39)
      put(head, geo.sphere(0.035, 8, 8), neon(0xffffff), x, 0.03, 0.42)
      put(head, geo.box(0.2, 0.045, 0.05), BLACK, x, 0.13, 0.39, 0, 0, x * 1.3)
    }
    put(head, geo.sphere(0.028, 6, 6), STEEL, 0.06, -0.08, 0.42)
  }
  put(head, geo.box(0.17, 0.035, 0.03), BLACK, 0, -0.19, 0.38)
  HAIRSTYLES[(seed >>> 5) % HAIRSTYLES.length](head, hair)

  const mug = pivot(arms[1].hand, 0, -0.12, 0.1)
  put(mug, geo.cylinder(0.09, 0.08, 0.2, 10), solid(color, 0.4, 0.4, 0.4), 0, 0, 0)
  const cigarette = pivot(arms[1].hand, -0.05, -0.19, 0.05)
  put(cigarette, geo.cylinder(0.022, 0.022, 0.26, 6), solid(0xe8e4da, 0.8), 0, 0, 0.1, Math.PI / 2)
  const tip = put(cigarette, geo.sphere(0.038, 6, 6), neon(0xff6a1f), 0, 0, 0.24)
  tip.userData.keep = true
  const puffs = [0, 1, 2].map(() => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(0xffffff, 1).map, color: 0x6a625c, transparent: true, depthWrite: false }))
    puff.userData.keep = true
    head.add(puff)
    return puff
  })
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

  return { group, body, hips, torso, head, legs, arms, mug, book, cigarette, phone, tip, puffs, scale: sub ? SUB_SCALE : 1 }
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

export function animate(person, time) {
  const { hips, torso, head, legs, arms, mug, book, cigarette, tip, puffs, body, sit, walking, pose, seed, scale } = person
  const rest = POSES[walking ? 'stand' : pose]
  const settled = !walking && (sit > 0.98 || pose === 'stand' || pose === 'drink' || pose === 'smoke')
  const active = walking ? POSES.stand : sit > 0 || pose === 'drink' || pose === 'smoke' ? rest : POSES.stand
  const mix = (value, target) => value + (target - value) * 0.2
  const stride = walking ? Math.sin(time * 10 + seed) : 0

  hips.position.y = HIP - (HIP - SEAT) * sit
  body.position.y = sit * SEAT * (1 - scale) + (walking ? Math.abs(Math.cos(time * 10 + seed)) * 0.08 : 0)
  legs.forEach(({ thigh, knee }, i) => {
    const swing = i ? -stride : stride
    thigh.rotation.x = -1.52 * sit + swing * 0.65
    knee.rotation.x = 1.52 * sit + Math.max(0, -swing) * 0.9
    thigh.rotation.z = pose === 'lounge' ? (i ? 0.1 : -0.1) * sit : 0
  })
  torso.rotation.x = mix(torso.rotation.x, active.lean * (sit || (settled ? 1 : 0)) + (walking ? 0.08 : 0))
  torso.scale.y = 1 + Math.sin(time * 2 + seed) * 0.012
  head.rotation.x = mix(head.rotation.x, active.head + (settled && pose === 'type' ? Math.sin(time * 1.7 + seed) * 0.05 : 0))
  head.rotation.y = mix(head.rotation.y, settled ? Math.sin(time * 0.45 + seed) * (pose === 'type' || pose === 'read' ? 0.18 : 0.6) : 0)

  const typing = settled && pose === 'type'
  const sipping = settled && pose === 'drink' && (time + seed % 7) % 6 < 1.6
  const smoking = pose === 'smoke' && !walking
  const breath = (time + (seed % 11)) % 7
  const dragging = smoking && breath < 1.8
  arms.forEach(({ shoulder, elbow, fingers }, i) => {
    const swing = i ? stride : -stride
    let lift = active.shoulder + swing * 0.55
    let bend = active.elbow
    if (typing) bend += Math.sin(time * 17 + i * 2.4 + seed) * 0.07
    if (settled && pose === 'sit' && i && Math.sin(time * 0.8 + seed) > 0.55) {
      lift = -1.2 + Math.sin(time * 6) * 0.15
      bend = -1.1
    }
    if (pose === 'drink' && !walking && i) [lift, bend] = sipping ? [-0.75, -1.7] : [-0.15, -1.3]
    if (smoking && i) [lift, bend] = dragging ? [-0.75, -1.85] : [-0.2, -0.9]
    const phoning = person.onCall && !walking && i
    if (phoning) [lift, bend] = [-0.75, -1.95]
    shoulder.rotation.x = mix(shoulder.rotation.x, lift)
    shoulder.rotation.z = phoning ? -0.12 : (i ? 1 : -1) * active.spread
    elbow.rotation.x = mix(elbow.rotation.x, bend)
    fingers.forEach((finger, f) => (finger.rotation.x = typing ? -0.5 - Math.max(0, Math.sin(time * 21 + f * 2.1 + i * 3 + seed)) * 0.6 : 0))
  })
  person.phone.visible = Boolean(person.onCall) && !walking
  cigarette.visible = smoking && !person.onCall
  tip.scale.setScalar(dragging ? 1.6 : 0.9)
  puffs.forEach((puff, i) => {
    const age = breath - 2 - i * 0.35
    puff.visible = smoking && age > 0 && age < 2
    if (!puff.visible) return
    puff.position.set(Math.sin(age * 2 + i) * 0.12, -0.15 + age * 0.55, 0.5 + age * 0.4)
    puff.scale.setScalar(0.25 + age * 0.55)
    puff.material.opacity = 0.55 * (1 - age / 2)
  })
  mug.visible = pose === 'drink' && !walking && !person.onCall
  book.visible = pose === 'read' && sit > 0.9
}
