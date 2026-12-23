import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const color = new THREE.Color()
const matrix = new THREE.Matrix4()
const spin = new THREE.Quaternion()
const euler = new THREE.Euler()
const at = new THREE.Vector3()
const size = new THREE.Vector3()

const BALL = new THREE.SphereGeometry(1, 12, 9)
const BEAD = new THREE.SphereGeometry(1, 7, 5)
const BOX = new THREE.BoxGeometry(1, 1, 1)
const CONE = new THREE.ConeGeometry(1, 1, 6)
const ROD = new THREE.CylinderGeometry(1, 1, 1, 7)
const RING = new THREE.TorusGeometry(1, 0.16, 5, 16)
const FRONT = new THREE.Vector3(0, 0, 1)

function shaded(extra) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, ...extra })
  material.onBeforeCompile = shader => {
    shader.vertexShader = `attribute float lit; varying float vLit;\n${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit;')}`
    shader.fragmentShader = `varying float vLit;\n${shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.0);
      totalEmissiveRadiance += diffuseColor.rgb * (0.2 + vLit * 1.3) + vec3(0.09, 0.07, 0.2) * rim;`)}`
  }
  material.customProgramCacheKey = () => 'pet'
  return material
}

export const petMaterials = () => ({ indoor: shaded(), outdoor: shaded() })

function builder(layout) {
  const bones = {}
  const order = []
  const rest = {}
  const parts = []
  for (const [name, [parent, x, y, z]] of Object.entries(layout)) {
    const bone = new THREE.Bone()
    bone.name = name
    rest[name] = [x, y, z]
    const from = parent ? rest[parent] : [0, 0, 0]
    bone.position.set(x - from[0], y - from[1], z - from[2])
    if (parent) bones[parent].add(bone)
    bones[name] = bone
    order.push(bone)
  }

  function add(bone, source, paint, position, scale, rotation = [0, 0, 0], lit = 0) {
    const geometry = source.toNonIndexed()
    geometry.deleteAttribute('uv')
    matrix.compose(at.fromArray(position), spin.setFromEuler(euler.set(...rotation)), size.fromArray(scale))
    geometry.applyMatrix4(matrix)
    const points = geometry.attributes.position
    const count = points.count
    const colors = new Float32Array(count * 3)
    const index = order.indexOf(bones[bone])
    const skin = new Uint16Array(count * 4)
    const weight = new Float32Array(count * 4)
    for (let i = 0; i < count; i += 3) {
      const centre = axis => (points.getComponent(i, axis) + points.getComponent(i + 1, axis) + points.getComponent(i + 2, axis)) / 3
      color.setHex(typeof paint === 'function' ? paint(centre(0), centre(1), centre(2)) : paint)
      for (let k = 0; k < 3; k++) color.toArray(colors, (i + k) * 3)
    }
    for (let i = 0; i < count; i++) {
      skin[i * 4] = index
      weight[i * 4] = 1
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geometry.setAttribute('lit', new THREE.BufferAttribute(new Float32Array(count).fill(lit), 1))
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skin, 4))
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4))
    parts.push(geometry)
  }

  function build(materials, scale) {
    const geometry = mergeGeometries(parts)
    parts.forEach(part => part.dispose())
    const mesh = new THREE.SkinnedMesh(geometry, materials.indoor)
    const root = order[0]
    mesh.add(root)
    mesh.updateMatrixWorld(true)
    mesh.bind(new THREE.Skeleton(order))
    mesh.frustumCulled = false
    mesh.matrixAutoUpdate = false
    const home = Object.fromEntries(order.map(bone => [bone.name, bone.position.clone()]))
    root.scale.setScalar(scale)
    return { mesh, bones, home, scale }
  }

  return { add, build }
}

const noise = (x, y, z, seed) => Math.sin(x * 9.1 + seed) * Math.cos(z * 7.3 - seed * 2) + Math.sin(y * 8.7 + seed * 3) * 0.6

const calico = (x, y, z) => (noise(x, y, z, 1.7) > 0.45 ? 0xd9711f : noise(x, y, z, 5.2) > 0.4 ? 0x1b171d : 0xf2ece2)
const tabby = (x, y, z) => (Math.sin(z * 26 + Math.abs(x) * 7) > 0.45 && y > 0.3 ? 0xb8641a : y < 0.3 && Math.abs(x) < 0.1 ? 0xffdca0 : 0xf2a23a)
const holstein = (x, y, z) => (noise(x * 0.55, y * 0.55, z * 0.55, 2.4) > 0.3 ? 0x17141a : 0xf1ede6)
const kid = (x, y, z) => (noise(x * 0.8, y * 0.8, z * 0.8, 6.1) > 0.75 ? 0x8a5a34 : 0xe9dcc3)
const saddle = (x, y, z) => (y > 0.76 && z < 0.34 && z > -0.62 ? 0x17141a : y < 0.66 || z > 0.34 ? 0xc98a3c : 0x17141a)

const DOGS = {
  blacktan: { coat: saddle, leg: 0xcf9a55, sock: 0xdcb377, head: 0x17141a, muzzle: 0xc98a3c, brow: 0xd99a48, ear: 0x17141a, ears: 'semi', chest: 0xc98a3c, fluffy: true, tail: 0x17141a, tip: 0xc98a3c, bulk: 1, stride: 1, collar: 0x00e5ff },
  malinois: { coat: (x, y, z) => (y > 0.88 && z < 0 ? 0x6e4520 : y < 0.66 ? 0xd2a165 : 0xb57a35), leg: 0xb57a35, sock: 0xd2a165, head: 0xb57a35, muzzle: 0x120f12, brow: 0x120f12, ear: 0x120f12, ears: 'up', chest: 0xd2a165, fluffy: false, tail: 0xb57a35, tip: 0x120f12, bulk: 0.82, stride: 1.12, collar: 0xff2e4d },
  companion: { coat: () => 0xf4f2ec, leg: 0xf4f2ec, sock: 0xf4f2ec, head: 0xf4f2ec, muzzle: 0xf4f2ec, brow: 0xf4f2ec, ear: 0x1b181d, ears: 'down', chest: 0xfbfaf6, fluffy: false, tail: 0xf4f2ec, tip: 0x1b181d, bulk: 0.95, stride: 1, collar: 0xff2bd6, spots: 0x1b181d },
  golden: { coat: () => 0xe3ac4f, leg: 0xe3ac4f, sock: 0xefc779, head: 0xe9b65c, muzzle: 0xf2cf8c, brow: 0xe9b65c, ear: 0xc98a30, ears: 'down', chest: 0xf2cf8c, fluffy: true, tail: 0xe3ac4f, tip: 0xf4d59a, bulk: 1.1, stride: 0.95, collar: 0x39ff14 },
}

function quadLayout({ hip, width, front, back, head, neck, tail, tip, eye }) {
  return {
    root: [null, 0, 0, 0],
    body: ['root', 0, hip, 0],
    head: ['body', 0, neck[0], neck[1]],
    jaw: ['head', 0, head[0] - 0.06, head[1] + 0.06],
    eyes: ['head', 0, eye[0], eye[1]],
    item: ['jaw', 0, head[0] - 0.1, head[1] + 0.3],
    tail: ['body', 0, tail[0], tail[1]],
    tip: ['tail', 0, tip[0], tip[1]],
    fl: ['root', -width, hip, front],
    fr: ['root', width, hip, front],
    bl: ['root', -width, hip, back],
    br: ['root', width, hip, back],
  }
}

function legs(add, { hip, width, front, back }, radius, paint, sock, foot, paw = 1) {
  for (const [bone, x, z] of [['fl', -width, front], ['fr', width, front], ['bl', -width, back], ['br', width, back]]) {
    add(bone, ROD, paint, [x, hip * 0.58, z], [radius, hip * 0.84, radius])
    add(bone, BEAD, paint, [x, hip * 0.92, z], [radius * 1.35, radius * 1.7, radius * 1.5])
    add(bone, ROD, sock, [x, hip * 0.2, z], [radius * 0.92, hip * 0.24, radius * 0.92])
    add(bone, BEAD, foot, [x, radius * 0.8, z + radius * 0.35], [radius * 1.25 * paw, radius * 0.85, radius * 1.55 * paw])
  }
}

function face(add, eyes, spread, radius, iris, pupil = 0x07060a, lit = 0.5) {
  for (const side of [-1, 1]) {
    add('eyes', BEAD, iris, [side * spread, eyes[0], eyes[1]], [radius, radius, radius * 0.7], undefined, lit)
    add('eyes', BEAD, pupil, [side * spread, eyes[0], eyes[1] + radius * 0.6], [radius * 0.45, radius * 0.7, radius * 0.35])
  }
}

function dog(key, materials) {
  const look = DOGS[key]
  const b = look.bulk
  const shape = { hip: 0.56 * look.stride, width: 0.17 * b, front: 0.34, back: -0.34 }
  const y = shape.hip + 0.2
  const head = [y + 0.42, 0.58]
  const eye = [head[0] + 0.05, head[1] + 0.215]
  const { add, build } = builder(quadLayout({ ...shape, head, neck: [y + 0.14, 0.38], tail: [y + 0.08, -0.5], tip: [y + 0.12, -0.74], eye }))
  add('body', BALL, look.coat, [0, y, -0.04], [0.25 * b, 0.25 * b, 0.52])
  add('body', BALL, look.coat, [0, y + 0.03, 0.24], [0.28 * b, 0.3 * b, 0.28])
  add('body', BALL, look.chest, [0, y - 0.08, 0.36], [0.2 * b, 0.23 * b, 0.17])
  if (look.fluffy) {
    for (let i = 0; i < 7; i++) add('body', CONE, look.chest, [(i - 3) * 0.055, y - 0.2 - (i % 2) * 0.03, 0.34], [0.05, 0.17, 0.05], [Math.PI, 0, (i - 3) * 0.08])
    for (let i = 0; i < 6; i++) add('body', CONE, look.coat, [(i % 2 ? 0.17 : -0.17) * b, y - 0.17, -0.3 + i * 0.1], [0.055, 0.16, 0.055], [Math.PI, 0, i % 2 ? 0.3 : -0.3])
  }
  add('head', ROD, look.coat, [0, y + 0.24, 0.46], [0.15 * b, 0.38, 0.15 * b], [0.6, 0, 0])
  add('head', RING, look.collar, [0, y + 0.21, 0.44], [0.175 * b, 0.175 * b, 0.175 * b], [Math.PI / 2 + 0.6, 0, 0], 0.4)
  add('head', BEAD, 0xffd24a, [0, y + 0.05, 0.62], [0.04, 0.045, 0.025], undefined, 0.3)
  add('head', BALL, look.head, [0, head[0], head[1]], [0.24 * b, 0.23 * b, 0.23])
  add('head', BOX, look.muzzle, [0, head[0] - 0.06, head[1] + 0.26], [0.17 * b, 0.12, 0.24])
  add('head', BEAD, 0x0b090c, [0, head[0] - 0.01, head[1] + 0.39], [0.055, 0.045, 0.04])
  add('jaw', BOX, look.muzzle, [0, head[0] - 0.14, head[1] + 0.22], [0.13 * b, 0.05, 0.2])
  add('jaw', BOX, 0xff5a7a, [0, head[0] - 0.135, head[1] + 0.34], [0.07, 0.02, 0.09], [0.35, 0, 0], 0.2)
  for (const side of [-1, 1]) {
    add('head', BEAD, look.brow, [side * 0.1 * b, head[0] + 0.12, head[1] + 0.19], [0.045, 0.028, 0.03])
    add('head', BEAD, look.muzzle, [side * 0.13 * b, head[0] - 0.05, head[1] + 0.14], [0.1, 0.08, 0.09])
    if (look.ears === 'up') {
      add('head', CONE, look.ear, [side * 0.14, head[0] + 0.3, head[1] - 0.03], [0.09, 0.3, 0.055], [0, 0, -side * 0.18])
      add('head', CONE, 0x6a3f3a, [side * 0.14, head[0] + 0.28, head[1] + 0.01], [0.045, 0.2, 0.025], [0, 0, -side * 0.18])
    }
    if (look.ears === 'semi') {
      add('head', CONE, look.ear, [side * 0.15, head[0] + 0.24, head[1] - 0.03], [0.1, 0.2, 0.06], [0, 0, -side * 0.35])
      add('head', CONE, look.ear, [side * 0.21, head[0] + 0.28, head[1] + 0.03], [0.055, 0.13, 0.035], [0.3, 0, -side * 2.1])
    }
    if (look.ears === 'down') add('head', BALL, look.ear, [side * 0.27, head[0] - 0.02, head[1] - 0.02], [0.065, 0.21, 0.12], [0, 0, side * 0.22])
  }
  if (look.spots) {
    const dapple = (bone, centre, radii, directions) => {
      for (const direction of directions) {
        const unit = new THREE.Vector3(...direction).normalize()
        const at = unit.toArray().map((part, i) => centre[i] + part * radii[i])
        const normal = new THREE.Vector3(...unit.toArray().map((part, i) => part / radii[i])).normalize()
        const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(FRONT, normal))
        add(bone, BEAD, look.spots, at, [0.042, 0.038, 0.016], [turn.x, turn.y, turn.z])
      }
    }
    dapple('body', [0, y, -0.04], [0.25 * b, 0.25 * b, 0.52], [[1, 0.5, 0.3], [-1, 0.2, 0.55], [1, -0.1, -0.4], [-1, 0.6, -0.15], [0.4, 1, -0.5], [-0.3, 1, 0.15], [0.2, 1, 0.55], [1, 0.3, -0.75], [-1, -0.15, -0.6], [-0.5, 0.8, -0.8], [1, 0.8, -0.1], [-1, 0.7, 0.4]])
    dapple('head', [0, head[0], head[1]], [0.24 * b, 0.23 * b, 0.23], [[1, 0.3, 0.2], [-0.5, 1, 0.2], [0.3, 0.9, -0.5], [-1, -0.2, -0.3]])
  }
  face(add, eye, 0.095 * b, 0.04, key === 'malinois' ? 0xc97a20 : 0x6a3a14)
  add('item', BOX, 0xf4f1ea, [0, head[0] - 0.1, head[1] + 0.3], [0.001, 0.001, 0.001])
  const bushy = look.fluffy ? 1 : 0.62
  add('tail', ROD, look.tail, [0, y + 0.1, -0.62], [0.065 * bushy, 0.28, 0.065 * bushy], [Math.PI / 2 - 0.15, 0, 0])
  add('tail', BALL, look.tail, [0, y + 0.1, -0.62], [0.1 * bushy, 0.1 * bushy, 0.17])
  add('tip', BALL, look.tip, [0, y + 0.14, -0.84], [0.085 * bushy, 0.085 * bushy, 0.18])
  if (key === 'golden') for (let i = 0; i < 5; i++) add(i < 3 ? 'tail' : 'tip', CONE, look.tip, [0, y - 0.02 + i * 0.012, -0.56 - i * 0.09], [0.05, 0.2, 0.05], [Math.PI, 0, 0])
  legs(add, shape, 0.078 * b, look.leg, look.sock, look.sock)
  return build(materials, { blacktan: 0.66, companion: 0.86 }[key] ?? 1.05)
}

const CATS = {
  tricolor: { coat: calico, sock: 0xf2ece2, muzzle: 0xf2ece2, ear: [0xd9711f, 0x1b171d], iris: 0x8dff4a, collar: 0xff2bd6 },
  black: { coat: () => 0x17151f, sock: 0x17151f, muzzle: 0x2a2634, ear: [0x17151f, 0x17151f], iris: 0xffd21a, collar: 0xb026ff },
  orange: { coat: tabby, sock: 0xffdca0, muzzle: 0xffe4b8, ear: [0xf2a23a, 0xf2a23a], iris: 0xb8ff3c, collar: 0x00e5ff },
}

function cat(key, materials) {
  const look = CATS[key]
  const shape = { hip: 0.3, width: 0.1, front: 0.2, back: -0.2 }
  const head = [0.64, 0.33]
  const eye = [0.67, 0.495]
  const { add, build } = builder(quadLayout({ ...shape, head, neck: [0.48, 0.24], tail: [0.46, -0.3], tip: [0.72, -0.44], eye }))
  add('body', BALL, look.coat, [0, 0.41, -0.02], [0.155, 0.16, 0.33])
  add('body', BALL, look.coat, [0, 0.43, 0.15], [0.17, 0.18, 0.18])
  add('head', BALL, look.coat, [0, head[0], head[1]], [0.19, 0.17, 0.165])
  add('head', RING, look.collar, [0, 0.5, 0.27], [0.11, 0.11, 0.11], [Math.PI / 2 + 0.5, 0, 0], 0.5)
  add('head', BEAD, 0xffd24a, [0, 0.45, 0.385], [0.03, 0.03, 0.02], undefined, 0.3)
  add('head', BALL, look.muzzle, [0, head[0] - 0.055, head[1] + 0.135], [0.085, 0.055, 0.05])
  add('head', BEAD, 0xff7aa0, [0, head[0] - 0.02, head[1] + 0.185], [0.028, 0.02, 0.015], undefined, 0.2)
  add('jaw', BOX, look.muzzle, [0, head[0] - 0.11, head[1] + 0.13], [0.07, 0.03, 0.06])
  for (const side of [-1, 1]) {
    add('head', CONE, look.ear[side < 0 ? 0 : 1], [side * 0.11, head[0] + 0.18, head[1] - 0.01], [0.075, 0.17, 0.045], [0, 0, -side * 0.3])
    add('head', CONE, 0xd9708a, [side * 0.108, head[0] + 0.165, head[1] + 0.022], [0.038, 0.11, 0.02], [0, 0, -side * 0.3])
    for (let i = -1; i <= 1; i += 2) add('head', BOX, 0xe8e4f0, [side * 0.17, head[0] - 0.05 + i * 0.015, head[1] + 0.12], [0.15, 0.006, 0.006], [0, -side * 0.25, side * i * 0.12], 0.2)
  }
  face(add, eye, 0.075, 0.045, look.iris, 0x07060a, 1)
  add('item', BOX, 0xf4f1ea, [0, head[0] - 0.1, head[1] + 0.3], [0.001, 0.001, 0.001])
  add('tail', ROD, look.coat, [0, 0.58, -0.37], [0.045, 0.32, 0.045], [-0.5, 0, 0])
  add('tail', BEAD, look.coat, [0, 0.72, -0.45], [0.048, 0.048, 0.048])
  add('tip', ROD, look.coat, [0, 0.85, -0.46], [0.042, 0.27, 0.042], [-0.08, 0, 0])
  add('tip', BEAD, look.coat, [0, 0.99, -0.47], [0.048, 0.06, 0.048])
  legs(add, shape, 0.05, look.coat, look.sock, look.sock)
  return build(materials, 1.12)
}

function goat(key, materials) {
  const shape = { hip: 0.5, width: 0.13, front: 0.24, back: -0.24 }
  const head = [1.06, 0.45]
  const eye = [1.1, 0.595]
  const { add, build } = builder(quadLayout({ ...shape, head, neck: [0.76, 0.28], tail: [0.76, -0.36], tip: [0.86, -0.42], eye }))
  add('body', BALL, kid, [0, 0.67, -0.02], [0.21, 0.21, 0.4])
  add('head', ROD, kid, [0, 0.86, 0.34], [0.095, 0.38, 0.095], [0.5, 0, 0])
  add('head', BALL, kid, [0, head[0], head[1]], [0.16, 0.17, 0.17])
  add('head', BOX, 0xf2ead8, [0, head[0] - 0.06, head[1] + 0.18], [0.14, 0.12, 0.18])
  add('head', BEAD, 0x2a1c18, [0, head[0] - 0.04, head[1] + 0.27], [0.05, 0.03, 0.02])
  add('jaw', BOX, 0xf2ead8, [0, head[0] - 0.14, head[1] + 0.15], [0.11, 0.045, 0.16])
  add('jaw', CONE, 0xf6f2e6, [0, head[0] - 0.24, head[1] + 0.13], [0.045, 0.15, 0.035], [Math.PI, 0, 0])
  for (const side of [-1, 1]) {
    add('head', CONE, 0x6a5540, [side * 0.075, head[0] + 0.21, head[1] - 0.03], [0.04, 0.16, 0.04], [-0.35, 0, -side * 0.2])
    add('head', BALL, 0xc9a57a, [side * 0.24, head[0] + 0.03, head[1] - 0.04], [0.14, 0.04, 0.065], [0, 0, -side * 0.35])
  }
  face(add, eye, 0.085, 0.036, 0xe8b830, 0x07060a, 0.4)
  add('item', BOX, 0xf8f4ea, [0.06, head[0] - 0.15, head[1] + 0.33], [0.2, 0.012, 0.26], [0.4, 0.3, 0.3], 0.25)
  add('tail', CONE, kid, [0, 0.82, -0.41], [0.06, 0.18, 0.05], [-0.6, 0, 0])
  add('tip', BEAD, 0xf2ead8, [0, 0.9, -0.46], [0.045, 0.05, 0.045])
  legs(add, shape, 0.055, kid, 0xe9dcc3, 0x3a2a22)
  return build(materials, 1.02)
}

function cow(key, materials) {
  const shape = { hip: 0.52, width: 0.27, front: 0.42, back: -0.42 }
  const head = [1.2, 0.86]
  const eye = [1.27, 1.095]
  const { add, build } = builder(quadLayout({ ...shape, head, neck: [1.02, 0.55], tail: [1.14, -0.7], tip: [0.66, -0.84], eye }))
  add('body', BALL, holstein, [0, 0.89, -0.03], [0.45, 0.43, 0.72])
  add('body', BALL, holstein, [0, 0.96, 0.32], [0.41, 0.42, 0.4])
  add('body', BALL, 0xff9aa8, [0, 0.5, -0.25], [0.2, 0.13, 0.22])
  for (const x of [-0.08, 0.08]) for (const z of [-0.34, -0.18]) add('body', ROD, 0xff8598, [x, 0.38, z], [0.028, 0.09, 0.028])
  add('head', ROD, holstein, [0, 1.08, 0.66], [0.19, 0.42, 0.19], [0.9, 0, 0])
  add('head', RING, 0xc9251f, [0, 1.06, 0.66], [0.23, 0.23, 0.23], [Math.PI / 2 + 0.9, 0, 0], 0.2)
  add('head', ROD, 0xd8a825, [0, 0.82, 0.83], [0.085, 0.13, 0.085], undefined, 0.3)
  add('head', BEAD, 0x2a2018, [0, 0.74, 0.83], [0.035, 0.035, 0.035])
  add('head', BALL, 0xf1ede6, [0, head[0], head[1]], [0.26, 0.26, 0.24])
  for (const side of [-1, 1]) add('head', BALL, 0x17141a, [side * 0.14, head[0] + 0.07, head[1] + 0.09], [0.14, 0.15, 0.15])
  add('head', BALL, 0xff9aa8, [0, head[0] - 0.12, head[1] + 0.22], [0.21, 0.14, 0.14])
  add('jaw', BALL, 0xf08292, [0, head[0] - 0.23, head[1] + 0.18], [0.15, 0.06, 0.11])
  for (const side of [-1, 1]) {
    add('head', BEAD, 0x6a2a38, [side * 0.075, head[0] - 0.09, head[1] + 0.355], [0.03, 0.038, 0.012])
    add('head', CONE, 0xf2e2b0, [side * 0.17, head[0] + 0.3, head[1] - 0.05], [0.05, 0.2, 0.05], [0, 0, -side * 0.65])
    add('head', BALL, 0x17141a, [side * 0.34, head[0] + 0.08, head[1] - 0.06], [0.14, 0.065, 0.085], [0, 0, side * 0.2])
  }
  face(add, eye, 0.14, 0.05, 0xf4f0ea, 0x07060a, 0.3)
  add('item', BOX, 0xf4f1ea, [0, head[0] - 0.2, head[1] + 0.3], [0.001, 0.001, 0.001])
  add('tail', ROD, 0xf1ede6, [0, 0.9, -0.77], [0.035, 0.52, 0.035], [0.27, 0, 0])
  add('tip', BALL, 0x17141a, [0, 0.57, -0.86], [0.075, 0.14, 0.075])
  legs(add, shape, 0.11, holstein, 0xf1ede6, 0x2a2420, 0.9)
  return build(materials, 1.05)
}

const BIRDS = {
  cockatiel1: { body: 0xa9a7b4, wing: 0x8b8998, quill: 0x77758a, tail: 0x6e6c7c, head: 0xffe23a },
  cockatiel2: { body: 0xf6eccb, wing: 0xefdc9a, quill: 0xe2c871, tail: 0xd9bd66, head: 0xffd21a },
}

function bird(key, materials) {
  const look = BIRDS[key]
  const { add, build } = builder({
    root: [null, 0, 0, 0],
    body: ['root', 0, 0.2, 0],
    head: ['body', 0, 0.3, 0.08],
    jaw: ['head', 0, 0.36, 0.19],
    eyes: ['head', 0, 0.42, 0.18],
    item: ['jaw', 0, 0.35, 0.22],
    crest: ['head', 0, 0.49, 0.09],
    tail: ['body', 0, 0.2, -0.14],
    tip: ['tail', 0, 0.16, -0.3],
    wl: ['body', -0.12, 0.27, 0.04],
    wr: ['body', 0.12, 0.27, 0.04],
    fl: ['root', -0.06, 0.12, 0],
    fr: ['root', 0.06, 0.12, 0],
    bl: ['root', 0, 0, 0],
    br: ['root', 0, 0, 0],
  })
  add('body', BALL, look.body, [0, 0.22, 0], [0.13, 0.14, 0.19], [-0.25, 0, 0])
  add('head', BALL, look.head, [0, 0.41, 0.1], [0.12, 0.115, 0.115], undefined, 0.25)
  for (const side of [-1, 1]) add('head', BEAD, 0xff6a1a, [side * 0.102, 0.385, 0.14], [0.032, 0.042, 0.042], undefined, 0.6)
  add('head', CONE, 0xb8aca0, [0, 0.39, 0.235], [0.045, 0.09, 0.045], [Math.PI / 2 + 0.4, 0, 0])
  add('jaw', CONE, 0x8a8078, [0, 0.355, 0.21], [0.03, 0.05, 0.03], [Math.PI / 2 + 0.9, 0, 0])
  add('item', BEAD, 0x8a8078, [0, 0.35, 0.22], [0.001, 0.001, 0.001])
  face(add, [0.43, 0.2], 0.072, 0.022, 0x140c0c, 0x07060a, 0)
  for (let i = 0; i < 4; i++) add('crest', CONE, look.head, [(i % 2 - 0.5) * 0.02, 0.57 + (i === 1 ? 0.04 : 0) - i * 0.012, 0.1 - i * 0.045], [0.024, 0.2 - i * 0.015, 0.024], [-0.25 - i * 0.28, 0, 0], 0.3)
  for (const [bone, side] of [['wl', -1], ['wr', 1]]) {
    add(bone, BALL, look.wing, [side * 0.135, 0.22, -0.04], [0.035, 0.09, 0.19], [-0.2, 0, 0])
    add(bone, BALL, 0xf6f4fa, [side * 0.158, 0.23, -0.02], [0.016, 0.04, 0.13], [-0.2, 0, 0], 0.25)
    add(bone, CONE, look.quill, [side * 0.13, 0.19, -0.24], [0.02, 0.2, 0.06], [-Math.PI / 2 + 0.2, 0, 0])
  }
  add('tail', BOX, look.wing, [0, 0.19, -0.24], [0.09, 0.035, 0.22], [-0.2, 0, 0])
  add('tip', BOX, look.tail, [0, 0.14, -0.4], [0.055, 0.025, 0.2], [-0.3, 0, 0])
  for (const [bone, x] of [['fl', -0.06], ['fr', 0.06]]) {
    add(bone, ROD, 0xd8a0a0, [x, 0.065, 0], [0.014, 0.11, 0.014])
    add(bone, BOX, 0xd8a0a0, [x, 0.012, 0.03], [0.04, 0.022, 0.09])
  }
  return build(materials, 1.3)
}

const MAKERS = { bird, cat, dog, goat, cow }

export const createBody = (entry, materials) => MAKERS[entry.species](entry.key, materials)
