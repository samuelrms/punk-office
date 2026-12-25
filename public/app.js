import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js'
import { ROOMS, SEATS, SMOKING, GATE_Z, YARD, route } from './nav.js'
import { buildWorld } from './scene.js'
import { createPunk, animate, labelHeight, takeOutside, markOrigin } from './punk.js'
import { buildYard } from './yard.js'
import { machineColor, originChip } from './machines.js'
import { askRemove } from './remove.js'
import { shows, filtering, track, sift } from './filter.js'
import { createFocus } from './focus.js'
import { pair } from './life.js'
import { createSteam } from './steam.js'
import { createSound } from './sound.js'
import { createPets, HEIGHT } from './pets.js'
import { createInfo } from './info.js'
import { createEmotes } from './emotes.js'
import { createResidents } from './residents.js'

const SMOKE_AFTER = 5 * 60e3
const RECHECK = 5e3
const SPEED = 7
const PLACES = { ...ROOMS, smoking: SMOKING }
const SIT_SPEED = 3.2
const KEEP_RIGHT = 0.42
const PLAIN_ROLES = ['sessão', 'subagente']
const SEATED = ['type', 'read', 'sit', 'lounge']

const scene = new THREE.Scene()
const camera = new THREE.OrthographicCamera()
camera.position.set(32.4, 50, 52.4)
camera.far = 200
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
const phone = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)')
const homeZoom = () => (phone.matches && innerHeight > innerWidth ? 1.6 : 1)
renderer.setPixelRatio(Math.min(devicePixelRatio, phone.matches ? 1.5 : 2))
renderer.shadowMap.enabled = !phone.matches
document.body.prepend(renderer.domElement)
const labels = new CSS2DRenderer()
labels.domElement.style.cssText = 'position:fixed;top:0;left:0;pointer-events:none'
renderer.domElement.after(labels.domElement)
renderer.domElement.style.cssText = 'position:fixed;top:0;left:0'
const controls = new OrbitControls(camera, renderer.domElement)
controls.target.set(-1.6, 0, 0)
controls.maxPolarAngle = Math.PI / 2.4
controls.minZoom = 0.7
controls.maxZoom = 7
controls.zoomToCursor = true
if (phone.matches) controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
addEventListener('office:inset', ({ detail: { x, y } }) => {
  if (x || y) camera.setViewOffset(innerWidth, innerHeight, x, y, innerWidth, innerHeight)
  else camera.clearViewOffset()
  camera.updateProjectionMatrix()
})
controls.addEventListener('change', () => document.body.classList.toggle('near', camera.zoom > 1.7))

function resize() {
  const aspect = innerWidth / innerHeight
  const half = Math.max(20.5, 34 / aspect)
  Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half })
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
  labels.setSize(innerWidth, innerHeight)
}
addEventListener('resize', resize)
resize()

const world = buildWorld(scene)
const yard = buildYard(scene)
const steam = createSteam(scene)

const view = new URLSearchParams(location.search)
if (Object.hasOwn(PLACES, view.get('sala') ?? '')) {
  const room = ROOMS[view.get('sala')] ?? YARD
  controls.target.set(room.x, 0, room.z)
  camera.position.set(room.x + 34, 50, room.z + 52.4)
  camera.zoom = 3.4
  camera.updateProjectionMatrix()
  document.body.classList.add('near')
} else if (homeZoom() !== 1) {
  camera.zoom = homeZoom()
  camera.updateProjectionMatrix()
}

const focus = createFocus({ camera, controls, canvas: renderer.domElement, homeZoom })
const sound = createSound({ camera, focus })

const people = new Map()
const info = createInfo({
  onOpen: subject => (subject ? focus.follow(subject) : select(null)),
  onClose: () => focus.unfollow('creature'),
})
const everyone = new Set()
const emotes = createEmotes({ scene, yard: yard.scene, heights: HEIGHT })
const pets = createPets({ scene, yard: yard.scene, people: everyone, info, emotes })
const residents = createResidents({ scene, yard: yard.scene, puffs: yard.puffs, people, everyone, brain: pets.brain, emotes, info, steam, onPick: pickResident, loaded: () => agents.length && update(agents) })

