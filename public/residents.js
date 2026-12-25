import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { SEATS, STAGE, GATE_Z } from './nav.js'
import { geo, solid, glow, put } from './kit.js'
import { createPunk, animate, labelHeight, takeOutside } from './punk.js'
import { pair, still } from './life.js'
import { floorHeight } from './petnav.js'
import { createWanderer } from './wanderer.js'
import { createGuests } from './guests.js'

const SPEED = 3.6
const SIT_SPEED = 3
const BPM = 132
const SEATED = ['type', 'read', 'sit', 'lounge']
const SKIN = { light: 0xf2c9a1, tan: 0xd9a074, brown: 0xa9714b, dark: 0x6e4630 }
const LOOKS = [
  { skin: 'tan', hairStyle: 'long', hairColor: '#ff2bd6', outfit: '#3a2030' },
  { skin: 'light', hairStyle: 'mohawk', hairColor: '#39ff14', outfit: '#23303a' },
  { skin: 'brown', hairStyle: 'twin', hairColor: '#00e5ff', outfit: '#302d3b' },
  { skin: 'dark', hairStyle: 'short', hairColor: '#f5f500', outfit: '#3a1620' },
]
const INSTRUMENTS = { vocal: 'Voz', guitar: 'Guitarra', bass: 'Baixo', drums: 'Bateria' }
const SPOTS = {
  vocal: { x: -1.2, z: 14.95, pose: 'stand', face: 0, verb: 'cantando no palco' },
  guitar: { x: 1.45, z: 15.35, pose: 'stand', face: -0.15, verb: 'tocando guitarra no palco' },
  bass: { x: -2.85, z: 14.9, pose: 'stand', face: 0.25, verb: 'tocando baixo no palco' },
  drums: { x: 0, z: 11.35, pose: 'sit', face: 0, verb: 'na bateria' },
}
const PLACES = {
  idle: { seats: 'idle', pose: null, verb: 'tomando um café na Copa', going: 'indo pra Copa' },
  reception: { seats: 'waiting', pose: null, verb: 'largado no sofá da Recepção', going: 'indo pra Recepção' },
  meeting: { seats: 'meeting', pose: null, verb: 'na Sala de Reunião', going: 'indo pra Reunião' },
  reading: { seats: 'reading', pose: null, verb: 'lendo na Biblioteca', going: 'indo pra Biblioteca' },
  smoking: { seats: 'smoking', pose: null, verb: 'fumando no Fumódromo', going: 'indo fumar' },
}
const VISITED = { idle: 'idle', waiting: 'reception', meeting: 'meeting', reading: 'reading', smoking: 'smoking' }

const between = (low, high) => low + Math.random() * (high - low)
const pick = list => list[Math.floor(Math.random() * list.length)]
const chance = p => Math.random() < p

const style = document.createElement('style')
style.textContent = `
  .resident { display: flex; justify-content: center; }
  .resident-tag { font: 900 10px/16px var(--office-display, system-ui); text-transform: uppercase; color: #141210; background: #ffc933; border: 2px solid #fff3df; border-radius: 999px; padding: 0 8px; white-space: nowrap; box-shadow: 2px 2px 0 #000; cursor: pointer; pointer-events: auto; }
  .resident-tag::before { content: "★ "; }
  @media (max-width: 760px), (pointer: coarse) and (max-height: 500px) { .resident-tag { font-size: 8px; line-height: 13px; padding: 0 5px; pointer-events: none; } }
`
document.head.append(style)

const BODY = { guitar: 0xff1f7a, bass: 0x2d7dff }

