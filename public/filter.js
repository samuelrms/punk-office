import { originChip } from './machines.js'

const STORE = 'office-filter'
const PARAM = 'maquina'
const NO_MACHINE = '-'
const STATUSES = [['working', 'Trabalhando'], ['waiting', 'Esperando você'], ['idle', 'Parado / fumando']]

const style = document.createElement('style')
style.textContent = `
  .office-filter { margin-bottom: 8px; }
  #office-dock .office-filter-toggle { width: 100%; text-align: left; border-color: var(--line); touch-action: manipulation; }
  .office-filter-search { width: 100%; margin-top: 8px; }
  .office-filter-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  #office-dock .office-filter-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 34px; max-width: 100%; border-color: var(--line); text-transform: none; letter-spacing: 0; touch-action: manipulation; }
  #office-dock .office-filter-chip[aria-pressed="true"] { border-color: var(--green); background: #10300c; box-shadow: 0 0 8px #39ff1466; }
  #office-dock .office-filter-chip:hover { color: #eceaf4; background: #2a1030; }
  .office-filter-chip .origin-chip { pointer-events: none; }
  .office-filter-banner { position: fixed; z-index: 100000; top: 14px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; width: max-content; max-width: min(380px, calc(100vw - 16px)); padding: 6px 8px 6px 12px; background: #241c02f2; border: 1px solid #ffd23f; border-radius: 2px; box-shadow: 4px 4px 0 #000; }
  .office-filter-text { min-width: 0; overflow-wrap: anywhere; }
  .office-filter-text strong { display: block; color: #ffd23f; font-family: var(--stencil); font-weight: 400; letter-spacing: 1.5px; text-transform: uppercase; }
  .office-filter-text span { display: block; font-size: 12px; }
  .office-filter-clear { flex: none; min-width: 44px; min-height: 44px; border-color: #ffd23f; touch-action: manipulation; }
  @media (max-width: 760px), (pointer: coarse) and (max-height: 500px) {
    .office-filter-banner { top: calc(env(safe-area-inset-top, 0px) + 86px); width: calc(100vw - 16px); justify-content: space-between; }
  }
  @media (pointer: coarse) {
    #office-dock .office-filter-chip, #office-dock .office-filter-toggle { min-height: 44px; }
    .office-filter-search { min-height: 44px; font-size: 16px; }
  }
`
document.head.append(style)

const make = (tag, props = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

function saved() {
  const fromUrl = new URLSearchParams(location.search).getAll(PARAM).filter(Boolean)
  if (fromUrl.length) return fromUrl
  try {
    const value = JSON.parse(localStorage.getItem(STORE))
    return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []
  } catch {
    return []
  }
}

const machines = new Set(saved())
const statuses = new Set()
let query = ''
let agents = []
let ready = false
const known = new Map()

const fold = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const machineKey = agent => agent.machine || NO_MACHINE
const statusKey = agent => (agent.activity === 'waiting' || agent.activity === 'idle' ? agent.activity : 'working')
const machineName = key => (key === NO_MACHINE ? 'sem máquina' : key)

export const filtering = () => Boolean(machines.size || statuses.size || query.trim())

export function shows(agent) {
  if (machines.size && !machines.has(machineKey(agent))) return false
  if (statuses.size && !statuses.has(statusKey(agent))) return false
  const wanted = fold(query.trim())
  return !wanted || [agent.name, agent.role, agent.project].some(value => fold(value).includes(wanted))
}

function persist() {
  try {
    localStorage.setItem(STORE, JSON.stringify([...machines]))
  } catch (error) {
    console.warn(error.message)
  }
  const url = new URL(location.href)
  url.searchParams.delete(PARAM)
  for (const machine of machines) url.searchParams.append(PARAM, machine)
  history.replaceState(history.state, '', url)
}

const search = make('input', { type: 'search', className: 'office-filter-search', placeholder: 'Buscar nome, cargo ou projeto', autocomplete: 'off', enterKeyHint: 'search' })
search.setAttribute('aria-label', 'Buscar agentes por nome, cargo ou projeto')
const machineBox = make('div', { className: 'office-filter-chips' })
machineBox.setAttribute('role', 'group')
machineBox.setAttribute('aria-label', 'Filtrar por máquina')
const statusBox = make('div', { className: 'office-filter-chips' })
statusBox.setAttribute('role', 'group')
statusBox.setAttribute('aria-label', 'Filtrar por situação')
const body = make('div', {}, machineBox, statusBox, search)
const toggle = make('button', { type: 'button', className: 'office-filter-toggle' })
const section = make('div', { className: 'office-filter' }, toggle, body)
const expand = open => {
  body.hidden = !open
  toggle.textContent = `${open ? '▾' : '▸'} Filtrar agentes`
  toggle.setAttribute('aria-expanded', String(open))
}
toggle.addEventListener('click', () => expand(body.hidden))
expand(!matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px), (max-height: 820px)').matches)
document.getElementById('office-dock').prepend(section)

const heading = make('strong', { textContent: 'Filtro ativo' })
const detail = make('span')
const clear = make('button', { type: 'button', className: 'office-filter-clear', textContent: 'Limpar' })
clear.setAttribute('aria-label', 'Limpar filtro')
const banner = make('div', { className: 'office-filter-banner', hidden: true }, make('div', { className: 'office-filter-text' }, heading, detail), clear)
banner.setAttribute('role', 'status')
document.body.append(banner)

const chips = new Map()

function chip(id, label, toggle) {
  let button = chips.get(id)
  if (!button) {
    button = make('button', { type: 'button', className: 'office-filter-chip' }, label(), make('b'))
    button.addEventListener('click', toggle)
    chips.set(id, button)
  }
  return button
}

function paint(button, pressed, count) {
  button.setAttribute('aria-pressed', String(pressed))
  button.lastChild.textContent = count
  return button
}

function arrange(parent, nodes) {
  nodes.forEach((node, index) => {
    if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] ?? null)
  })
  while (parent.children.length > nodes.length) parent.lastElementChild.remove()
}

