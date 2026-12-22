import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { canvasTexture, glow } from './kit.js'

export const low = matchMedia('(max-width: 760px), (pointer: coarse)').matches

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]]

const PLACE = {
  wall: 'vec3 world = position + axisU * corner.x + axisV * corner.y; gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);',
  billboard: 'vec4 view = viewMatrix * vec4(position, 1.0); view.xy += corner * size; view.z += 0.3; gl_Position = projectionMatrix * view;',
  floor: `vec3 flat2 = normalize(vec3(viewMatrix[0][2], 0.0, viewMatrix[2][2]));
    float tilt = clamp(viewMatrix[1][2], 0.3, 0.95);
    float reach = height * sqrt(1.0 - tilt * tilt) / tilt;
    vec3 side = vec3(flat2.z, 0.0, -flat2.x);
    vec3 world = position + flat2 * (reach + corner.y * size.y) + side * corner.x * size.x;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);`,
}

const SHADE = {
  wall: 'float a = pow(max(0.0, 1.0 - abs(vUv.y)), 2.2) * smoothstep(1.0, 0.82, abs(vUv.x));',
  billboard: 'float a = pow(max(0.0, 1.0 - length(vUv)), 2.0);',
  floor: `float across = pow(max(0.0, 1.0 - abs(vUv.x)), 1.6);
    float along = pow(max(0.0, 1.0 - abs(vUv.y)), 1.3);
    float ripple = 0.62 + 0.38 * sin(vWorld.x * 9.0 + sin(vWorld.z * 7.0) * 2.0) * sin(vWorld.z * 11.0 + vWorld.x * 3.0);
    float a = across * along * ripple;`,
}

const ATTRIBUTES = {
  wall: 'attribute vec3 axisU; attribute vec3 axisV;',
  billboard: 'attribute vec2 size;',
  floor: 'attribute vec2 size; attribute float height;',
}

const additive = kind => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  vertexShader: `${ATTRIBUTES[kind]}
    attribute vec2 corner; attribute vec3 tint;
    varying vec2 vUv; varying vec3 vTint; varying vec3 vWorld;
    void main() {
      vUv = corner; vTint = tint; vWorld = position + vec3(corner.x, 0.0, corner.y);
      ${PLACE[kind]}
    }`,
  fragmentShader: `varying vec2 vUv; varying vec3 vTint; varying vec3 vWorld;
    void main() {
      ${SHADE[kind]}
      gl_FragColor = vec4(vTint * a, 1.0);
      #include <colorspace_fragment>
    }`,
})

const color = new THREE.Color()

function quads(kind, list) {
  const count = list.length
  const data = { position: 3, corner: 2, tint: 3 }
  if (kind === 'wall') Object.assign(data, { axisU: 3, axisV: 3 })
  else data.size = 2
  if (kind === 'floor') data.height = 1
  const geometry = new THREE.BufferGeometry()
  for (const [name, size] of Object.entries(data)) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * 4 * size), size))
  const index = []
  list.forEach((quad, q) => {
    const base = q * 4
    index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    color.setHex(quad.color).multiplyScalar(quad.power)
    CORNERS.forEach((corner, i) => {
      const at = base + i
      geometry.attributes.position.setXYZ(at, ...quad.at)
      geometry.attributes.corner.setXY(at, ...corner)
      geometry.attributes.tint.setXYZ(at, color.r, color.g, color.b)
      if (kind === 'wall') {
        geometry.attributes.axisU.setXYZ(at, ...quad.u)
        geometry.attributes.axisV.setXYZ(at, ...quad.v)
      } else geometry.attributes.size.setXY(at, ...quad.size)
      if (kind === 'floor') geometry.attributes.height.setX(at, quad.height)
    })
  })
  geometry.setIndex(index)
  const mesh = new THREE.Mesh(geometry, additive(kind))
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  return mesh
}

export function createHalos() {
  const lists = { wall: [], billboard: [], floor: [] }
  return {
    wall: (at, u, v, tone, power) => lists.wall.push({ at, u, v, color: tone, power }),
    point: (at, width, height, tone, power) => lists.billboard.push({ at, size: [width, height], color: tone, power }),
    mirror: (x, z, height, width, length, tone, power, y = 0.024) => lists.floor.push({ at: [x, y, z], size: [width, length], height, color: tone, power }),
    build(scene) {
      for (const [kind, list] of Object.entries(lists)) {
        if (!list.length || (low && kind === 'floor')) continue
        scene.add(quads(kind, list))
      }
    },
  }
}

