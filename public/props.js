import * as THREE from 'three'
import { PINK, GREEN, CYAN, PURPLE, YELLOW, NEONS, geo, solid, neon, glow, put, random } from './kit.js'

const BLACK = solid(0x0c0c11, 0.5, 0.3)
const DARK = solid(0x1c1b23, 0.6, 0.3)
const STEEL = solid(0x8b8fa0, 0.3, 0.8)
const TOP = solid(0x34303f, 0.45, 0.45)
const LEATHER = solid(0x2b1526, 0.45, 0.2)

const cable = new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3([[0.3, 1.02, -0.38], [0.55, 0.6, -0.55], [0.35, 0.05, -0.45], [0.9, 0.04, -0.2], [1.1, 0.04, -0.5]].map(p => new THREE.Vector3(...p))),
  24, 0.025, 5,
)

export function group(parent, x, z, turn = 0) {
  const item = new THREE.Group()
  item.position.set(x, 0, z)
  item.rotation.y = turn
  parent.add(item)
  return item
}

export function floorGlow(parent, x, z, w, d, color, opacity = 0.35, y = 0.015) {
  return put(parent, geo.plane(w, d), glow(color, opacity), x, y, z, -Math.PI / 2)
}

function lamp(parent, x, z, color) {
  put(parent, geo.cylinder(0.16, 0.19, 0.06, 12), BLACK, x, 1.06, z)
  put(parent, geo.cylinder(0.025, 0.025, 0.6, 6), STEEL, x, 1.35, z, 0, 0, 0.3)
  put(parent, geo.cylinder(0.025, 0.025, 0.35, 6), STEEL, x + 0.01, 1.7, z, 0, 0, -0.9)
  put(parent, geo.cone(0.17, 0.22, 12), BLACK, x + 0.16, 1.77, z, 0, 0, 0.5)
  put(parent, geo.sphere(0.07, 8, 8), neon(color), x + 0.19, 1.68, z)
  floorGlow(parent, x + 0.2, z + 0.1, 1.2, 0.85, color, 0.3, 1.02)
}

export function desk(parent, x, z, key, index, color) {
  const item = group(parent, x, z)
  put(item, geo.box(2.1, 0.09, 0.9), TOP, 0, 0.95, 0)
  put(item, geo.box(2.1, 0.03, 0.03), neon(color), 0, 0.95, 0.455)
  for (const side of [-0.96, 0.96]) {
    put(item, geo.box(0.08, 0.9, 0.7), DARK, side, 0.45, 0)
    put(item, geo.box(0.16, 0.06, 0.85), BLACK, side, 0.03, 0)
  }
  put(item, geo.box(1.9, 0.35, 0.04), DARK, 0, 0.66, -0.4)
  put(item, geo.box(0.45, 0.62, 0.55), BLACK, 0.68, 0.42, -0.1)
  put(item, geo.box(0.04, 0.5, 0.02), neon(color), 0.55, 0.42, 0.18)
  put(item, cable, BLACK, 0, 0, 0)

  if (key !== 'reading') {
    put(item, geo.box(0.34, 0.04, 0.24), BLACK, 0, 1.01, -0.22)
    put(item, geo.box(0.07, 0.3, 0.05), STEEL, 0, 1.15, -0.29)
    put(item, geo.box(1.1, 0.7, 0.07), BLACK, 0, 1.57, -0.28)
    put(item, geo.box(0.92, 0.05, 0.34), BLACK, -0.06, 1.02, 0.2)
    for (let row = 0; row < 3; row++)
      put(item, geo.box(0.82, 0.015, 0.06), neon(row === 1 ? color : 0x4a4462), -0.06, 1.05, 0.1 + row * 0.09)
    put(item, geo.box(0.14, 0.05, 0.2), neon(PINK), 0.6, 1.02, 0.22)
  } else {
    for (const side of [-0.23, 0.23]) put(item, geo.box(0.44, 0.04, 0.55), solid(0xd8d0e0, 0.9), side, 1.02, 0.08, 0, 0, side * 0.3)
    for (let i = 0; i < 4; i++) put(item, geo.box(0.5, 0.09, 0.36), solid([0x7a1f55, 0x1f5a3a, 0x3a2a7a, 0x6a5010][i], 0.8), -0.72, 1.05 + i * 0.095, -0.15, 0, i * 0.25)
  }
  const next = random(index * 37 + color)
  if (next() > 0.35) {
    put(item, geo.cylinder(0.09, 0.09, 0.22, 10), solid(NEONS[index % 4], 0.4, 0.5, 0.25), 0.82, 1.1, 0.1)
    put(item, geo.torus(0.07, 0.018, 6, 10), STEEL, 0.92, 1.1, 0.1)
  } else {
    put(item, geo.cylinder(0.07, 0.07, 0.3, 10), solid(GREEN, 0.3, 0.7, 0.2), 0.8, 1.14, 0.15)
    put(item, geo.cylinder(0.07, 0.07, 0.3, 10), solid(PINK, 0.3, 0.7, 0.2), 0.93, 1.06, 0.3, Math.PI / 2, 0, 0.6)
  }
  if (index % 2 === 0) lamp(item, -0.88, -0.2, index % 4 ? CYAN : YELLOW)
}

