import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ROOMS, SEATS, FURNITURE, WALLS, CORRIDORS, HALF, LANE, DOOR, GATE_Z } from './nav.js'
import { PINK, GREEN, CYAN, PURPLE, YELLOW, NEONS, geo, solid, neon, glow, decal, put } from './kit.js'
import { floorTexture, asphaltTexture, brickTexture, signTexture, scrawlTexture, posterTextures, screenTexture } from './art.js'
import * as props from './props.js'
import { createChairs } from './chairs.js'

const SCREEN_KIND = { coding: 'code', running: 'terminal', thinking: 'code', external: 'chart', reading: 'doc' }

function lights(scene) {
  scene.background = new THREE.Color(0x040406)
  scene.fog = new THREE.Fog(0x05060f, 85, 170)
  scene.add(new THREE.HemisphereLight(0x5a6cb0, 0x0c0a18, 0.55))
  const sun = new THREE.DirectionalLight(0x7f95ff, 0.45)
  sun.position.set(12, 34, 20)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0004
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, far: 90 })
  scene.add(sun)
  for (const [x, z, color] of [[-LANE, -LANE, PINK], [LANE, -LANE, GREEN], [-LANE, LANE, CYAN], [LANE, LANE, PURPLE]]) {
    const light = new THREE.PointLight(color, 55, 19, 1.8)
    light.position.set(x, 3.5, z)
    scene.add(light)
  }
  for (const room of Object.values(ROOMS)) {
    const tint = new THREE.Color(0xffe2c4).lerp(new THREE.Color(room.color), 0.25)
    const lamp = new THREE.PointLight(tint, 260, 12.5, 1.5)
    lamp.position.set(room.x, 4.6, room.z)
    scene.add(lamp)
  }
}

function bake(scene, source) {
  source.updateMatrixWorld(true)
  const batches = new Map()
  source.traverse(object => {
    if (!object.isMesh) return
    const key = `${object.material.uuid}|${object.castShadow}`
    const batch = batches.get(key) ?? batches.set(key, { material: object.material, shadow: object.castShadow, parts: [] }).get(key)
    batch.parts.push(object.geometry.clone().applyMatrix4(object.matrixWorld))
  })
  for (const { material, shadow, parts } of batches.values()) {
    const merged = new THREE.Mesh(mergeGeometries(parts), material)
    merged.castShadow = shadow
    merged.receiveShadow = !material.isMeshBasicMaterial
    merged.matrixAutoUpdate = false
    scene.add(merged)
    parts.forEach(part => part.dispose())
  }
}

function ground(statics) {
  put(statics, geo.box(46, 0.4, 44.8), solid(0x07070a, 0.95), 0, -0.46, -0.6)
  for (const side of [-1, 1]) {
    put(statics, geo.box(21.7, 1.5, 0.3), solid(0x1c1a24, 0.7, 0.2), side * 12.15, 0.55, GATE_Z)
    put(statics, geo.box(21.7, 0.07, 0.34), neon(0x8a1672), side * 12.15, 1.34, GATE_Z)
    put(statics, geo.box(0.3, 2.6, 0.4), solid(0x2d2a38, 0.4, 0.7), side * 1.45, 1.3, GATE_Z)
  }
  put(statics, geo.box(3.2, 0.3, 0.4), solid(0x2d2a38, 0.4, 0.7), 0, 2.72, GATE_Z)
  put(statics, geo.plane(3, 0.75), decal(signTexture('SAÍDA', GREEN, 12)), 0, 3.25, GATE_Z - 0.2)
  props.floorGlow(statics, 0, GATE_Z - 0.9, 3, 1.8, GREEN, 0.35)
  const asphalt = asphaltTexture()
  CORRIDORS.forEach((c, i) => {
    const w = c.x1 - c.x0
    const d = c.z1 - c.z0
    const map = asphalt.clone()
    map.repeat.set(w / 3.5, d / 3.5)
    put(statics, geo.box(w, 0.2, d), new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.35 }), (c.x0 + c.x1) / 2, -0.14 + i * 0.002, (c.z0 + c.z1) / 2)
  })
  for (const line of [-LANE, LANE]) {
    for (let t = -15.5; t <= 20; t += 1.6) {
      if (t <= 15.5) put(statics, geo.box(0.8, 0.02, 0.07), neon(0x8a1672), t, -0.02, line)
      if (t > -LANE) put(statics, geo.box(0.07, 0.02, 0.8), neon(0x1f8c0c), line, -0.015, t)
    }
  }
  for (const [text, color, x, z, width, turn] of [
    ['FAÇA VOCÊ MESMO', PINK, 0, -LANE, 7, 0],
    ['ANARQUIA ORGANIZADA', CYAN, 0, LANE, 8, 0],
    ['SEM FUTURO SEM BUG', YELLOW, -LANE, 1, 6.5, Math.PI / 2],
    ['PROIBIDO COMMIT DIRETO', GREEN, LANE, 1, 6.5, -Math.PI / 2],
  ]) {
    const item = props.group(statics, x, z, turn)
    put(item, geo.plane(width, width / 4), decal(scrawlTexture(text, color), 0.5), 0, 0.02, 0, -Math.PI / 2)
  }
  for (const x of [-REACH_EDGE, REACH_EDGE]) {
    for (let z = -20; z <= 20; z += 2.5) {
      put(statics, geo.cylinder(0.07, 0.07, 1.6, 6), solid(0x2a2833, 0.4, 0.8), x, 0.6, z)
      put(statics, geo.sphere(0.11, 8, 8), neon(z % 5 ? PINK : CYAN), x, 1.45, z)
    }
    for (const y of [0.6, 1.1]) put(statics, geo.box(0.04, 0.04, 40), solid(0x2a2833, 0.4, 0.8), x, y, 0)
  }
}

