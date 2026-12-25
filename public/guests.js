import * as THREE from 'three'
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { GATE_Z } from './nav.js'
import { createPunk, animate, labelHeight, takeOutside } from './punk.js'
import { still } from './life.js'
import { floorHeight } from './petnav.js'
import { AREAS } from './wanderer.js'

const SKIN = { light: 0xf2c9a1, tan: 0xd9a074, brown: 0xa9714b, dark: 0x6e4630 }
const REACH = 2.6
const LANDINGS = [[-7.25, 3], [7.25, -3], [-7.25, -3], [3, 7.25]]

const ROLES = {
  helper: {
    look: { skin: 'tan', hairStyle: 'short', hairColor: '#1d1a24', outfit: '#eef0f3', trim: 0x00e5ff },
    speed: 1.6,
    title: 'O que mais ajuda',
    icon: '✚',
    color: '#7ad7ff',
    seek: 0.6,
    going: name => `indo ajudar ${name}`,
    done: name => `ajudando ${name}`,
    say: ['precisa de ajuda?', 'bora resolver', 'manda o erro', 'tamo junto!', 'quer um café?'],
    reply: ['salvou!', 'valeu demais', 'olha esse bug', 'você é 10'],
    idle: ['pensando na tese', 'hello, guys', 'saudade de pão de queijo', 'só mais um paper'],
    fight: { run: 'indo apartar a briga', watch: 'apartando a briga', shout: ['ô, calma!', 'sem briga!', 'vem cá, vem'] },
  },
  rebel: {
    look: { skin: 'light', hairStyle: 'side', hairColor: '#b026ff', outfit: '#1c1c22', trim: 0xff1f3d },
    speed: 1.4,
    title: 'Fiscal de treta',
    icon: '⚡',
    color: '#ff6b81',
    seek: 0.35,
    going: name => `indo encher ${name}`,
    done: name => `provocando ${name}`,
    say: ['vai deixar?', 'ouvi falarem de você', 'que commit é esse?', 'tá brabo hoje?', 'eu não deixava'],
    reply: ['sai daqui', 'lá vem…', 'não começa', 'tô ocupado'],
    idle: ['cadê a treta?', 'tá muito quieto', 'regra pra quê', 'que tédio'],
    fight: { run: 'correndo pra ver a briga', watch: 'assistindo a treta de camarote', shout: ['BRIGA! BRIGA!', 'aí sim!', 'não separa não', 'aposto no menor'] },
  },
}

const between = (low, high) => low + Math.random() * (high - low)
const pick = list => list[Math.floor(Math.random() * list.length)]

const style = document.createElement('style')
style.textContent = Object.entries(ROLES).map(([role, { color, icon }]) => `
  .resident-tag.${role} { background: ${color}; }
  .resident-tag.${role}::before { content: "${icon} "; }
`).join('')
document.head.append(style)