export function chair(parent, x, z, face, color) {
  const item = group(parent, x, z, face)
  put(item, geo.box(0.72, 0.13, 0.68), LEATHER, 0, 0.53, 0)
  put(item, geo.box(0.66, 0.62, 0.12), LEATHER, 0, 1.0, -0.38, -0.08)
  put(item, geo.box(0.68, 0.04, 0.13), neon(color), 0, 1.33, -0.41, -0.08)
  put(item, geo.box(0.1, 0.45, 0.08), BLACK, 0, 0.7, -0.36)
  put(item, geo.cylinder(0.055, 0.055, 0.4, 8), STEEL, 0, 0.3, 0)
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2
    put(item, geo.box(0.07, 0.05, 0.42), BLACK, Math.sin(angle) * 0.2, 0.11, Math.cos(angle) * 0.2, 0, angle)
    put(item, geo.sphere(0.06, 8, 6), BLACK, Math.sin(angle) * 0.4, 0.06, Math.cos(angle) * 0.4)
  }
}

export function sofa(parent, x, z, w, face, color) {
  const item = group(parent, x, z, face)
  put(item, geo.box(w, 0.3, 1.1), BLACK, 0, 0.22, 0)
  put(item, geo.box(w, 0.85, 0.26), LEATHER, 0, 0.82, -0.52)
  put(item, geo.box(w + 0.02, 0.05, 0.28), neon(color), 0, 1.27, -0.52)
  for (let i = 0; i < 3; i++) {
    const cx = (i - 1) * (w / 3)
    put(item, geo.box(w / 3 - 0.08, 0.22, 0.92), LEATHER, cx, 0.46, 0.08)
    for (let j = -2; j <= 2; j++) put(item, geo.sphere(0.035, 6, 6), STEEL, cx + j * 0.3, 1.02, -0.38)
  }
  for (const side of [-1, 1]) {
    put(item, geo.box(0.24, 0.55, 1.15), LEATHER, side * (w / 2 + 0.08), 0.55, 0)
    put(item, geo.cylinder(0.13, 0.13, 1.15, 10), BLACK, side * (w / 2 + 0.08), 0.85, 0, Math.PI / 2)
  }
}

export function shelf(parent, x, z, w, seed) {
  const next = random(seed)
  put(parent, geo.box(w, 2.6, 0.1), BLACK, x, 1.3, z - 0.2)
  for (const side of [-w / 2, w / 2]) put(parent, geo.box(0.09, 2.6, 0.5), DARK, x + side, 1.3, z)
  for (let level = 0; level < 4; level++) {
    const y = 0.15 + level * 0.65
    put(parent, geo.box(w, 0.07, 0.5), DARK, x, y, z)
    if (level === 3) break
    for (let cursor = -w / 2 + 0.15; cursor < w / 2 - 0.15;) {
      const width = 0.08 + Math.floor(next() * 3) * 0.04
      const height = 0.34 + Math.floor(next() * 3) * 0.08
      const tone = next()
      const look = tone > 0.86 ? neon(NEONS[Math.floor(next() * 4)]) : solid([0x4a2440, 0x233a52, 0x2f4a30, 0x55451f, 0x3a3844][Math.floor(tone * 5.8)], 0.8)
      put(parent, geo.box(width, height, 0.3), look, x + cursor + width / 2, y + 0.04 + height / 2, z + 0.06)
      cursor += width + 0.02
    }
  }
}