const REACH_EDGE = 21.5

function walls(statics) {
  const brick = brickTexture()
  const face = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.85 })
  for (const wall of WALLS) {
    const room = ROOMS[wall.key]
    const tall = wall.side === 'n' || wall.side === 'w'
    const height = tall ? 2.3 : 0.45
    put(statics, geo.box(wall.w, height, wall.d), face, wall.x, height / 2, wall.z)
    put(statics, geo.box(wall.w, 0.07, wall.d), tall ? solid(0x3a3548, 0.4, 0.6) : neon(room.color), wall.x, height + 0.035, wall.z)
    if (!tall) continue
    const flat = wall.side === 'n'
    const x = wall.x + (flat ? 0 : 0.14)
    const z = wall.z + (flat ? 0.14 : 0)
    put(statics, geo.cylinder(0.045, 0.045, (flat ? wall.w : wall.d) - 0.5, 6), neon(room.color), x, 2.08, z, flat ? 0 : Math.PI / 2, 0, flat ? Math.PI / 2 : 0)
  }
}

function decorate(statics) {
  const posters = posterTextures()
  const tags = {
    reading: ['LEIA O LOG', PINK], coding: ['QUEBRA E CONSERTA', GREEN], running: ['SUDO PUNK', PINK],
    thinking: ['PENSE ALTO', PURPLE], meeting: ['NINGUÉM MANDA', PINK], external: ['PLUGADO', GREEN],
    waiting: ['CADÊ VOCÊ?', CYAN], idle: ['CAFÉ OU CAOS', YELLOW],
  }
  Object.entries(ROOMS).forEach(([key, room], index) => {
    const west = room.x - HALF + 0.23
    const north = room.z - HALF + 0.23
    const [text, color] = tags[key]
    if (room.door !== 'w') {
      put(statics, geo.plane(4.6, 1.15), decal(scrawlTexture(text, color, -0.05), 0.95), west, 1.15, room.z - 1.6, 0, Math.PI / 2)
      for (let i = 0; i < 2; i++) put(statics, geo.plane(1.05, 1.45), decal(posters[(index + i) % 4]), west + 0.005, 1.2, room.z + 1.9 + i * 1.35, i ? 0.05 : -0.04, Math.PI / 2)
      props.pipes(statics, room.x - HALF + 0.3, room.z + 0.2, 10, Math.PI / 2, 0.22)
    }
    if (room.kind === 'meeting' || room.kind === 'lounge') {
      for (let i = 0; i < 4; i++) put(statics, geo.plane(1.1, 1.5), decal(posters[(index + i + 1) % 4]), room.x - 3.6 + i * 2.4, 1.25, north, 0, 0, i % 2 ? 0.06 : -0.05)
    }
    props.floorGlow(statics, room.x, north + 0.6, 11, 2.6, room.color, 0.32)
    props.floorGlow(statics, room.x, room.z, 10, 10, room.color, 0.07, 0.012)

    const gateX = room.x + (room.door === 'e' ? HALF : room.door === 'w' ? -HALF : 0)
    const gateZ = room.z + (room.door === 's' ? HALF : 0)
    const side = room.door !== 's'
    for (const offset of [-DOOR / 2, DOOR / 2]) {
      const x = gateX + (side ? 0 : offset)
      const z = gateZ + (side ? offset : 0)
      put(statics, geo.box(0.24, 1.35, 0.24), solid(0x2d2a38, 0.4, 0.7), x, 0.68, z)
      put(statics, geo.box(0.28, 0.14, 0.28), neon(room.color), x, 1.42, z)
    }
    put(statics, geo.box(side ? 0.3 : DOOR, 0.02, side ? DOOR : 0.3), neon(room.color), gateX, 0.008, gateZ)
  })
}