function instrument(person, kind) {
  const prop = new THREE.Group()
  if (kind === 'guitar' || kind === 'bass') {
    const long = kind === 'bass'
    const paint = solid(BODY[kind], 0.3, 0.5, 0.35)
    put(prop, geo.cylinder(0.27, 0.27, 0.12, 12), paint, -0.0, -0.06, 0, Math.PI / 2)
    put(prop, geo.cylinder(0.18, 0.18, 0.121, 12), paint, -0.2, 0.08, 0, Math.PI / 2)
    put(prop, geo.box(0.14, 0.12, 0.02), solid(0xf4f4f8, 0.6), 0, -0.05, 0.07, 0, 0, -0.6)
    put(prop, geo.box(long ? 1 : 0.78, 0.08, 0.06), solid(0x2a1c18, 0.7), long ? -0.72 : -0.61, 0.24, 0, 0, 0, -0.42)
    put(prop, geo.box(0.2, 0.13, 0.07), paint, long ? -1.2 : -0.98, long ? 0.46 : 0.4, 0, 0, 0, -0.42)
    prop.position.set(0.08, 0.22, 0.46)
    person.torso.add(prop)
  }
  if (kind === 'vocal') {
    put(prop, geo.cylinder(0.035, 0.03, 0.24, 8), solid(0x2a2833, 0.4, 0.8), 0, 0, 0)
    put(prop, geo.sphere(0.075, 10, 8), solid(0xc9ccd6, 0.25, 0.85, 0.15), 0, 0.15, 0)
    prop.position.set(0, -0.1, 0.06)
    person.arms[1].hand.add(prop)
  }
  if (kind === 'drums') {
    for (const [i, arm] of person.arms.entries()) {
      const stick = put(arm.hand, geo.cylinder(0.022, 0.028, 0.6, 6), solid(0xe0c090, 0.7, 0, 0.2), 0, -0.14, 0.26, Math.PI / 2 - 0.2)
      stick.userData.side = i
      if (!i) prop.userData.other = stick
      else prop.userData.stick = stick
    }
  }
  return prop
}

function compact(person) {
  const live = new Set([...person.eyes, person.mouth, person.tip, ...person.arms.flatMap(arm => arm.fingers), person.prop.userData.stick, person.prop.userData.other])
  const pivots = []
  person.group.traverse(object => !object.isMesh && pivots.push(object))
  for (const pivot of pivots) {
    const batches = new Map()
    for (const child of pivot.children) {
      if (!child.isMesh || child.children.length || live.has(child)) continue
      const key = `${child.material.uuid}|${Boolean(child.userData.keep)}`
      batches.set(key, [...(batches.get(key) ?? []), child])
    }
    for (const parts of batches.values()) {
      if (parts.length < 2) continue
      const shapes = parts.map(part => {
        part.updateMatrix()
        return part.geometry.clone().applyMatrix4(part.matrix)
      })
      const merged = put(pivot, mergeGeometries(shapes), parts[0].material, 0, 0, 0)
      merged.userData.keep = parts[0].userData.keep
      shapes.forEach(shape => shape.dispose())
      parts.forEach(part => part.removeFromParent())
    }
  }
}

function drumKit(scene) {
  const kit = new THREE.Group()
  const { x, z } = SPOTS.drums
  const y = STAGE.top
  put(kit, geo.cylinder(0.3, 0.3, 0.1, 12), solid(0x2b1526, 0.5, 0.2), x, y + 0.6, z - 0.05)
  put(kit, geo.cylinder(0.05, 0.05, 0.6, 6), solid(0x8b8fa0, 0.3, 0.8), x, y + 0.3, z - 0.05)
  for (const side of [-1, 1]) {
    put(kit, geo.cylinder(0.28, 0.28, 0.2, 14), solid(0x8f1140, 0.3, 0.6), x + side * 0.62, y + 0.95, z + 0.5)
    put(kit, geo.cylinder(0.27, 0.27, 0.02, 14), solid(0xd8d8e0, 0.8, 0, 0.2), x + side * 0.62, y + 1.06, z + 0.5)
    put(kit, geo.cylinder(0.035, 0.035, 0.9, 6), solid(0x8b8fa0, 0.3, 0.8), x + side * 0.62, y + 0.45, z + 0.5)
  }
  scene.add(kit)
}