function callDuty(name) {
  info.hide()
  select(null)
  dispatchEvent(new CustomEvent('office:duty', { detail: name }))
}

function pickResident(name) {
  callDuty(name)
  const subject = residents.subject(name)
  if (subject) focus.follow(subject)
}

function choose(id) {
  const name = people.get(id)?.agent.resident
  if (!name) return select(id)
  callDuty(name)
  chaseAgent(id)
}

addEventListener('office:duty-unavailable', ({ detail }) => {
  const agent = agents.find(item => item.resident === detail)
  if (agent) select(agent.id)
  else residents.card(detail)
})

function home() {
  focus.release()
  controls.target.set(-1.6, 0, 0)
  camera.position.set(32.4, 50, 52.4)
  camera.zoom = homeZoom()
  camera.updateProjectionMatrix()
  controls.update()
  document.body.classList.remove('near')
}

const raycaster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
const spot = new THREE.Vector3()
let pressed = null

renderer.domElement.addEventListener('pointerdown', event => (pressed = event.isPrimary ? { x: event.clientX, y: event.clientY } : null))
function personAt(x, y, exact) {
  pointer.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1)
  raycaster.setFromCamera(pointer, camera)
  let best = null
  for (const [id, person] of people) {
    if (!person.group.visible) continue
    const hit = raycaster.intersectObject(person.body, true)[0]
    if (hit && (!best || hit.distance < best.distance)) best = { id, distance: hit.distance }
  }
  if (best || exact) return best?.id ?? null
  const reach = Math.max(phone.matches ? 22 : 16, (1.1 * camera.zoom * innerHeight) / (camera.top - camera.bottom))
  for (const [id, person] of people) {
    if (!person.group.visible) continue
    person.body.getWorldPosition(spot)
    spot.y += 1.2 * person.scale
    spot.project(camera)
    const distance = Math.hypot(((spot.x + 1) / 2) * innerWidth - x, ((1 - spot.y) / 2) * innerHeight - y)
    if (distance < reach && (!best || distance < best.distance)) best = { id, distance }
  }
  return best?.id ?? null
}

renderer.domElement.addEventListener('pointerup', event => {
  if (!pressed || event.button !== 0 || Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > (event.pointerType === 'touch' ? 12 : 5)) return
  const { clientX, clientY } = event
  const direct = personAt(clientX, clientY, true)
  const id = direct ?? personAt(clientX, clientY)
  const room = focus.hit(clientX, clientY)
  const creature = direct ? null : creatureAt(clientX, clientY)
  if (room && (!id || camera.zoom <= 1.7 || room === focus.key)) {
    event.officeRoom = true
    focus.toggle(room)
  } else if (creature) {
    event.officeRoom = true
    creature.open()
  } else if (id) choose(id)
})

function creatureAt(x, y) {
  pointer.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1)
  raycaster.setFromCamera(pointer, camera)
  return residents.hit(raycaster) ?? pets.hit(x, y, camera)
}

renderer.domElement.addEventListener('pointermove', event => {
  if (!event.buttons) renderer.domElement.style.cursor = personAt(event.clientX, event.clientY) || creatureAt(event.clientX, event.clientY) || focus.hit(event.clientX, event.clientY) ? 'pointer' : ''
})

addEventListener('keydown', event => {
  if (event.target.closest('input, textarea, select, dialog')) return
  if (event.key === 'Escape') {
    if (info.hide()) return
    if (selected) select(null)
    else focus.exit()
  }
  if (event.key.toLowerCase() === 'h' && !event.metaKey && !event.ctrlKey) home()
  if (event.key.toLowerCase() === 'm' && !event.metaKey && !event.ctrlKey) columnToggle.click()
})
document.getElementById('office-home').addEventListener('click', home)
const column = document.querySelector('.office-column')
const columnToggle = document.getElementById('office-toggle')
function collapseColumn(collapsed) {
  column.classList.toggle('is-collapsed', collapsed)
  columnToggle.setAttribute('aria-expanded', String(!collapsed))
  columnToggle.title = collapsed ? 'Abrir menu (M)' : 'Recolher menu (M)'
  columnToggle.textContent = collapsed ? '▾' : '▴'
  localStorage.setItem('office-collapsed', collapsed ? '1' : '')
}
collapseColumn(localStorage.getItem('office-collapsed') === '1')
columnToggle.addEventListener('click', () => collapseColumn(!column.classList.contains('is-collapsed')))

