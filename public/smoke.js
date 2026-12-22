import * as THREE from 'three'
import { glow } from './kit.js'

const POOL = 640
const FADE = 0.35

const vertexShader = `
  attribute vec3 center;
  attribute vec2 look;
  uniform vec3 fire;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vWarm;
  void main() {
    vUv = uv;
    vAlpha = look.y;
    vWarm = clamp(1.0 - distance(center, fire) / 8.0, 0.0, 1.0);
    vec4 point = modelViewMatrix * vec4(center, 1.0);
    point.xy += position.xy * look.x;
    gl_Position = projectionMatrix * point;
  }
`

const fragmentShader = `
  uniform sampler2D map;
  uniform vec3 cold;
  uniform vec3 warm;
  uniform float flicker;
  varying vec2 vUv;
  varying float vAlpha;
  varying float vWarm;
  void main() {
    float alpha = smoothstep(0.0, 0.55, texture2D(map, vUv).a) * vAlpha;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(mix(cold, warm, vWarm * flicker), alpha);
    #include <colorspace_fragment>
  }
`

export function createSmoke(fire) {
  const centers = new Float32Array(POOL * 3)
  const looks = new Float32Array(POOL * 2)
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(1, 1)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  geometry.setAttribute('uv', quad.attributes.uv)
  const center = new THREE.InstancedBufferAttribute(centers, 3).setUsage(THREE.DynamicDrawUsage)
  const look = new THREE.InstancedBufferAttribute(looks, 2).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('center', center)
  geometry.setAttribute('look', look)
  geometry.instanceCount = 0

  const flicker = { value: 1 }
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: {
      map: { value: glow(0xffffff, 1).map },
      fire: { value: fire },
      cold: { value: new THREE.Color(0xa9a6b4) },
      warm: { value: new THREE.Color(0xffc9a0) },
      flicker,
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 2

  const position = new Float32Array(POOL * 3)
  const velocity = new Float32Array(POOL * 3)
  const age = new Float32Array(POOL)
  const life = new Float32Array(POOL)
  const gone = new Float32Array(POOL)
  const from = new Float32Array(POOL)
  const to = new Float32Array(POOL)
  const strength = new Float32Array(POOL)
  const owners = new Array(POOL).fill(null)
  let cursor = 0
  let count = 0

  function mark(x, y, z, size, alpha) {
    if (count === POOL) return
    centers[count * 3] = x
    centers[count * 3 + 1] = y
    centers[count * 3 + 2] = z
    looks[count * 2] = size
    looks[count * 2 + 1] = alpha
    count++
  }

  function emit(owner, point, vx, vy, vz, seconds, start, end, alpha) {
    const i = cursor
    cursor = (cursor + 1) % POOL
    owners[i] = owner
    position[i * 3] = point.x
    position[i * 3 + 1] = point.y
    position[i * 3 + 2] = point.z
    velocity[i * 3] = vx
    velocity[i * 3 + 1] = vy
    velocity[i * 3 + 2] = vz
    age[i] = 0
    gone[i] = 0
    life[i] = seconds
    from[i] = start
    to[i] = end
    strength[i] = alpha
  }

  function update(delta, intensity) {
    flicker.value = intensity
    const drag = Math.exp(-delta * 1.6)
    for (let i = 0; i < POOL; i++) {
      const owner = owners[i]
      if (!owner) continue
      age[i] += delta
      if (!owner.smoking) gone[i] += delta
      const t = age[i] / life[i]
      if (t >= 1 || gone[i] >= FADE) {
        owners[i] = null
        continue
      }
      const x = i * 3
      velocity[x] *= drag
      velocity[x + 2] *= drag
      position[x] += (velocity[x] + Math.sin(age[i] * 2.6 + i) * 0.09) * delta
      position[x + 1] += velocity[x + 1] * delta
      position[x + 2] += velocity[x + 2] * delta
      const alpha = strength[i] * Math.min(1, t * 8) * (1 - t) * (1 - gone[i] / FADE)
      mark(position[x], position[x + 1], position[x + 2], from[i] + (to[i] - from[i]) * Math.sqrt(t), alpha)
    }
    geometry.instanceCount = count
    center.needsUpdate = true
    look.needsUpdate = true
    count = 0
  }

  return { mesh, emit, mark, update }
}
