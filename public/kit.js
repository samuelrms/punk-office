import * as THREE from 'three'

export const PINK = 0xff2bd6
export const GREEN = 0x39ff14
export const CYAN = 0x00e5ff
export const PURPLE = 0xb026ff
export const YELLOW = 0xf5f500
export const NEONS = [PINK, GREEN, CYAN, PURPLE]
export const FONT = 'Impact, "Arial Narrow Bold", "Arial Black", sans-serif'

const cache = new Map()
const memo = (key, make) => cache.get(key) ?? cache.set(key, make()).get(key)
const shape = (name, args) => memo(`${name}:${args}`, () => new THREE[name](...args))

export const geo = {
  box: (...args) => shape('BoxGeometry', args),
  cylinder: (...args) => shape('CylinderGeometry', args),
  cone: (...args) => shape('ConeGeometry', args),
  sphere: (...args) => shape('SphereGeometry', args),
  torus: (...args) => shape('TorusGeometry', args),
  plane: (...args) => shape('PlaneGeometry', args),
  capsule: (...args) => shape('CapsuleGeometry', args),
}

export const solid = (color, roughness = 0.75, metalness = 0, emissive = 0) =>
  memo(`solid:${color},${roughness},${metalness},${emissive}`, () =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive: color, emissiveIntensity: emissive }))

export const neon = color => memo(`neon:${color}`, () => new THREE.MeshBasicMaterial({ color, fog: false }))

export const css = color => `#${color.toString(16).padStart(6, '0')}`

export function random(seed) {
  let value = (seed % 2147483646) + 1
  return () => (value = (value * 16807) % 2147483647) / 2147483647
}

export function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  paint(context, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export const decal = (texture, opacity = 1) =>
  memo(`decal:${texture.uuid},${opacity}`, () =>
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthWrite: false }))

const halo = () => memo('halo', () => canvasTexture(128, 128, ctx => {
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#ffffffff')
  gradient.addColorStop(0.4, '#ffffff55')
  gradient.addColorStop(1, '#ffffff00')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
}))

export const glow = (color, opacity) =>
  memo(`glow:${color},${opacity}`, () =>
    new THREE.MeshBasicMaterial({ color, map: halo(), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }))

export function put(parent, geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const object = new THREE.Mesh(geometry, material)
  object.position.set(x, y, z)
  object.rotation.set(rx, ry, rz)
  object.castShadow = object.receiveShadow = !material.isMeshBasicMaterial
  parent.add(object)
  return object
}