const groups = new Map()

function arrange(parent, nodes) {
  nodes.forEach((node, index) => {
    if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] ?? null)
  })
  while (parent.children.length > nodes.length) parent.lastElementChild.remove()
}

function originGroup(machine) {
  let group = groups.get(machine)
  if (group) return group
  group = Object.assign(document.createElement('details'), { className: 'origin-group', open: true })
  const head = document.createElement('summary')
  head.append(originChip(machine), document.createElement('em'))
  group.append(head, document.createElement('div'))
  groups.set(machine, group)
  return group
}

const items = new Map()

function listItem(agent) {
  let item = items.get(agent.id)
  if (!item) {
    const open = Object.assign(document.createElement('button'), { type: 'button', className: 'office-item' })
    open.append(document.createElement('span'), document.createElement('br'), document.createElement('small'))
    open.addEventListener('click', () => choose(agent.id))
    const drop = Object.assign(document.createElement('button'), { type: 'button', className: 'office-drop', textContent: '×', title: 'Remover' })
    drop.addEventListener('click', () => removeAgent(agent.id))
    item = Object.assign(document.createElement('div'), { className: 'office-row' })
    item.append(open, drop)
    items.set(agent.id, item)
  }
  const open = item.firstChild
  open.firstChild.textContent = agent.name
  open.lastChild.textContent = PLACES[roomKey(agent)].verb
  open.dataset.info = [agent.role, agent.detail || 'Sem detalhe no momento'].filter(Boolean).join(' · ')
  open.classList.toggle('on', agent.id === selected)
  item.lastChild.setAttribute('aria-label', `Remover ${agent.name}`)
  item.lastChild.hidden = Boolean(agent.resident)
  return item
}

const offDuty = agent => Boolean(agent?.resident) && agent.activity === 'waiting'

function removeAgent(id) {
  const agent = agents.find(item => item.id === id)
  if (!agent) return
  const working = agent.activity !== 'idle'
  askRemove([
    `Remover ${agent.name} do escritório?`,
    working ? 'Se ele foi criado ou está respondendo por aqui, será parado antes. Sessões abertas no terminal continuam rodando.' : '',
    'A conversa não é apagada. Ele volta se tiver atividade nova.',
  ].filter(Boolean).join(' '), { ids: [id] })
}

const smokers = () => agents.filter(agent => !agent.resident && shows(agent) && roomKey(agent) === 'smoking').map(agent => agent.id)

document.getElementById('office-clear').addEventListener('click', () => {
  const ids = smokers().slice(0, 500)
  if (ids.length) askRemove(`Remover ${ids.length === 1 ? '1 agente' : `${ids.length} agentes`} do fumódromo? As conversas não são apagadas e quem tiver atividade nova volta.`, { ids, idleOnly: true })
})
document.getElementById('office-remove').addEventListener('click', () => removeAgent(selected))

function renderList() {
  const loose = []
  const byMachine = new Map()
  for (const agent of agents.filter(shows)) {
    const item = listItem(agent)
    if (!agent.machine) loose.push(item)
    else if (byMachine.has(agent.machine)) byMachine.get(agent.machine).push(item)
    else byMachine.set(agent.machine, [item])
  }
  const sections = [...byMachine.keys()].sort((a, b) => a.localeCompare(b)).map(machine => {
    const group = originGroup(machine)
    const members = byMachine.get(machine)
    group.firstChild.lastChild.textContent = members.length
    arrange(group.lastChild, members)
    return group
  })
  arrange(document.getElementById('office-list'), [...loose, ...sections])
  const alive = new Set(agents.map(agent => agent.id))
  for (const id of items.keys()) if (!alive.has(id)) items.delete(id)
  const count = smokers().length
  const clear = document.getElementById('office-clear')
  clear.hidden = !count
  clear.textContent = `Remover ${filtering() ? 'fumantes visíveis' : 'todos os fumantes'} (${count})`
}