function flip(set, value) {
  if (!set.delete(value)) set.add(value)
  apply()
}

function renderChips() {
  const totals = new Map()
  for (const agent of agents) totals.set(machineKey(agent), (totals.get(machineKey(agent)) ?? 0) + 1)
  const keys = [...new Set([...totals.keys(), ...machines])].sort((a, b) => machineName(a).localeCompare(machineName(b)))
  const all = chip('all', () => make('span', { textContent: 'Todas' }), () => {
    machines.clear()
    apply()
  })
  arrange(machineBox, [paint(all, !machines.size, agents.length), ...keys.map(key => paint(
    chip(`machine:${key}`, () => (key === NO_MACHINE ? make('span', { textContent: machineName(key) }) : originChip(key)), () => flip(machines, key)),
    machines.has(key),
    totals.get(key) ?? 0,
  ))])
  arrange(statusBox, STATUSES.map(([key, text]) => paint(
    chip(`status:${key}`, () => make('span', { textContent: text }), () => flip(statuses, key)),
    statuses.has(key),
    agents.filter(agent => statusKey(agent) === key && (!machines.size || machines.has(machineKey(agent)))).length,
  )))
}

function renderBanner() {
  banner.hidden = !filtering()
  if (banner.hidden) return
  const visible = agents.filter(shows).length
  const present = new Set(agents.map(machineKey))
  const missing = [...machines].filter(key => !present.has(key))
  const parts = []
  if (!ready) parts.push('Aguardando agentes…')
  else {
    parts.push(visible ? `Mostrando ${visible} de ${agents.length}` : `Nenhum agente corresponde. ${agents.length} escondido(s).`)
    if (missing.length) parts.push(`Sem agentes agora em: ${missing.map(machineName).join(', ')}.`)
  }
  detail.textContent = parts.join(' · ')
}

export function sift() {
  let shown = 0
  for (const line of document.getElementById('lines').children) {
    const agent = known.get(line.dataset.agent)
    const match = !agent || shows(agent)
    line.hidden = !match || shown >= 8
    if (match) shown++
  }
}

export function track(next) {
  agents = next
  ready = true
  for (const agent of agents) known.set(agent.id, agent)
  renderChips()
  renderBanner()
}

function apply() {
  persist()
  renderChips()
  renderBanner()
  sift()
  dispatchEvent(new CustomEvent('office:filter'))
}

search.addEventListener('input', () => {
  query = search.value
  apply()
})
search.addEventListener('keydown', event => {
  if (event.key === 'Enter') search.blur()
})

clear.addEventListener('click', () => {
  machines.clear()
  statuses.clear()
  query = search.value = ''
  apply()
})

if (machines.size) persist()
renderChips()
renderBanner()
