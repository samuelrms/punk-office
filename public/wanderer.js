import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { ROOMS, CORRIDORS, STAGE, GATE_Z, HALF } from './nav.js'
import { geo, solid, neon, glow, put } from './kit.js'
import { createPunk, animate, labelHeight, takeOutside } from './punk.js'
import { createSmoke } from './smoke.js'
import { still } from './life.js'
import { floorHeight, YARD_AREA } from './petnav.js'

const SPEED = 1.15
const TALL = 1.24
const SEED = 4099
const CYCLE = 6.5
const REACH = 2.6
const LANDING = { x: 7.25, z: 3 }
const SKIN = { light: 0xf7d6bd, tan: 0xd9a074, brown: 0xa9714b, dark: 0x6e4630 }
const LOOK = { skin: 'light', hairStyle: 'long', hairColor: '#d9481c', outfit: '#47522f' }
const COMPANION = { key: 'companion', species: 'dog', name: 'Farofa', about: 'Branca com pintinhas pretas. Não desgruda do dono.' }
const MUSING = ['que brisa', 'suaaave', 'cadê eu?', 'larica…', 'uou, cores', 'teto gira', 'de boaça', 'que nuvem!', 'hehehe']
const LINES = {
  agent: { say: ['e aí, mano', 'relaxa aí', 'tudo flui', 'respira'], reply: ['opa…', 'tô focado', 'hein?', 'valeu!'] },
  resident: { say: ['som massa!', 'amo vocês', 'toca outra!'], reply: ['haha', 'valeu!', 'senta aí'] },
  pet: { say: ['que fofo!', 'oi, bicho', 'irmãozinho'] },
}
const GESTURES = {
  sky: 'olhando pro nada lá em cima',
  hand: 'descobrindo a própria mão',
  laugh: 'rindo sozinho',
  sway: 'balançando numa música que só ele ouve',
  stretch: 'se espreguiçando sem pressa',
}

const between = (low, high) => low + Math.random() * (high - low)
const pick = list => list[Math.floor(Math.random() * list.length)]

export const AREAS = [
  ...Object.values(ROOMS).map(room => ({ label: `na sala ${room.label}`, x0: room.x - HALF + 1, x1: room.x + HALF - 1, z0: room.z - HALF + 1, z1: room.z + HALF - 1 })),
  ...CORRIDORS.map(area => ({ ...area, label: 'pelos corredores' })),
  { label: 'perto do palco', x0: STAGE.x - STAGE.w / 2, x1: STAGE.x + STAGE.w / 2, z0: STAGE.z - STAGE.d / 2, z1: STAGE.z + STAGE.d / 2 },
  { ...YARD_AREA, label: 'pelo quintal' },
  { ...YARD_AREA, label: 'pelo quintal' },
]

const style = document.createElement('style')
style.textContent = `
  .resident-tag.wanderer { background: #a8e06a; }
  .resident-tag.wanderer::before { content: "☁ "; }
`
document.head.append(style)