function tag(className, text) {
  const element = document.createElement('div')
  element.className = className
  element.textContent = text
  return element
}

function hash(text) {
  let value = 0
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0
  return value
}

function freeSlot(key, self) {
  const taken = new Set([...people.values()].filter(other => other !== self && other.room === key).map(other => other.slot))
  let slot = 0
  while (taken.has(slot)) slot++
  return slot
}

const personaOf = agent => (agent.resident && residents.look(agent.resident) ? agent.resident : null)

function createPerson(agent) {
  const persona = personaOf(agent)
  const own = persona ? residents.look(persona) : null
  const seed = own?.seed ?? hash(agent.id)
  const punk = createPunk(agent, seed, own?.look)
  const element = tag(agent.parent ? 'agent sub' : 'agent', '')
  const bubble = tag('bubble', '')
  const name = tag('tag', '')
  const title = tag('who', '')
  const role = tag('role', '')
  const origin = tag('origin-slot', '')
  name.append(origin, title, role)
  element.append(bubble, name)
  name.addEventListener('click', () => choose(agent.id))
  const label = new CSS2DObject(element)
  label.center.set(0.5, 1)
  punk.group.add(label)
  scene.add(punk.group)
  return { ...punk, persona, steam: { smoking: false, wisp: 0 }, chair: -1, agent, label, bubble, title, role, origin, machine: null, element, seed, room: null, slot: 0, seat: null, pose: 'stand', outside: false, path: [], sit: 0, walking: false, side: 0 }
}

function showOrigin(person, machine) {
  if (person.machine === machine) return
  person.machine = machine
  person.origin.replaceChildren(...(machine ? [originChip(machine)] : []))
  markOrigin(person, machine ? machineColor(machine) : null)
}

function send(person, key) {
  if (person.room === key) return
  const slot = freeSlot(key, person)
  const seat = SEATS[key][slot % SEATS[key].length]
  if (person.room === null) {
    person.group.position.set(seat.x, 0, seat.z)
    person.sit = SEATED.includes(seat.pose) ? 1 : 0
    person.body.rotation.y = seat.face
  } else {
    person.path = route(person.group.position, seat.node)
  }
  person.room = key
  person.slot = slot
  person.seat = seat
  person.chair = seat.own === undefined ? -1 : world.chairs.find(`${key}:${seat.own}`)
}

let selected = null
let announced = null
let agents = []
let wanted = null
let calling = null

function select(id) {
  wanted = null
  if (id) info.hide()
  selected = id
  renderPanel()
  if (selected) chaseAgent(selected)
  else if (!phone.matches) focus.unfollow('agent')
}

const followed = new THREE.Vector3()

function chaseAgent(id) {
  focus.follow({
    kind: 'agent',
    name: agents.find(agent => agent.id === id)?.name ?? '',
    at: () => {
      const person = people.get(id)
      return person?.group.visible ? followed.copy(person.group.position).setY(person.group.position.y + 1.4) : null
    },
  })
}

function roomKey(agent) {
  const key = Object.hasOwn(ROOMS, agent.activity) ? agent.activity : 'thinking'
  return key === 'idle' && Date.now() - agent.updatedAt > SMOKE_AFTER ? 'smoking' : key
}

function cell(value) {
  const element = document.createElement('dd')
  element.append(value)
  return element
}