export function createGuests({ entries, scene, yard, puffs, people, everyone, band, brain, emotes, info, compact, onPick }) {
  const grid = brain.grids.small
  const route = new Float32Array(128)
  const spot = new THREE.Vector3()

  function create(entry, index) {
    const role = ROLES[entry.role]
    const look = { ...role.look }
    for (const key of Object.keys(look)) if (entry[key]) look[key] = entry[key]
    const id = `guest:${index}`
    const seed = 6151 + index * 1201
    const options = {
      skin: SKIN[look.skin],
      hairStyle: look.hairStyle,
      hairColor: parseInt(look.hairColor.slice(1), 16),
      outfit: parseInt(look.outfit.slice(1), 16),
      trim: entry.accent ? parseInt(entry.accent.slice(1), 16) : look.trim,
      beard: entry.beard,
      glasses: entry.glasses,
      tee: entry.tee,
    }
    const punk = createPunk({ id, name: entry.name, parent: null }, seed, options)
    const element = Object.assign(document.createElement('div'), { className: 'resident' })
    const tag = Object.assign(document.createElement('span'), { className: `resident-tag ${entry.role}`, textContent: entry.name })
    element.append(tag)
    const label = new CSS2DObject(element)
    label.center.set(0.5, 1)
    punk.group.add(label)

    const [x, z] = LANDINGS[index % LANDINGS.length]
    const cell = grid.nearest(x, z)
    const person = {
      ...punk,
      resident: true,
      agent: { id, name: entry.name, parent: null },
      seat: null,
      seed,
      room: 'transit',
      pose: 'stand',
      sit: 0,
      walking: false,
      outside: false,
      path: [],
      doing: 'chegando',
    }
    person.prop = new THREE.Group()
    compact(person)
    punk.group.position.set(grid.cellX(cell), floorHeight(grid.cellX(cell), grid.cellZ(cell)), grid.cellZ(cell))
    scene.add(punk.group)
    everyone.add(person)

    const guest = { entry, role, person, label, tag, seed, options, home: cell, hang: between(1, 4), cooldown: between(4, 10), friend: null, then: null, area: null, fight: null, cheer: 0 }
    tag.addEventListener('click', () => onPick(entry.name))
    return guest
  }

  function open({ entry, role, person }) {
    info.show(() => person.off ? null : ({
      title: entry.name,
      about: entry.about,
      rows: [['Papel', role.title], ['Agora', person.doing]],
    }), {
      kind: 'creature',
      name: entry.name,
      at: () => spot.copy(person.group.position).setY(person.group.position.y + 1.4),
    })
  }

  function walk(guest, x, z, doing, then) {
    const { person } = guest
    const count = grid.path(person.group.position.x, person.group.position.z, x, z, route)
    if (!count) return false
    person.path = Array.from({ length: count }, (_, i) => ({ x: route[i * 2], z: route[i * 2 + 1] }))
    person.doing = doing
    person.pose = 'stand'
    guest.friend = null
    guest.then = then ?? null
    return true
  }

  function greet(guest, other) {
    const { person, role } = guest
    if (!other.group.visible) return
    person.path = []
    person.walking = false
    guest.hang = between(4, 7)
    guest.cooldown = between(12, 24)
    guest.friend = other.group.position
    person.doing = role.done(other.agent.name)
    emotes.say(person, pick(role.say))
    setTimeout(() => other.group.visible && emotes.say(other, pick(role.reply)), 1100)
  }

  const targets = () => [...people.values(), ...band].filter(other => other.group.visible)

  function next(guest) {
    const { person, role } = guest
    const list = targets()
    if (guest.cooldown <= 0 && list.length && Math.random() < role.seek) {
      const other = pick(list)
      const x = other.group.position.x + (Math.random() < 0.5 ? -1.1 : 1.1)
      const z = other.group.position.z + 0.9
      if (walk(guest, x, z, role.going(other.agent.name), () => greet(guest, other))) return
    }
    guest.area = pick(AREAS.filter(area => area.label !== guest.area?.label))
    const { x0, x1, z0, z1, label } = guest.area
    const arrive = () => {
      guest.hang = between(4, 10)
      const smoking = person.group.position.z > GATE_Z && Math.random() < 0.6
      person.pose = smoking ? 'smoke' : 'stand'
      person.doing = smoking ? 'fumando lá fora' : `de bobeira ${label}`
      if (Math.random() < 0.5) emotes.say(person, pick(role.idle))
    }
    if (!walk(guest, between(x0, x1), between(z0, z1), `andando ${label}`, arrive)) guest.hang = 1
  }

  function brawl(guest) {
    const act = brain.scuffle()
    if (!act || guest.fight === act) return
    const { person, role } = guest
    const x = (act.a.x + act.b.x) / 2
    const z = (act.a.z + act.b.z) / 2
    if (Math.hypot(person.group.position.x - x, person.group.position.z - z) > 24) return
    guest.fight = act
    walk(guest, x + (Math.random() < 0.5 ? -1.2 : 1.2), z + 0.8, role.fight.run, () => {
      person.doing = role.fight.watch
      guest.friend = { x, z }
      guest.hang = between(3, 6)
      guest.cheer = guest.hang
      emotes.say(person, pick(role.fight.shout))
      if (guest.entry.role === 'helper') brain.stop(act)
    })
  }

  function move(guest, delta) {
    const { person, role } = guest
    const { position } = person.group
    let budget = role.speed * (guest.fight && person.path.length ? 2 : 1) * delta
    let heading = null
    while (person.path.length && budget > 0) {
      const step = person.path[0]
      const dx = step.x - position.x
      const dz = step.z - position.z
      const length = Math.hypot(dx, dz)
      if (length > 1e-3) heading = Math.atan2(dx, dz)
      if (length <= budget) {
        position.x = step.x
        position.z = step.z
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
    if (!person.walking && guest.friend) heading = Math.atan2(guest.friend.x - position.x, guest.friend.z - position.z)
    if (heading === null) return
    const gap = Math.atan2(Math.sin(heading - person.body.rotation.y), Math.cos(heading - person.body.rotation.y))
    person.body.rotation.y += gap * Math.min(1, delta * 6)
  }

  const guests = entries.map(create)

  function leave(guest) {
    Object.assign(guest, { then: null, friend: null, fight: null, cheer: 0 })
    guest.person.path = []
  }

  function back(guest) {
    const { person } = guest
    Object.assign(person, { pose: 'stand', walking: false, doing: 'chegando' })
    person.group.position.set(grid.cellX(guest.home), floorHeight(grid.cellX(guest.home), grid.cellZ(guest.home)), grid.cellZ(guest.home))
    Object.assign(guest, { hang: between(1, 4), cooldown: between(4, 10) })
    if (!person.outside) return
    person.outside = false
    scene.add(person.group)
    takeOutside(person, false)
  }

  return {
    figures: guests.map(guest => ({ seed: guest.seed, look: guest.options, person: guest.person, label: guest.label, open: () => open(guest), leave: () => leave(guest), back: () => back(guest) })),
    update(delta, time) {
      for (const guest of guests) {
        const { person, label } = guest
        if (person.off) continue
        guest.cooldown -= delta
        guest.cheer -= delta
        brawl(guest)
        move(guest, delta)
        if (!person.path.length) {
          if (guest.then) {
            const then = guest.then
            guest.then = null
            then()
          } else if ((guest.hang -= delta) <= 0) next(guest)
          if (guest.cooldown <= 0 && !guest.then && !person.path.length) {
            const { x, z } = person.group.position
            const other = targets().find(item => Math.hypot(item.group.position.x - x, item.group.position.z - z) < REACH)
            if (other) greet(guest, other)
          }
        }
        const outside = person.group.position.z > GATE_Z
        if (outside !== person.outside) {
          person.outside = outside
          ;(outside ? yard : scene).add(person.group)
          takeOutside(person, outside)
        }
        animate(person, time, delta, puffs)
        if (guest.cheer > 0 && !person.walking && guest.entry.role === 'rebel') {
          const [, right] = person.arms
          right.shoulder.rotation.set(-2.7 + (still.matches ? 0 : Math.sin(time * 10) * 0.3), 0, 0.3)
          right.elbow.rotation.set(-0.4, 0, 0)
        }
        label.position.y = labelHeight(person.agent, 0)
      }
    },
    hit(raycaster) {
      let best = null
      for (const guest of guests.filter(item => !item.person.off)) {
        const exact = raycaster.intersectObject(guest.person.body, true)[0]
        if (exact && (!best || exact.distance < best.depth)) best = { depth: exact.distance, distance: 0, open: () => onPick(guest.entry.name) }
      }
      return best
    },
  }
}