const HALO = new THREE.SpriteMaterial({ map: glow(0xff7a22, 1).map, color: 0xff7a22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
const chain = new THREE.Quaternion()
const lean = new THREE.Quaternion()
const AXIS = new THREE.Vector3(1, 0, 0)
const source = new THREE.Vector3()
const ahead = new THREE.Vector3()

function joint(hand) {
  const group = new THREE.Group()
  group.position.set(-0.05, -0.17, 0.06)
  hand.add(group)
  const paper = neon(0xf1ead6)
  const parts = [
    put(group, geo.cylinder(0.034, 0.034, 0.1, 8), neon(0xc79a5b), 0, 0, -0.04, Math.PI / 2),
    put(group, geo.cylinder(0.08, 0.036, 0.4, 9), paper, 0, 0, 0.21, Math.PI / 2),
    put(group, geo.cylinder(0.06, 0.08, 0.05, 9), neon(0x8d8781), 0, 0, 0.43, Math.PI / 2),
  ]
  const tip = put(group, geo.sphere(0.06, 8, 8), neon(0xff6a1f), 0, 0, 0.46)
  const ember = new THREE.Sprite(HALO)
  ember.position.set(0, 0, 0.48)
  group.add(ember)
  for (const part of [...parts, tip, ember]) part.userData.keep = true
  return { group, tip, ember }
}

export function createWanderer({ entry, scene, yard, people, everyone, band, brain, emotes, info, compact, onPick }) {
  const look = { ...LOOK }
  for (const key of Object.keys(look)) if (entry[key]) look[key] = entry[key]
  const id = 'wanderer'
  const options = {
    skin: SKIN[look.skin],
    hairStyle: look.hairStyle,
    hairColor: parseInt(look.hairColor.slice(1), 16),
    outfit: parseInt(look.outfit.slice(1), 16),
    glasses: entry.glasses,
    tee: entry.tee,
    beard: entry.beard,
    trim: entry.accent ? parseInt(entry.accent.slice(1), 16) : 0x8fd46a,
  }
  const punk = createPunk({ id, name: entry.name, parent: null }, SEED, options)
  const element = Object.assign(document.createElement('div'), { className: 'resident' })
  const tag = Object.assign(document.createElement('span'), { className: 'resident-tag wanderer', textContent: entry.name })
  element.append(tag)
  const label = new CSS2DObject(element)
  label.center.set(0.5, 1)
  punk.group.add(label)

  const grid = brain.grids.small
  const start = grid.nearest(LANDING.x, LANDING.z)
  const person = {
    ...punk,
    resident: true,
    agent: { id, name: entry.name, parent: null },
    seat: null,
    seed: SEED,
    room: 'transit',
    pose: 'stand',
    sit: 0,
    walking: false,
    outside: false,
    path: [],
    scale: TALL,
    doing: 'acordando',
  }
  person.prop = new THREE.Group()
  compact(person)
  const roll = joint(person.arms[1].hand)
  punk.group.scale.set(1.1, TALL, 1.1)
  punk.group.position.set(grid.cellX(start), floorHeight(grid.cellX(start), grid.cellZ(start)), grid.cellZ(start))
  scene.add(punk.group)
  everyone.add(person)

  const smoke = createSmoke(new THREE.Vector3(0, -1000, 0))
  smoke.mesh.material.uniforms.cold.value.set(0x9fbc8e)
  scene.add(smoke.mesh)

  const route = new Float32Array(128)
  let hang = 2
  let gesture = 'sway'
  let social = 1
  let cooldown = 3
  let area = null
  let friend = null

  brain.adopt(COMPANION, person)

  function stroll() {
    area = pick(AREAS.filter(other => other.label !== area?.label))
    const { position } = person.group
    const count = grid.path(position.x, position.z, between(area.x0, area.x1), between(area.z0, area.z1), route)
    if (!count) return void (hang = 1)
    person.path = Array.from({ length: count }, (_, i) => ({ x: route[i * 2], z: route[i * 2 + 1] }))
    person.doing = `perambulando ${area.label}`
    friend = null
  }

  function stop(seconds, doing, toward) {
    person.path = []
    person.walking = false
    hang = seconds
    gesture = null
    friend = toward ?? null
    person.doing = doing
  }

  function greet(other, name, kind) {
    stop(between(4, 7), `trocando uma ideia com ${name}`, other.group.position)
    cooldown = between(12, 24)
    emotes.say(person, pick(LINES[kind].say))
    setTimeout(() => other.group.visible && emotes.say(other, pick(LINES[kind].reply)), 1100)
  }

  function mingle() {
    const { x, z } = person.group.position
    const near = other => other.group.visible && Math.hypot(other.group.position.x - x, other.group.position.z - z) < REACH
    const resident = band.find(near)
    const agent = [...people.values()].find(near)
    if (resident && (!agent || Math.random() < 0.5)) return greet(resident, resident.agent.name, 'resident')
    if (agent) return greet(agent, agent.agent.name, 'agent')
    stop(between(4, 6), person.doing)
    const pet = brain.cuddle(person)
    if (!pet) return void (hang = 0)
    cooldown = between(8, 16)
    person.doing = `fazendo carinho em ${pet.name}`
    emotes.say(person, pick(LINES.pet.say))
  }

  function move(delta) {
    const { position } = person.group
    let budget = SPEED * delta
    let heading = null
    while (person.path.length && budget > 0) {
      const next = person.path[0]
      const dx = next.x - position.x
      const dz = next.z - position.z
      const length = Math.hypot(dx, dz)
      if (length > 1e-3) heading = Math.atan2(dx, dz)
      if (length <= budget) {
        position.x = next.x
        position.z = next.z
        person.path.shift()
        budget -= length
      } else {
        position.x += (dx / length) * budget
        position.z += (dz / length) * budget
        budget = 0
      }
    }
    position.y = floorHeight(position.x, position.z)
    person.walking = person.path.length > 0
    if (!person.walking && friend) heading = Math.atan2(friend.x - position.x, friend.z - position.z)
    if (heading === null) return
    const gap = Math.atan2(Math.sin(heading - person.body.rotation.y), Math.cos(heading - person.body.rotation.y))
    person.body.rotation.y += gap * Math.min(1, delta * 5)
  }

  function set(object, x, y, z) {
    object.rotation.x = x
    object.rotation.y = y
    object.rotation.z = z
  }

  function daze(time) {
    const { arms, head, torso, body, eyes, mouth } = person
    const [left] = arms
    const calm = still.matches
    body.rotation.z = calm ? 0 : Math.sin(time * 1.3) * (gesture === 'sway' && !person.walking ? 0.12 : 0.045)
    head.rotation.z = calm ? 0.1 : Math.sin(time * 0.8) * 0.16
    for (const eye of eyes) eye.scale.y *= 0.4
    if (person.walking || friend || brain.gestures.has(person)) return
    if (gesture === 'sky') head.rotation.x = -0.55
    if (gesture === 'hand') {
      set(left.shoulder, -1.15, 0, -0.1)
      set(left.elbow, -1.35, calm ? 0 : Math.sin(time * 1.6) * 0.8, 0)
      head.rotation.x = 0.3
      head.rotation.y = -0.35
    }
    if (gesture === 'laugh') {
      torso.rotation.x = -0.12 + (calm ? 0 : Math.abs(Math.sin(time * 9)) * 0.14)
      mouth.scale.y = calm ? 3 : 2 + Math.abs(Math.sin(time * 9)) * 2.5
    }
    if (gesture === 'stretch') {
      set(left.shoulder, -2.8, 0, -0.45)
      set(left.elbow, -0.3, 0, 0)
      head.rotation.x = -0.25
    }
  }

  function smoking(time, delta) {
    const { arms, head } = person
    const [, right] = arms
    const calm = still.matches
    const breath = time % CYCLE
    const dragging = !calm && breath < 1.8
    const exhaling = !calm && breath > 2.2 && breath < 3.8
    if (dragging) {
      set(right.shoulder, -1.15, -0.15, -0.9)
      set(right.elbow, -1.25, 0, 0)
    } else {
      set(right.shoulder, -0.45, 0, 0.12)
      set(right.elbow, -1.15, 0, 0)
    }
    if (exhaling) head.rotation.x -= 0.3
    chain.copy(right.shoulder.quaternion).multiply(right.elbow.quaternion).invert()
    roll.group.quaternion.copy(chain).multiply(lean.setFromAxisAngle(AXIS, dragging ? 0.12 : -0.35))
    const heat = dragging ? 1 : 0.4
    roll.tip.scale.setScalar(0.9 + heat * 0.4)
    roll.ember.scale.setScalar(0.2 + heat * 0.34)
    punk.group.updateMatrixWorld(true)
    roll.tip.getWorldPosition(source)
    if (calm) {
      for (let i = 0; i < 4; i++) smoke.mark(source.x + (i % 2) * 0.14, source.y + 0.25 + i * 0.4, source.z, 0.36 + i * 0.24, 0.7 - i * 0.14)
      return
    }
    person.smoking = true
    person.wisp += delta * 7
    if (person.wisp >= 1) {
      person.wisp %= 1
      smoke.emit(person, source, (Math.random() - 0.5) * 0.18, 0.65 + Math.random() * 0.25, (Math.random() - 0.5) * 0.18, 3.6, 0.2, 0.95, 0.65)
    }
    person.breath = exhaling ? person.breath + delta * 16 : 0
    if (person.breath < 1) return
    person.breath %= 1
    head.localToWorld(source.set(0, -0.19, 0.46))
    head.localToWorld(ahead.set(0, -0.3, 1.46)).sub(source).normalize()
    const push = 1.1 + Math.random() * 0.5
    smoke.emit(person, source, ahead.x * push + (Math.random() - 0.5) * 0.3, ahead.y * push + 0.45, ahead.z * push + (Math.random() - 0.5) * 0.3, 3.2, 0.3, 1.5, 0.55)
  }

  const spot = new THREE.Vector3()

  function open() {
    info.show(() => person.off ? null : ({
      title: entry.name,
      about: entry.about,
      rows: [['Ocupação', 'Nenhuma, e tá ótimo'], ['Companhia', brain.pets.find(pet => pet.owner === person)?.name], ['Agora', person.doing]],
    }), {
      kind: 'creature',
      name: entry.name,
      at: () => spot.copy(person.group.position).setY(person.group.position.y + 1.7),
    })
  }
  tag.addEventListener('click', () => onPick(entry.name))

  function leave() {
    smoke.mesh.visible = false
  }

  function back() {
    Object.assign(person, { path: [], walking: false, doing: 'acordando' })
    punk.group.position.set(grid.cellX(start), floorHeight(grid.cellX(start), grid.cellZ(start)), grid.cellZ(start))
    hang = 2
    gesture = 'sway'
    cooldown = 3
    friend = null
    smoke.mesh.visible = true
    if (!person.outside) return
    person.outside = false
    scene.add(punk.group, smoke.mesh)
    takeOutside(person, false)
  }

  return {
    figure: { seed: SEED, look: options, person, label, open, leave, back },
    update(delta, time) {
      if (person.off) return
      cooldown -= delta
      social -= delta
      if (person.path.length) move(delta)
      else {
        move(delta)
        hang -= delta
        if (hang <= 0) stroll()
      }
      if (social <= 0) {
        social = 1
        if (cooldown <= 0) mingle()
      }
      if (!person.path.length && !gesture && !friend && !brain.gestures.has(person)) {
        gesture = pick(Object.keys(GESTURES))
        hang = Math.max(hang, between(3, 8))
        person.doing = GESTURES[gesture]
        if (Math.random() < 0.7) emotes.say(person, pick(MUSING))
      }
      if (person.walking) gesture = null
      const outside = person.group.position.z > GATE_Z
      if (outside !== person.outside) {
        person.outside = outside
        ;(outside ? yard : scene).add(person.group, smoke.mesh)
        takeOutside(person, outside)
      }
      animate(person, time * 0.55, delta, smoke)
      daze(time)
      smoking(time, delta)
      smoke.update(delta, 1)
      label.position.y = labelHeight(person.agent, 0)
    },
    hit(raycaster) {
      const exact = !person.off && raycaster.intersectObject(person.body, true)[0]
      return exact ? { depth: exact.distance, distance: 0, open: () => onPick(entry.name) } : null
    },
  }
}