export function rack(parent, x, z, leds, seed) {
  const next = random(seed)
  put(parent, geo.box(1.7, 2.9, 0.6), solid(0x15151c, 0.35, 0.7), x, 1.45, z)
  for (let unit = 0; unit < 7; unit++) {
    const y = 0.3 + unit * 0.37
    put(parent, geo.box(1.45, 0.3, 0.04), BLACK, x, y, z + 0.31)
    for (let i = 0; i < 4; i++) put(parent, geo.box(0.07, 0.06, 0.02), leds[Math.floor(next() * leds.length)], x - 0.55 + i * 0.14, y, z + 0.34)
    put(parent, geo.box(0.5, 0.04, 0.02), STEEL, x + 0.3, y, z + 0.34)
  }
  for (const side of [-0.8, 0.8]) put(parent, geo.box(0.05, 2.9, 0.05), neon(0xff6a00), x + side, 1.45, z + 0.3)
}

export function counter(parent, x, z, w, color) {
  put(parent, geo.box(w, 1.05, 0.8), DARK, x, 0.53, z)
  put(parent, geo.box(w + 0.15, 0.09, 0.95), TOP, x, 1.1, z)
  put(parent, geo.box(w, 0.05, 0.03), neon(color), x, 0.95, z + 0.42)
  for (let i = 0; i < Math.floor(w / 0.6); i++) put(parent, geo.box(0.2, 0.85, 0.02), solid(YELLOW, 0.6, 0, 0.15), x - w / 2 + 0.45 + i * 0.6, 0.48, z + 0.41, 0, 0, -0.5)
}

export function coffeeMachine(parent, x, z) {
  put(parent, geo.box(0.9, 0.95, 0.6), solid(0x5a5a68, 0.3, 0.85), x, 1.62, z)
  put(parent, geo.box(0.6, 0.35, 0.05), BLACK, x, 1.5, z + 0.3)
  put(parent, geo.box(0.5, 0.18, 0.02), neon(GREEN), x, 1.9, z + 0.32)
  put(parent, geo.cylinder(0.1, 0.08, 0.2, 10), solid(PINK, 0.4, 0.3, 0.3), x, 1.25, z + 0.3)
}

export function fridge(parent, x, z) {
  put(parent, geo.box(1.1, 2.5, 0.8), solid(0x25252e, 0.3, 0.7), x, 1.25, z)
  put(parent, geo.box(1.1, 0.03, 0.02), BLACK, x, 1.65, z + 0.41)
  put(parent, geo.box(0.07, 0.6, 0.07), STEEL, x + 0.4, 1.1, z + 0.44)
  for (let i = 0; i < 5; i++) put(parent, geo.box(0.22, 0.16, 0.01), neon(NEONS[i % 4]), x - 0.3 + (i % 3) * 0.24, 1.9 + (i % 2) * 0.25, z + 0.41, 0, 0, (i - 2) * 0.15)
}

export function arcade(parent, x, z, turn, screen) {
  const item = group(parent, x, z, turn)
  put(item, geo.box(1, 1.9, 0.8), solid(0x2a0f45, 0.6, 0.2), 0, 0.95, 0)
  put(item, geo.box(0.82, 0.62, 0.03), screen, 0, 1.45, 0.42, -0.15)
  put(item, geo.box(0.95, 0.08, 0.35), BLACK, 0, 0.98, 0.52)
  put(item, geo.cylinder(0.025, 0.025, 0.2, 6), STEEL, -0.2, 1.1, 0.55)
  put(item, geo.sphere(0.06, 8, 8), neon(PINK), -0.2, 1.22, 0.55)
  for (let i = 0; i < 3; i++) put(item, geo.cylinder(0.045, 0.045, 0.05, 8), neon(NEONS[i]), 0.05 + i * 0.13, 1.04, 0.55)
  put(item, geo.box(1, 0.3, 0.82), neon(PURPLE), 0, 2.05, 0)
}