function renderPanel() {
  const agent = agents.find(item => item.id === selected) ?? null
  if (!agent) selected = null
  document.getElementById('panel').hidden = !agent
  document.getElementById('office-remove').hidden = Boolean(agent?.resident)
  const actions = document.getElementById('panel-actions')
  if (actions) actions.hidden = offDuty(agent)
  if (agent) {
    document.getElementById('name').textContent = agent.name
    const parent = agents.find(item => item.id === agent.parent)
    const rows = [
      ...(agent.machine ? [['Máquina', originChip(agent.machine)]] : []),
      ['Cargo', agent.role],
      ['Projeto', agent.project],
      ['Modelo', agent.chosenModel ? `${agent.model} (próximas mensagens: ${agent.chosenModel})` : agent.model],
      ['Situação', [PLACES[roomKey(agent)].verb, agent.detail].filter(Boolean).join(' · ')],
      ...(parent ? [['Chefe', parent.name]] : []),
      ['Visto', new Date(agent.updatedAt).toLocaleTimeString('pt-BR')],
    ]
    document.getElementById('fields').replaceChildren(...rows.flatMap(([key, value]) => [
      Object.assign(document.createElement('dt'), { textContent: key }),
      cell(value),
    ]))
  }
  document.getElementById('history').replaceChildren(...[...(agent?.recent ?? [])].reverse().map(step => Object.assign(document.createElement('li'), {
    textContent: `${new Date(step.at).toLocaleTimeString('pt-BR')}  ${ROOMS[step.activity]?.verb ?? ''}: ${step.detail}`,
  })))
  renderList()
  for (const [id, person] of people) person.element.classList.toggle('selected', id === selected)
  if (selected === announced) return
  announced = selected
  dispatchEvent(new CustomEvent('office:select', { detail: agent }))
}

document.getElementById('close').addEventListener('click', () => select(null))

const last = new Map()

function log(name, text, machine, id) {
  const lines = document.getElementById('lines')
  const line = tag('', '')
  const who = Object.assign(document.createElement('strong'), { textContent: name })
  if (machine) who.style.color = `#${machineColor(machine).toString(16).padStart(6, '0')}`
  line.title = [new Date().toLocaleTimeString('pt-BR'), machine, `${name}: ${text}`].filter(Boolean).join(' · ')
  line.append(tag('time', new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })), who, ` ${text}`)
  line.dataset.agent = id
  lines.prepend(line)
  while (lines.children.length > 60) lines.lastChild.remove()
}

function dismiss(id) {
  const person = people.get(id)
  person.smoking = false
  person.steam.smoking = false
  person.group.removeFromParent()
  person.element.remove()
  everyone.delete(person)
  people.delete(id)
}

function update(next) {
  agents = next
  track(agents)
  const alive = new Set(agents.map(agent => agent.id))
  for (const id of people.keys()) {
    if (alive.has(id)) continue
    dismiss(id)
    last.delete(id)
  }
  residents.onDuty(new Set(agents.map(agent => agent.resident).filter(Boolean)))
  const counts = {}
  for (const agent of agents) {
    if (people.has(agent.id) && people.get(agent.id).persona !== personaOf(agent)) dismiss(agent.id)
    if (!people.has(agent.id)) {
      const created = createPerson(agent)
      people.set(agent.id, created)
      everyone.add(created)
    }
    const person = people.get(agent.id)
    const key = roomKey(agent)
    const room = PLACES[key]
    person.group.visible = person.label.visible = shows(agent)
    if (person.group.visible) counts[key] = (counts[key] ?? 0) + 1
    person.agent = agent
    showOrigin(person, agent.machine || null)
    send(person, key)
    person.title.textContent = agent.name
    person.role.textContent = agent.role && !PLAIN_ROLES.includes(agent.role) ? agent.role : ''
    person.role.hidden = !person.role.textContent
    person.bubble.textContent = agent.detail ? `${room.verb}: ${agent.detail}` : room.verb
    person.element.classList.toggle('calling', key === 'waiting')
    markCall(person, agent.id)
    const state = `${key}|${agent.detail}`
    if (last.get(agent.id) !== state) log(agent.name, person.bubble.textContent, agent.machine, agent.id)
    last.set(agent.id, state)
  }
  sift()
  pair(everyone)
  const focused = document.activeElement?.closest('#office-counts [data-room]')?.dataset.room
  document.getElementById('office-counts').replaceChildren(...(Object.keys(counts).length
    ? Object.entries(PLACES).filter(([key]) => counts[key]).map(([key, room]) => {
      const chip = tag('chip', `${room.label} ${counts[key]}`)
      chip.style.color = `#${room.color.toString(16).padStart(6, '0')}`
      Object.assign(chip.dataset, { room: key })
      Object.assign(chip, { tabIndex: 0, title: `Focar em ${room.label}` })
      chip.setAttribute('role', 'button')
      chip.setAttribute('aria-pressed', String(focus.key === key))
      return chip
    })
    : [tag('chip', agents.length ? 'Nenhum agente no filtro' : 'Nenhuma sessão recente')]))
  if (focused) document.querySelector(`#office-counts [data-room="${focused}"]`)?.focus()
  dispatchEvent(new CustomEvent('office:agents', { detail: agents }))
  if (wanted && alive.has(wanted)) select(wanted)
  else renderPanel()
}