export function createResidents({ scene, yard, puffs, people, everyone, brain, emotes, info, steam, onPick, loaded }) {
  const residents = []
  const figures = new Map()
  let onShift = new Set()
  const here = person => !person.off
  const couples = []
  let away = null
  let calm = between(20, 40)
  let heart = between(6, 14)
  let social = 4
  let scolding = null
  let chord = ''
  let drifter = null
  let guests = null

  const free = (x, z, self) => ![...everyone].some(other => other !== self && other.group.visible && other.seat && Math.hypot(other.seat.x - x, other.seat.z - z) < 0.7)

  function claim(person, key, near) {
    const list = SEATS[key].filter(seat => (key !== 'meeting' || seat.pose === 'sit') && free(seat.x, seat.z, person))
    if (!list.length) return SEATS[key][person.index]
    if (!near) return pick(list)
    return list.reduce((best, seat) => (Math.hypot(seat.x - near.x, seat.z - near.z) < Math.hypot(best.x - near.x, best.z - near.z) ? seat : best))
  }

  const route = new Float32Array(64)
  function walk(person, target, going, arrive) {
    const count = brain.grids.small.path(person.group.position.x, person.group.position.z, target.x, target.z, route)
    person.path = Array.from({ length: count }, (_, i) => ({ x: route[i * 2], z: route[i * 2 + 1] }))
    person.path.push({ x: target.x, z: target.z })
    person.seat = target
    person.arrive = arrive
    person.doing = going
    person.room = 'transit'
    person.pose = 'stand'
    person.playing = false
    person.partner = null
  }

  function home(person) {
    const spot = SPOTS[person.instrument]
    person.errand = false
    walk(person, spot, 'voltando pro palco', () => {
      person.room = 'stage'
      person.doing = spot.verb
    })
  }

  function visit(person, place, near) {
    const target = PLACES[place]
    const seat = claim(person, target.seats, near)
    walk(person, seat, target.going, () => {
      person.room = place
      person.doing = target.verb
    })
    return seat
  }

  function create(entry, index) {
    const look = { ...LOOKS[index % LOOKS.length] }
    for (const key of Object.keys(look)) if (entry[key]) look[key] = entry[key]
    const id = `resident:${index}`
    const seed = 7 + index * 977
    const options = {
      skin: SKIN[look.skin],
      hairStyle: look.hairStyle,
      hairColor: parseInt(look.hairColor.slice(1), 16),
      outfit: parseInt(look.outfit.slice(1), 16),
      glasses: entry.glasses,
      tee: entry.tee,
      beard: entry.beard,
      trim: parseInt((entry.accent ?? LOOKS[index % LOOKS.length].hairColor).slice(1), 16),
    }
    const punk = createPunk({ id, name: entry.name, parent: null }, seed, options)
    const element = Object.assign(document.createElement('div'), { className: 'resident' })
    const tag = Object.assign(document.createElement('span'), { className: 'resident-tag', textContent: entry.name })
    element.append(tag)
    const label = new CSS2DObject(element)
    label.center.set(0.5, 1)
    punk.group.add(label)
    const spot = SPOTS[entry.instrument]
    const person = {
      ...punk,
      index,
      resident: true,
      agent: { id, name: entry.name, parent: null },
      about: entry.about,
      partnerName: entry.partner,
      instrument: entry.instrument,
      steam: { smoking: false, wisp: 0 },
      label,
      room: 'stage',
      slot: index,
      seat: spot,
      seed,
      pose: spot.pose,
      outside: false,
      path: [],
      arrive: null,
      sit: spot.pose === 'sit' ? 1 : 0,
      walking: false,
      playing: false,
      errand: false,
      wave: 0,
      cooldown: between(5, 15),
      doing: spot.verb,
    }
    person.prop = instrument(person, entry.instrument)
    compact(person)
    punk.group.position.set(spot.x, floorHeight(spot.x, spot.z), spot.z)
    punk.body.rotation.y = spot.face
    element.firstChild.addEventListener('click', () => onPick(entry.name))
    scene.add(punk.group)
    everyone.add(person)
    residents.push(person)
    figures.set(entry.name, { seed, look: options, person, label, open: () => open(person), leave: () => leave(person), back: () => back(person) })
    return person
  }

  const spot = new THREE.Vector3()

  function open(person) {
    info.show(() => person.off ? null : ({
      title: person.agent.name,
      about: person.about,
      rows: [['Instrumento', INSTRUMENTS[person.instrument]], ['Par', person.partnerName], ['Agora', person.doing]],
    }), {
      kind: 'creature',
      name: person.agent.name,
      at: () => spot.copy(person.group.position).setY(person.group.position.y + 1.4),
    })
  }

  function leave(person) {
    person.errand = false
    if (scolding?.person === person) scolding = null
    if (!away) return
    away.together = away.together.filter(member => member !== person)
    if (away.together.length) return
    away = null
    calm = between(35, 80)
  }

  function back(person) {
    const spot = SPOTS[person.instrument]
    Object.assign(person, { seat: spot, room: 'stage', pose: spot.pose, sit: spot.pose === 'sit' ? 1 : 0, path: [], arrive: null, walking: false, wave: 0, cooldown: between(5, 15), doing: spot.verb })
    person.group.position.set(spot.x, floorHeight(spot.x, spot.z), spot.z)
    person.body.rotation.y = spot.face
    if (!person.outside) return
    person.outside = false
    scene.add(person.group)
    takeOutside(person, false)
  }

  function onDuty(names) {
    onShift = names
    for (const [name, figure] of figures) {
      const { person, label } = figure
      const off = onShift.has(name)
      if (off === Boolean(person.off)) continue
      person.off = off
      person.group.visible = label.visible = !off
      if (off) {
        Object.assign(person, { partner: null, playing: false, smoking: false })
        everyone.delete(person)
        emotes.clear(who => who === person)
        figure.leave()
      } else {
        figure.back()
        everyone.add(person)
      }
    }
  }

  function load(data) {
    if (data.wanderer && !drifter) {
      drifter = createWanderer({ entry: data.wanderer, scene, yard, people, everyone, band: residents, brain, emotes, info, compact, onPick })
      figures.set(data.wanderer.name, drifter.figure)
    }
    if (data.guests && !guests) {
      guests = createGuests({ entries: data.guests, scene, yard, puffs, people, everyone, band: residents, brain, emotes, info, compact, onPick })
      for (const figure of guests.figures) figures.set(figure.person.agent.name, figure)
    }
    for (const pet of brain.pets) {
      const own = data.pets?.[pet.key]
      if (own?.name) pet.name = own.name
      if (own?.about) pet.about = own.about
    }
    if (!residents.length && data.residents?.length) assemble(data.residents)
    onDuty(onShift)
    loaded()
  }

  function assemble(entries) {
    entries.forEach(create)
    const matched = new Set()
    for (const person of residents) {
      if (matched.has(person)) continue
      const partner = residents.find(other => other !== person && !matched.has(other) && (other.agent.name === person.partnerName || other.partnerName === person.agent.name))
      const members = partner ? [person, partner] : [person]
      for (const member of members) {
        matched.add(member)
        member.mate = partner ? members.find(other => other !== member) : null
      }
      couples.push(members)
    }
    for (const person of residents) {
      const spot = SPOTS[person.instrument]
      put(scene, geo.plane(2.6, 2.6), glow(parseInt((LOOKS[person.index].hairColor).slice(1), 16), 0.3), spot.x, STAGE.top + 0.03, spot.z, -Math.PI / 2)
    }
    if (residents.some(person => person.instrument === 'drums')) drumKit(scene)
  }

  fetch('/api/residents', { cache: 'no-store' })
    .then(response => (response.ok ? response.json() : null))
    .then(data => data && load(data), () => {})

  function outing() {
    const members = pick(couples.filter(group => group !== away?.members && group.some(here)))
    if (!members) return
    const place = pick(Object.keys(PLACES))
    const present = members.filter(here)
    const together = chance(0.85) ? present : [pick(present)]
    let near = null
    for (const person of together) {
      const seat = visit(person, place, near)
      near ??= seat
    }
    away = { members, together, place, left: between(30, 55), errand: place === 'idle' && chance(0.7) }
    if (chance(0.5)) brain.chase(together[0])
  }

  function comeBack() {
    for (const person of away.together) home(person)
    away = null
    calm = between(35, 80)
  }

  function coffee(person) {
    const list = [...people.values()].filter(agent => agent.group.visible && !agent.walking && !agent.path.length && Object.hasOwn(VISITED, agent.room))
    if (!list.length) return
    const agent = pick(list)
    const beside = { x: agent.group.position.x + Math.sin(agent.body.rotation.y + 1.3) * 1.1, z: agent.group.position.z + Math.cos(agent.body.rotation.y + 1.3) * 1.1, pose: 'stand', face: agent.body.rotation.y - 1.8 }
    const spot = person.seat
    person.errand = true
    walk(person, beside, `levando café pra ${agent.agent.name}`, () => {
      person.room = 'transit'
      person.doing = `entregando café pra ${agent.agent.name}`
      person.wave = 1.4
      emotes.say(person, 'café?')
      setTimeout(() => emotes.say(agent, 'valeu!'), 900)
      setTimeout(() => {
        if (!person.errand) return
        person.errand = false
        walk(person, spot, 'voltando pra Copa', () => {
          person.room = 'idle'
          person.doing = PLACES.idle.verb
        })
      }, 2500)
    })
  }

  const busy = person => person.path.length > 0 || person.walking

  const bumped = person => [...people.values()].some(agent => agent.group.visible && Math.hypot(agent.seat.x - person.seat.x, agent.seat.z - person.seat.z) < 0.5)

  function mingle() {
    for (const person of residents.filter(here)) {
      const place = PLACES[person.room]
      if (place && !busy(person) && bumped(person)) visit(person, person.room, person.seat)
      if (person.cooldown > 0) continue
      const { x, z } = person.group.position
      const agent = [...people.values()].find(other => other.group.visible && Math.hypot(other.group.position.x - x, other.group.position.z - z) < 2.8)
      if (agent && !person.playing) {
        person.cooldown = between(20, 40)
        person.wave = 1.4
        const smoke = person.room === 'smoking' && agent.pose === 'smoke'
        emotes.say(person, smoke ? 'fogo?' : pick(['e aí!', 'oi!']))
        setTimeout(() => emotes.say(agent, smoke ? 'toma!' : 'opa!'), 800)
        person.doing = smoke ? `acendendo o cigarro de ${agent.agent.name}` : `trocando ideia com ${agent.agent.name}`
        continue
      }
      if (brain.feed(person)) {
        person.cooldown = 8
        emotes.say(person, 'toma!')
        continue
      }
      if (!busy(person) && !person.playing && chance(0.25)) {
        const pet = brain.cuddle(person)
        if (pet) {
          person.cooldown = between(8, 16)
          person.doing = `fazendo carinho em ${pet.name}`
        }
      }
    }
    const fight = brain.scuffle()
    if (!fight || scolding) return
    const near = residents.find(person => here(person) && !busy(person) && Math.hypot(person.group.position.x - fight.a.x, person.group.position.z - fight.a.z) < 9)
    if (!near) return
    scolding = { person: near, fight, left: 1.2 }
    near.wave = 1.6
    near.doing = `apartando a briga de ${fight.a.name} e ${fight.b.name}`
    emotes.say(near, 'EI, PAROU!')
  }

  function move(person, delta) {
    const { position } = person.group
    if (person.path.length && person.sit > 0) {
      person.sit = Math.max(0, person.sit - delta * SIT_SPEED)
      person.walking = false
      return
    }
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
    if (heading !== null) turn(person, heading, delta * 12)
    if (person.path.length) return
    if (person.arrive) {
      const arrive = person.arrive
      person.arrive = null
      arrive()
    }
    if (!person.path.length) {
      turn(person, person.seat.face, delta * 8)
      person.pose = person.seat.pose
      if (SEATED.includes(person.pose)) person.sit = Math.min(1, person.sit + delta * SIT_SPEED)
    }
  }

  function turn(person, angle, rate) {
    const gap = Math.atan2(Math.sin(angle - person.body.rotation.y), Math.cos(angle - person.body.rotation.y))
    person.body.rotation.y += gap * Math.min(1, rate)
  }

  function set(object, x, y, z) {
    object.rotation.x = x
    object.rotation.y = y
    object.rotation.z = z
  }

  function play(person, time) {
    const { arms, head, hips, mouth, torso, prop } = person
    const [left, right] = arms
    const beat = still.matches ? 0 : time * (BPM / 60) * Math.PI
    const bang = Math.abs(Math.sin(beat))
    head.rotation.x = 0.08 + bang * 0.22
    head.rotation.y = still.matches ? 0 : Math.sin(beat / 8) * 0.35
    hips.position.y -= person.pose === 'sit' ? 0 : bang * 0.05
    if (person.instrument === 'drums') {
      for (const [i, arm] of arms.entries()) {
        const hit = still.matches ? 0 : Math.max(0, Math.sin(beat * 2 + i * Math.PI))
        set(arm.shoulder, -0.75 - hit * 0.55, 0, i ? 0.25 : -0.25)
        set(arm.elbow, -0.8 + hit * 0.45, 0, 0)
      }
      return
    }
    if (person.instrument === 'vocal') {
      set(right.shoulder, -1.05, 0, -0.25)
      set(right.elbow, -1.75, 0, 0)
      const pump = still.matches ? 0 : Math.max(0, Math.sin(beat / 4)) ** 3
      set(left.shoulder, -0.3 - pump * 2.3, 0, -0.35)
      set(left.elbow, -0.7 + pump * 0.3, 0, 0)
      mouth.scale.y = still.matches ? 2.5 : 1.5 + bang * 3.5
      torso.rotation.x = -0.05 - pump * 0.12
      return
    }
    const strum = still.matches ? 0 : Math.sin(beat * 2)
    set(left.shoulder, -0.5, 0, -0.62)
    set(left.elbow, -1.15, 0, 0)
    set(right.shoulder, -0.3, 0, -0.08)
    set(right.elbow, -1.2 + strum * 0.3, 0, 0)
    torso.rotation.x = 0.08
    prop.rotation.z = still.matches ? 0 : Math.sin(beat / 4) * 0.08
  }

  function pose(person, time) {
    const playing = person.room === 'stage' && !person.walking && !person.path.length && (person.pose !== 'sit' || person.sit > 0.9)
    person.playing = playing
    if (person.instrument === 'drums') {
      person.prop.userData.stick.visible = person.prop.userData.other.visible = playing
    } else person.prop.visible = playing
    if (playing) play(person, time)
    if (person.wave > 0) {
      const [left] = person.arms
      set(left.shoulder, -2.7, 0, -0.35 + (still.matches ? 0 : Math.sin(time * 9) * 0.25))
      set(left.elbow, -0.3, 0, 0)
    }
    if (person.errand && person.walking) {
      const [, right] = person.arms
      set(right.shoulder, -0.5, 0, 0.1)
      set(right.elbow, -1.1, 0, 0)
      person.mug.visible = true
      person.mug.quaternion.copy(right.shoulder.quaternion).multiply(right.elbow.quaternion).invert()
    }
  }

  return {
    load,
    onDuty,
    look: name => figures.get(name) ?? null,
    card(name) {
      const figure = figures.get(name)
      if (figure && here(figure.person)) figure.open()
    },
    subject(name) {
      const person = figures.get(name)?.person
      return person ? { kind: 'creature', name, at: () => (here(person) ? spot.copy(person.group.position).setY(person.group.position.y + 1.5) : null) } : null
    },
    update(delta, time) {
      drifter?.update(delta, time)
      guests?.update(delta, time)
      if (!residents.length) return
      calm -= delta
      social -= delta
      heart -= delta
      if (!away && calm <= 0) outing()
      if (away) {
        const settled = away.together.every(person => !busy(person))
        if (settled) away.left -= delta
        if (away.errand && settled && away.left < 28) {
          away.errand = false
          coffee(away.together[0])
        }
        if (away.left <= 0 && !away.together.some(person => person.errand)) comeBack()
      }
      for (const person of residents.filter(here)) {
        person.cooldown -= delta
        person.wave -= delta
        move(person, delta)
        const outside = person.group.position.z > GATE_Z
        if (outside !== person.outside) {
          person.outside = outside
          ;(outside ? yard : scene).add(person.group)
          takeOutside(person, outside)
        }
        animate(person, time, delta, puffs)
        pose(person, time)
        steam.cup(person, delta)
        person.label.position.y = labelHeight(person.agent, person.sit) + (person.index % 2) * 0.45
      }
      if (scolding && (scolding.left -= delta) <= 0) {
        brain.stop(scolding.fight)
        scolding = null
      }
      if (social <= 0) {
        social = 1
        pair(everyone)
        mingle()
      }
      if (heart <= 0) {
        heart = between(9, 20)
        const person = pick(residents.filter(here))
        const mate = person?.mate
        if (mate && here(mate) && !busy(person) && person.group.position.distanceTo(mate.group.position) < 3.5) emotes.say(person, '♥')
      }
      const next = residents.filter(person => person.playing).map(person => person.instrument).sort().join()
      if (next === chord) return
      chord = next
      dispatchEvent(new CustomEvent('office:band', { detail: next ? next.split(',') : [] }))
    },
    hit(raycaster) {
      let best = drifter?.hit(raycaster) ?? null
      const guest = guests?.hit(raycaster)
      if (guest && (!best || guest.depth < best.depth)) best = guest
      for (const person of residents.filter(here)) {
        const exact = raycaster.intersectObject(person.body, true)[0]
        if (exact && (!best || exact.distance < best.depth)) best = { depth: exact.distance, distance: 0, open: () => onPick(person.agent.name) }
      }
      return best
    },
  }
}