export function cactus(parent, x, z) {
  put(parent, geo.cylinder(0.32, 0.25, 0.55, 8), DARK, x, 0.28, z)
  put(parent, geo.torus(0.32, 0.035, 6, 16), neon(PINK), x, 0.55, z, Math.PI / 2)
  put(parent, geo.capsule(0.16, 0.7, 4, 8), solid(0x2f8f3a, 0.8), x, 1.05, z)
  for (const side of [-1, 1]) {
    put(parent, geo.capsule(0.09, 0.22, 4, 8), solid(0x2f8f3a, 0.8), x + side * 0.24, 1.0 + side * 0.12, z, 0, 0, -side * 0.9)
    for (let i = 0; i < 5; i++) put(parent, geo.cone(0.02, 0.12, 4), neon(0xf4f4f8), x + side * 0.18, 0.75 + i * 0.16, z + 0.04, 0, 0, -side * 1.57)
  }
}

export function pipes(parent, x, z, length, turn, y) {
  const item = group(parent, x, z, turn)
  for (const [offset, radius, color] of [[0, 0.09, 0x3a3444], [0.24, 0.05, 0x5a1a44]]) {
    put(item, geo.cylinder(radius, radius, length, 8), solid(color, 0.4, 0.7), 0, y + offset, 0, 0, 0, Math.PI / 2)
    for (let at = -length / 2 + 0.6; at < length / 2; at += 2.4)
      put(item, geo.cylinder(radius * 1.5, radius * 1.5, 0.12, 8), STEEL, at, y + offset, 0, 0, 0, Math.PI / 2)
  }
}

export function stage(parent, x, z) {
  put(parent, geo.box(9.5, 0.3, 8.5), solid(0x17151d, 0.6, 0.4), x, 0.1, z)
  put(parent, geo.box(9.5, 0.05, 0.08), neon(PINK), x, 0.27, z + 4.27)
  put(parent, geo.box(9.5, 0.05, 0.08), neon(CYAN), x, 0.27, z - 4.27)
  for (const side of [-3.5, 3.5]) {
    for (let level = 0; level < 2; level++) {
      put(parent, geo.box(1.8, 1.25, 1.1), BLACK, x + side, 0.9 + level * 1.3, z - 2.4)
      for (const cone of [-0.42, 0.42]) put(parent, geo.torus(0.32, 0.07, 8, 18), DARK, x + side + cone, 0.9 + level * 1.3, z - 1.83)
    }
    put(parent, geo.box(0.6, 0.06, 0.02), neon(PINK), x + side, 2.72, z - 1.83)
  }
  put(parent, geo.cylinder(0.95, 0.95, 0.85, 20), solid(0x8f1140, 0.3, 0.6), x, 1.2, z - 1.9, Math.PI / 2)
  put(parent, geo.cylinder(0.78, 0.78, 0.04, 20), solid(0xd8d8e0, 0.8), x, 1.2, z - 1.45, Math.PI / 2)
  for (const [dx, dy] of [[-0.9, 2], [0.9, 2], [-1.6, 1.2]]) put(parent, geo.cylinder(0.4, 0.4, 0.45, 16), solid(0x8f1140, 0.3, 0.6), x + dx, dy, z - 2.2)
  for (const dx of [-2, 2]) {
    put(parent, geo.cylinder(0.035, 0.035, 2.3, 6), STEEL, x + dx, 1.35, z - 2)
    put(parent, geo.cylinder(0.6, 0.6, 0.04, 20), solid(0xc9a227, 0.3, 0.85), x + dx, 2.5, z - 2, 0.1)
  }
  const guitar = group(parent, x + 2.6, z + 0.6, -0.5)
  put(guitar, geo.box(0.7, 0.8, 0.16), solid(GREEN, 0.3, 0.5, 0.25), 0, 0.75, 0, 0, 0, 0.2)
  put(guitar, geo.box(0.14, 1.3, 0.09), DARK, -0.22, 1.7, 0, 0, 0, 0.2)
  put(guitar, geo.box(0.24, 0.3, 0.1), BLACK, -0.38, 2.45, 0, 0, 0, 0.5)
  put(parent, geo.cylinder(0.03, 0.03, 1.9, 6), STEEL, x - 1.2, 1.15, z + 1)
  put(parent, geo.sphere(0.16, 10, 8), BLACK, x - 1.2, 2.15, z + 1)
}