function markCall(person, id) {
  person.onCall = id === calling
  person.element.classList.toggle('office-oncall', person.onCall)
}

addEventListener('office:call', event => {
  calling = event.detail
  for (const [id, person] of people) markCall(person, id)
})
addEventListener('office:focus', event => {
  if (agents.some(agent => agent.id === event.detail)) select(event.detail)
  else wanted = event.detail
})

setInterval(() => agents.length && update(agents), RECHECK)
addEventListener('office:filter', () => agents.length && update(agents))

const events = new EventSource('/events')
const status = document.getElementById('status')
events.onopen = () => (status.textContent = '● ao vivo')
events.onerror = () => {
  status.textContent = '○ sem conexão'
  fetch('/auth', { cache: 'no-store' }).then(response => response.status === 401 && location.replace('/login'), () => {})
}
events.onmessage = event => update(JSON.parse(event.data))

const turn = (object, angle, rate) => {
  const gap = Math.atan2(Math.sin(angle - object.rotation.y), Math.cos(angle - object.rotation.y))
  object.rotation.y += gap * Math.min(1, rate)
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
      position.set(next.x, 0, next.z)
      person.path.shift()
      budget -= length
    } else {
      position.x += (dx / length) * budget
      position.z += (dz / length) * budget
      budget = 0
    }
  }
  person.walking = person.path.length > 0
  const corridor = person.walking && position.z < GATE_Z && Object.values(ROOMS).every(room => Math.abs(position.x - room.x) > 5.5 || Math.abs(position.z - room.z) > 5.5)
  person.side += ((corridor ? KEEP_RIGHT : 0) - person.side) * Math.min(1, delta * 6)
  if (person.walking && heading !== null) turn(person.body, heading, delta * 14)
  if (!person.walking) {
    turn(person.body, person.seat.face, delta * 10)
    if (SEATED.includes(person.seat.pose)) person.sit = Math.min(1, person.sit + delta * SIT_SPEED)
  }
  const facing = person.body.rotation.y
  person.body.position.x = -Math.cos(facing) * person.side
  person.body.position.z = Math.sin(facing) * person.side
}

const clock = new THREE.Timer()
renderer.setAnimationLoop(stamp => {
  clock.update(stamp)
  const delta = Math.min(clock.getDelta(), 0.05)
  const time = clock.getElapsed()
  const busy = new Set()
  for (const person of people.values()) {
    move(person, delta)
    const outside = person.group.position.z > GATE_Z
    if (outside !== person.outside) {
      person.outside = outside
      ;(outside ? yard.scene : scene).add(person.group)
      takeOutside(person, outside)
    }
    person.pose = person.seat.pose
    animate(person, time, delta, yard.puffs)
    steam.cup(person, delta)
    if (person.sit > 0.9) world.chairs.turn(person.chair, person.hips.rotation.y)
    if (person.group.visible && !person.walking && !person.path.length && person.sit > 0.6) busy.add(`${person.room}:${person.slot % SEATS[person.room].length}`)
    person.label.position.y = labelHeight(person.agent, person.sit) + (person.slot % 2) * 0.7
  }
  residents.update(delta, time)
  world.animate(delta, time, busy, camera.zoom, focus.key)
  world.shade(everyone, yard.scene)
  world.chairs.update()
  pets.animate(delta, time, yard.conditions)
  emotes.update(delta)
  info.update(delta)
  steam.update(delta)
  focus.animate(delta)
  sound.animate(people)
  controls.update()
  yard.animate(delta, time)
  renderer.autoClear = true
  renderer.render(scene, camera)
  renderer.autoClear = false
  renderer.render(yard.scene, camera)
  labels.render(scene, camera)
  labels.render(yard.scene, camera)
})
