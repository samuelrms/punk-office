import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chair } from './props.js'

const UP = new THREE.Vector3(0, 1, 0)
const ONE = new THREE.Vector3(1, 1, 1)
const matrix = new THREE.Matrix4()
const quaternion = new THREE.Quaternion()

function parts(color) {
  const root = new THREE.Group()
  chair(root, 0, 0, 0, color)
  root.updateMatrixWorld(true)
  const found = new Map()
  root.traverse(object => {
    if (!object.isMesh) return
    const list = found.get(object.material) ?? found.set(object.material, []).get(object.material)
    list.push(object.geometry.clone().applyMatrix4(object.matrixWorld))
  })
  return found
}

export function createChairs(scene) {
  const seats = []
  const index = new Map()
  const batches = new Map()

  function add(id, x, z, face, color) {
    const seat = { position: new THREE.Vector3(x, 0, z), face, color, angle: 0, target: 0, slots: [] }
    index.set(id, seats.length)
    seats.push(seat)
  }

  function place(seat) {
    matrix.compose(seat.position, quaternion.setFromAxisAngle(UP, seat.face + seat.angle), ONE)
    for (let i = 0; i < seat.slots.length; i++) {
      const { mesh, at } = seat.slots[i]
      mesh.setMatrixAt(at, matrix)
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  function build() {
    const shapes = new Map()
    for (const seat of seats) {
      if (!shapes.has(seat.color)) shapes.set(seat.color, parts(seat.color))
      for (const [material, list] of shapes.get(seat.color)) {
        const batch = batches.get(material) ?? batches.set(material, { geometry: mergeGeometries(list), seats: [] }).get(material)
        batch.seats.push(seat)
      }
    }
    for (const list of shapes.values()) for (const geometries of list.values()) for (const geometry of geometries) geometry.dispose()
    for (const [material, batch] of batches) {
      const mesh = new THREE.InstancedMesh(batch.geometry, material, batch.seats.length)
      mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial
      mesh.frustumCulled = false
      batch.seats.forEach((seat, at) => seat.slots.push({ mesh, at }))
      scene.add(mesh)
    }
    seats.forEach(place)
  }

  function turn(at, offset) {
    if (at >= 0) seats[at].target = offset
  }

  function update() {
    for (let i = 0; i < seats.length; i++) {
      const seat = seats[i]
      const gap = seat.target - seat.angle
      seat.target = 0
      if (Math.abs(gap) < 1e-3) continue
      seat.angle += gap * 0.3
      place(seat)
    }
  }

  return { add, build, turn, update, find: id => index.get(id) ?? -1 }
}