export function createSprites(scene, spots) {
  const mesh = quads('billboard', spots.map(({ at, size }) => ({ at, size, color: 0x000000, power: 1 })))
  scene.add(mesh)
  const { tint, position } = mesh.geometry.attributes
  const shown = []
  return {
    tint(index, tone, power = 1) {
      const key = tone * 1000 + Math.round(power * 200)
      if (shown[index] === key) return
      shown[index] = key
      color.setHex(tone).multiplyScalar(power)
      for (let i = 0; i < 4; i++) tint.setXYZ(index * 4 + i, color.r, color.g, color.b)
      tint.needsUpdate = true
    },
    move(index, x, y, z) {
      for (let i = 0; i < 4; i++) position.setXYZ(index * 4 + i, x, y, z)
      position.needsUpdate = true
    },
  }
}

export function createPools(scene, spots) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glow(0xffffff, 1), spots.length)
  const matrix = new THREE.Matrix4()
  const place = (index, x, y, z, w, d) => {
    mesh.setMatrixAt(index, matrix.makeScale(w, 1, d).setPosition(x, y, z))
    mesh.instanceMatrix.needsUpdate = true
  }
  const tint = (index, tone, power = 1) => {
    mesh.setColorAt(index, color.setHex(tone).multiplyScalar(power))
    mesh.instanceColor.needsUpdate = true
  }
  spots.forEach(({ at, size }, i) => {
    place(i, ...at, ...size)
    tint(i, 0x000000)
  })
  mesh.frustumCulled = false
  scene.add(mesh)
  return { tint, move: place }
}

const softBox = () => canvasTexture(128, 128, ctx => {
  ctx.shadowColor = '#000'
  ctx.shadowBlur = 26
  ctx.shadowOffsetX = 256
  ctx.fillRect(-256 + 24, 24, 80, 80)
})

export function furnitureShadows(scene, boxes) {
  const material = new THREE.MeshBasicMaterial({ color: 0x000000, map: softBox(), transparent: true, opacity: 0.6, depthWrite: false })
  const parts = boxes.map(({ x, z, w, d, turn = 0, y = 0.006 }) =>
    new THREE.PlaneGeometry(w * 1.6, d * 1.6).rotateX(-Math.PI / 2).rotateY(turn).translate(x, y, z))
  const mesh = new THREE.Mesh(mergeGeometries(parts), material)
  mesh.matrixAutoUpdate = false
  scene.add(mesh)
  parts.forEach(part => part.dispose())
}

const BLOBS = 160

export function characterShadows(scene) {
  const geometry = new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2)
  const material = new THREE.MeshBasicMaterial({ color: 0x000000, map: glow(0xffffff, 1).map, transparent: true, opacity: 0.85, depthWrite: false })
  const indoor = new THREE.InstancedMesh(geometry, material, BLOBS)
  const outdoor = new THREE.InstancedMesh(geometry, material, BLOBS)
  for (const mesh of [indoor, outdoor]) {
    mesh.frustumCulled = false
    mesh.count = 0
  }
  scene.add(indoor)
  const matrix = new THREE.Matrix4()
  const cast = new WeakMap()
  return (people, yard) => {
    if (outdoor.parent !== yard) yard.add(outdoor)
    indoor.count = outdoor.count = 0
    for (const person of people) {
      const { group, body, scale, outside, sit } = person
      if (cast.get(person) !== outside) {
        cast.set(person, outside)
        group.traverse(object => object.isMesh && !object.material.isMeshBasicMaterial && (object.castShadow = outside))
      }
      const mesh = outside ? outdoor : indoor
      if (!group.visible || mesh.count >= BLOBS) continue
      const size = scale * (1 + sit * 0.15)
      matrix.makeScale(size, 1, size).setPosition(group.position.x + body.position.x, outside ? -0.045 : 0.03 + group.position.y, group.position.z + body.position.z)
      mesh.setMatrixAt(mesh.count++, matrix)
    }
    indoor.instanceMatrix.needsUpdate = outdoor.instanceMatrix.needsUpdate = true
  }
}