export function buildWorld(scene) {
  lights(scene)
  const statics = new THREE.Group()
  const live = {}
  for (const kind of ['code', 'terminal', 'doc', 'chart']) {
    const screen = screenTexture(kind)
    live[kind] = { ...screen, material: new THREE.MeshBasicMaterial({ map: screen.texture, fog: false }) }
  }
  const off = solid(0x14131c, 0.15, 0.8)
  const leds = [0x39ff14, 0xff6a00, 0x00e5ff].map(color => new THREE.MeshBasicMaterial({ color }))
  const screens = []
  const signs = []
  const chairs = createChairs(scene)

  ground(statics)
  walls(statics)
  decorate(statics)

  Object.entries(ROOMS).forEach(([key, room], index) => {
    const floor = put(scene, geo.box(11, 0.2, 11), new THREE.MeshStandardMaterial({ map: floorTexture(key, room.color, index * 97 + 13), roughness: 0.75, metalness: 0.15 }), room.x, -0.1, room.z)
    floor.castShadow = false

    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(room.label.toUpperCase(), room.color, index * 31 + 7), depthTest: false, fog: false }))
    sign.scale.set(6.4, 1.6, 1)
    sign.position.set(room.x, 3.5, room.z - HALF)
    signs.push([key, sign.material])
    sign.renderOrder = 10
    scene.add(sign)

    FURNITURE[key].forEach((item, i) => {
      if (item.kind === 'chair') chairs.add(`${key}:${i}`, item.x, item.z, item.face, room.color)
      if (item.kind === 'sofa') props.sofa(statics, item.x, item.z, item.w - 0.4, item.face, room.color)
      if (item.kind === 'shelf') props.shelf(statics, item.x, item.z, item.w, i * 53 + 5)
      if (item.kind === 'rack') props.rack(statics, item.x, item.z, leds, i * 71 + 9)
      if (item.kind === 'counter') props.counter(statics, item.x, item.z, item.w, room.color)
      if (item.kind === 'wallscreen' || item.kind === 'board') {
        const wide = item.kind === 'wallscreen'
        const width = wide ? item.w : item.w - 0.6
        put(statics, geo.box(width + 0.25, 1.75, 0.1), solid(0x08080c, 0.5, 0.4), item.x, 1.4, item.z - 0.02)
        const look = wide ? live.chart.material : decal(scrawlTexture(key === 'coding' ? 'if (bug) chora()' : 'E SE...?', key === 'coding' ? GREEN : YELLOW))
        put(scene, geo.plane(width, wide ? 1.55 : 1.4), look, item.x, 1.4, item.z + 0.06)
      }
    })

    SEATS[key].forEach((seat, slot) => {
      if (!seat.desk) return
      props.desk(statics, seat.desk.x, seat.desk.z, key, slot, room.color)
      const kind = SCREEN_KIND[key]
      let panel = null
      if (key !== 'reading') panel = put(scene, geo.plane(1, 0.6), off, seat.desk.x, 1.57, seat.desk.z - 0.24)
      const aura = put(scene, geo.plane(2.4, 2), glow(key === 'reading' ? 0xffd27a : key === 'running' ? GREEN : CYAN, 0.42), seat.desk.x, 1.06, seat.desk.z + 0.2, -Math.PI / 2)
      aura.visible = false
      screens.push({ id: `${key}:${slot}`, panel, aura, on: live[kind].material })
    })
  })

  const meeting = ROOMS.meeting
  const table = FURNITURE.meeting.find(item => item.kind === 'table')
  put(statics, geo.cylinder(table.r, table.r - 0.08, 0.14, 10), solid(0x26222f, 0.3, 0.65), table.x, 1, table.z)
  put(statics, geo.cylinder(0.35, 0.95, 0.95, 10), solid(0x0c0c11, 0.5, 0.4), table.x, 0.48, table.z)
  put(statics, geo.torus(table.r, 0.04, 6, 10), neon(meeting.color), table.x, 1.08, table.z, Math.PI / 2)
  put(statics, geo.torus(0.7, 0.03, 6, 32), neon(CYAN), table.x, 1.09, table.z, Math.PI / 2)
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2
    put(statics, geo.cylinder(0.08, 0.08, 0.26, 8), solid(NEONS[i % 4], 0.3, 0.7, 0.3), table.x + Math.cos(angle) * 1.35, 1.2, table.z + Math.sin(angle) * 1.35)
    put(statics, geo.box(0.34, 0.015, 0.46), solid(0xd8d0e0, 0.9), table.x + Math.cos(angle + 0.4) * 1.45, 1.08, table.z + Math.sin(angle + 0.4) * 1.45, 0, -angle)
  }
  const hologram = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 1), new THREE.MeshBasicMaterial({ color: meeting.color, wireframe: true, fog: false }))
  hologram.position.set(table.x, 2, table.z)
  scene.add(hologram)

  const waiting = ROOMS.waiting
  const idle = ROOMS.idle
  put(statics, geo.sphere(0.18, 12, 8), solid(0xc9a227, 0.3, 0.9), waiting.x + 1.6, 1.22, waiting.z - 4.7)
  const beacon = put(scene, geo.cylinder(0.18, 0.22, 0.3, 10), new THREE.MeshBasicMaterial({ color: waiting.color }), waiting.x - 1.4, 1.32, waiting.z - 4.7)
  const flare = put(scene, geo.plane(4, 4), glow(waiting.color, 0.5), waiting.x - 1.4, 0.03, waiting.z - 4, -Math.PI / 2)
  props.cactus(statics, waiting.x - 4.6, waiting.z - 4.5)
  props.cactus(statics, waiting.x - 4.6, waiting.z + 4.5)
  props.coffeeMachine(statics, idle.x - 1.4, idle.z - 4.8)
  for (let i = 0; i < 6; i++) put(statics, geo.cylinder(0.1, 0.1, 0.34, 8), solid(NEONS[i % 4], 0.3, 0.7, 0.3), idle.x + 0.1 + i * 0.28, 1.32, idle.z - 4.7)
  props.fridge(statics, idle.x + 4.5, idle.z - 4.7)
  props.arcade(statics, idle.x + 4.6, idle.z + 3.9, -Math.PI / 2 - 0.3, live.chart.material)
  props.cactus(statics, idle.x - 4.6, idle.z - 4.5)
  for (const key of ['reading', 'coding', 'thinking', 'external', 'running', 'meeting']) {
    props.cactus(statics, ROOMS[key].x + 4.85, ROOMS[key].z - 2.4)
  }
  props.stage(statics, 0, 14.5)
  put(statics, geo.plane(8.6, 2.15), decal(scrawlTexture('NO FUTURE, SÓ DEPLOY', GREEN)), 0, 0.28, 17, -Math.PI / 2)
  put(statics, geo.plane(8, 2), decal(signTexture('OFICINA DO CAOS', PINK, 3)), 0, 4.4, 11.2)

  bake(scene, statics)
  chairs.build()

  let clock = 0
  return {
    chairs,
    animate(delta, time, busy, zoom, focused) {
      for (const [key, sign] of signs) sign.opacity = zoom > 1.7 && key !== focused ? 0.22 : 1
      clock += delta
      if (clock > 0.16) {
        clock = 0
        Object.values(live).forEach(screen => screen.tick())
        leds.forEach((led, i) => led.color.setHex(Math.random() > 0.35 ? [0x39ff14, 0xff6a00, 0x00e5ff][i] : 0x16161c))
      }
      hologram.rotation.set(time * 0.3, time * 0.6, 0)
      hologram.position.y = 2 + Math.sin(time * 1.5) * 0.12
      const flash = Math.sin(time * 4) > 0
      beacon.material.color.setHex(flash ? waiting.color : 0x3a0a12)
      flare.visible = flash
      for (const screen of screens) {
        const on = busy.has(screen.id)
        screen.aura.visible = on
        if (screen.panel) screen.panel.material = on ? screen.on : off
      }
    },
  }
}
