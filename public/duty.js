import { request } from './ui.js'
import { modelSelect } from './models.js'
import { askConfirm } from './remove.js'

const MAX_TASK = 11000
const MAX_NOTE = 1000
const MAX_NOTES = 40
const RESTARTED = 'A conversa anterior não existe mais; abri uma nova.'
const SENDING = 'Enviando…'

const style = document.createElement('style')
style.textContent = `
  html body #office-duty { --office-accent: var(--office-blue); top: 14px; right: 14px; width: min(380px, calc(100vw - 28px)); max-height: calc(100vh - 88px); overflow-y: auto; overscroll-behavior: contain; z-index: 100000; }
  .office-duty-head { display: flex; align-items: center; gap: 8px; }
  .office-duty-head h3 { flex: 1; min-width: 0; margin: 0; font-size: 19px; color: var(--pink); overflow-wrap: anywhere; }
  #office-duty section { margin-top: 14px; border-top: 1px solid var(--line); padding-top: 10px; }
  #office-duty .ui-form { margin-top: 8px; }
  .office-duty-list { list-style: none; margin: 8px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .office-duty-list li { display: flex; flex-direction: column; gap: 6px; border: 1px solid var(--line); border-radius: 4px; padding: 8px; }
  .office-duty-list p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .office-duty-list small { color: #8f8f9e; overflow-wrap: anywhere; }
  .office-duty-list textarea { width: 100%; min-height: 80px; resize: vertical; }
  .office-duty-list .ui-row { flex-wrap: wrap; }
  .office-duty-status { font-weight: 800; font-size: 11px; text-transform: uppercase; color: #8f8f9e; }
  .office-duty-status[data-status="trabalhando"] { color: var(--cyan); }
  .office-duty-status[data-status="esperando você"] { color: #ffe14d; }
  .office-duty-status[data-status="terminei"] { color: var(--green); }
  .office-duty-status[data-status="falhou"] { color: #ff4d6d; }
  @media (max-width: 760px), (pointer: coarse) and (max-height: 500px) {
    html body #office-duty { top: 0; left: 0; right: 0; bottom: auto; width: auto; height: var(--office-view-height, 100dvh); max-height: none; transform: translateY(var(--office-view-top, 0px)); z-index: 100001; border: 0; border-radius: 0; font-size: 15px; padding: calc(var(--office-safe-top) + 8px) calc(var(--office-safe-right) + 12px) calc(var(--office-safe-bottom) + 24px) calc(var(--office-safe-left) + 12px); }
    html body #office-duty button { min-height: 44px; }
  }
`
document.head.append(style)

function el(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

const button = (textContent, action, className = 'ui-button') => {
  const element = el('button', { type: 'button', textContent, className })
  element.addEventListener('click', action)
  return element
}

const field = (label, control) => el('label', {}, label, control)

function note(element, text, error = false) {
  element.textContent = text
  element.classList.toggle('error', error)
}

const title = el('h3')
const situation = el('span', { className: 'office-duty-status' })
const closeButton = button('Fechar', () => close())

const machine = el('select', { required: true })
const folder = el('select', { required: true })
const model = modelSelect()
const task = el('textarea', { required: true, maxLength: MAX_TASK })
const send = el('button', { className: 'ui-button hot', textContent: 'Enviar' })
const machineNote = el('p', { className: 'ui-note' })
const taskNote = el('p', { className: 'ui-note' })
const form = el(
  'form',
  { className: 'ui-form' },
  field('Máquina', machine),
  machineNote,
  field('Pasta', folder),
  field('Modelo', model),
  field('Tarefa', task),
  el('p', { className: 'ui-warning', textContent: 'O morador roda de verdade: pode editar arquivos e executar comandos a partir da pasta escolhida.' }),
  el('div', { className: 'ui-row' }, send),
  taskNote,
)

const talks = el('ul', { className: 'office-duty-list' })
const talksNote = el('p', { className: 'ui-note' })

const memoryCount = el('p', { className: 'ui-note' })
const notes = el('ul', { className: 'office-duty-list' })
const newNote = el('textarea', { required: true, maxLength: MAX_NOTE })
const addButton = el('button', { className: 'ui-button', textContent: 'Acrescentar' })
const memoryNote = el('p', { className: 'ui-note' })
const noteForm = el('form', { className: 'ui-form' }, field('Nova anotação', newNote), el('div', { className: 'ui-row' }, addButton), memoryNote)

const panel = el(
  'section',
  { id: 'office-duty', className: 'hud', hidden: true },
  el('div', { className: 'office-duty-head' }, title, situation, closeButton),
  el('section', {}, el('b', { textContent: 'Nova tarefa' }), form),
  el('section', {}, el('b', { textContent: 'Conversas' }), talks, talksNote),
  el('section', {}, el('b', { textContent: 'Memória' }), memoryCount, notes, noteForm),
)
document.body.append(panel)

let persona = null
let ticket = 0
let version = 0
let polling = false
let sending = false
let machines = []
let conversations = []
let memory = []
let lost = ''
let shownMachines = ''
let shownTalks = ''
let shownNotes = ''

const drafts = new Map()
const areas = { taskStatus: taskNote, talksStatus: talksNote, memoryStatus: memoryNote }

function draftOf(name) {
  if (!drafts.has(name)) drafts.set(name, { task: '', note: '', model: '', edits: new Map(), taskStatus: [''], talksStatus: [''], memoryStatus: [''] })
  return drafts.get(name)
}

function report(name, area, text, error = false) {
  const current = persona === name
  draftOf(name)[area] = current && !error && text !== SENDING ? [''] : [text, error]
  if (current) note(areas[area], text, error)
}

const chosenMachine = () => machines.find(item => item.name === machine.value)

function allowSend() {
  send.disabled = sending || !machine.value
}

function showMachineNote() {
  note(machineNote, machines.length ? lost : 'Nenhuma máquina pode criar agentes agora.', Boolean(lost))
}

function showFolders() {
  const chosen = chosenMachine()
  const folders = chosen?.folders ?? []
  const current = folder.value
  folder.replaceChildren(
    el('option', { value: '', textContent: folders.length ? 'Escolha…' : 'Nenhuma pasta disponível' }),
    ...folders.map(item => el('option', { value: item, textContent: item })),
  )
  folder.value = folders.includes(current) ? current : ''
  model.disabled = !chosen?.models?.length
  if (model.disabled) model.value = ''
}

function showMachines(list) {
  const able = (list ?? []).filter(item => item.canRun)
  const signature = JSON.stringify(able.map(item => [item.name, item.folders, item.models]))
  if (signature === shownMachines) return
  shownMachines = signature
  machines = able
  const current = machine.value
  const kept = able.find(item => item.name === current)
  if (current && !kept) lost = 'A máquina escolhida não está mais disponível. Escolha de novo a máquina e a pasta.'
  else if (current && folder.value && !kept.folders?.includes(folder.value)) lost = 'A pasta escolhida não está mais disponível. Escolha de novo a máquina e a pasta.'
  machine.replaceChildren(el('option', { value: '', textContent: 'Escolha…' }), ...able.map(item => el('option', { value: item.name, textContent: item.name })))
  machine.value = lost ? '' : kept ? current : (able[0]?.name ?? '')
  if (lost) folder.value = ''
  machine.disabled = !able.length
  folder.disabled = !able.length
  showMachineNote()
  showFolders()
  allowSend()
}

function status(post) {
  if (post.status === 'running') return 'trabalhando'
  if (!post.unread) return 'lida'
  return post.status === 'failed' ? 'falhou' : 'terminei'
}

function talk(post) {
  const state = status(post)
  const actions = el('div', { className: 'ui-row' })
  if (post.status === 'running' && post.session) {
    const halt = button('Parar agente', () => stop(persona, post, halt), 'ui-button hot')
    actions.append(halt)
  }
  if (post.session) actions.append(button('Abrir chat', () => dispatchEvent(new CustomEvent('office:chat', { detail: { id: post.session, name: persona } }))))
  const fresh = button('Conversa nova', () => {
    const name = persona
    askConfirm(`Começar uma conversa nova em ${post.machine} · ${post.folder}? ${name} deixa de continuar a conversa atual.`, 'Conversa nova', () => reset(name, post, fresh))
  }, 'ui-button hot')
  actions.append(fresh)
  const row = el(
    'li',
    {},
    el('span', { className: 'office-duty-status', textContent: state }),
    el('small', { textContent: `${post.machine} · ${post.folder}` }),
  )
  row.querySelector('span').dataset.status = state
  if (post.notice) row.append(el('p', { className: 'ui-warning', textContent: post.notice }))
  row.append(actions)
  return row
}

function showSituation() {
  const state = conversations.some(item => item.status === 'running') ? 'trabalhando' : conversations.some(item => item.unread) ? 'esperando você' : 'de plantão'
  situation.textContent = state
  situation.dataset.status = state
}

function showTalks() {
  showSituation()
  const signature = JSON.stringify(conversations)
  if (signature === shownTalks) return
  shownTalks = signature
  talks.replaceChildren(...(conversations.length ? conversations.map(talk) : [el('li', { textContent: 'Nenhuma conversa ainda.' })]))
}

function editor(name, item) {
  const input = el('textarea', { required: true, maxLength: MAX_NOTE, value: item.text })
  input.setAttribute('aria-label', 'Anotação')
  const warning = el('p', { className: 'ui-warning', textContent: 'Esta anotação foi apagada. O texto abaixo ainda não foi salvo.', hidden: true })
  const edit = { input, warning, original: item.text, orphan: false }
  const forget = () => draftOf(name).edits.delete(item.id)
  edit.save = button('Salvar', () => {
    const text = input.value
    const change = edit.orphan ? { action: 'add', text } : { action: 'edit', noteId: item.id, text }
    amend(name, change, edit.save, () => input.value === text && forget())
  })
  const cancel = button('Cancelar', () => {
    forget()
    showNotes(true)
  })
  edit.row = el('li', {}, warning, input, el('div', { className: 'ui-row' }, cancel, edit.save))
  return edit
}

function entry(item) {
  const name = persona
  const { edits } = draftOf(name)
  if (edits.has(item.id)) return edits.get(item.id).row
  const when = new Date(item.at)
  const meta = [Number.isNaN(when.getTime()) ? '' : when.toLocaleString('pt-BR'), item.by === 'user' ? 'escrita por você' : 'escrita pelo morador', item.machine, item.folder]
  const edit = button('Editar', () => {
    edits.set(item.id, editor(name, item))
    showNotes(true)
    edits.get(item.id).input.focus()
  })
  const remove = button('Apagar', () => askConfirm(`Apagar esta anotação de ${name}? Não dá para desfazer.`, 'Apagar', () => amend(name, { action: 'remove', noteId: item.id }, remove)), 'ui-button hot')
  return el('li', {}, el('p', { textContent: item.text }), el('small', { textContent: meta.filter(Boolean).join(' · ') }), el('div', { className: 'ui-row' }, edit, remove))
}

function showNotes(force = false) {
  const signature = JSON.stringify(memory)
  if (!force && signature === shownNotes) return
  shownNotes = signature
  memoryCount.textContent = `${memory.length} de ${MAX_NOTES} anotações`
  const { edits } = draftOf(persona)
  const orphans = []
  for (const [id, edit] of edits) {
    edit.orphan = !memory.some(item => item.id === id)
    if (edit.orphan && edit.input.value === edit.original) {
      edits.delete(id)
      continue
    }
    edit.warning.hidden = !edit.orphan
    edit.save.textContent = edit.orphan ? 'Salvar como nova' : 'Salvar'
    if (edit.orphan) orphans.push(edit.row)
  }
  const focused = notes.contains(document.activeElement) ? document.activeElement : null
  const rows = [...memory.map(entry), ...orphans]
  notes.replaceChildren(...(rows.length ? rows : [el('li', { textContent: 'Nenhuma anotação ainda.' })]))
  focused?.focus()
}

async function fetchAll(name) {
  const [view, session] = await Promise.all([request(`/api/duty?persona=${encodeURIComponent(name)}`), request('/api/session')])
  return { ...view, machines: session.machines }
}

function apply(data) {
  conversations = data.conversations
  memory = data.notes
  showMachines(data.machines)
  showTalks()
  showNotes()
}

async function refresh() {
  if (!persona || polling) return
  polling = true
  const opened = ticket
  const before = version
  try {
    const data = await fetchAll(persona)
    if (opened === ticket && before === version) {
      apply(data)
      if (talksNote.dataset.poll) note(talksNote, '')
      delete talksNote.dataset.poll
    }
  } catch (error) {
    if (opened === ticket) {
      note(talksNote, error.message, true)
      talksNote.dataset.poll = '1'
    }
  }
  polling = false
}

async function mutate(path, body) {
  version++
  try {
    return await request(path, body)
  } finally {
    version++
  }
}

async function reset(name, post, control) {
  control.disabled = true
  report(name, 'talksStatus', '')
  try {
    await mutate('/api/duty/reset', { persona: name, machine: post.machine, folder: post.folder })
  } catch (error) {
    control.disabled = false
    return report(name, 'talksStatus', error.message, true)
  }
  if (persona !== name) return
  conversations = conversations.filter(item => item.machine !== post.machine || item.folder !== post.folder)
  showTalks()
  if (machines.some(item => item.name === post.machine)) {
    lost = ''
    machine.value = post.machine
    showMachineNote()
    showFolders()
    if (chosenMachine().folders.includes(post.folder)) folder.value = post.folder
    allowSend()
  }
  task.focus()
}

async function stop(name, post, control) {
  control.disabled = true
  report(name, 'talksStatus', '')
  try {
    await mutate('/api/stop', { id: post.session })
  } catch (error) {
    control.disabled = false
    return report(name, 'talksStatus', error.message, true)
  }
  refresh()
}

async function amend(name, change, control, done) {
  control.disabled = true
  report(name, 'memoryStatus', '')
  try {
    const result = await mutate('/api/duty/memory', { persona: name, ...change })
    done?.()
    if (persona === name) {
      memory = result.notes
      showNotes(true)
    }
  } catch (error) {
    report(name, 'memoryStatus', error.message, true)
  }
  control.disabled = false
}

function close() {
  ticket++
  persona = null
  panel.hidden = true
}

async function open(name) {
  const opened = ++ticket
  let data
  try {
    data = await fetchAll(name)
  } catch (error) {
    if (opened !== ticket) return
    console.warn(error.message)
    close()
    dispatchEvent(new CustomEvent('office:duty-unavailable', { detail: name }))
    return
  }
  if (opened !== ticket) return
  const draft = draftOf(name)
  persona = name
  title.textContent = name
  task.value = draft.task
  newNote.value = draft.note
  addButton.disabled = false
  for (const [area, element] of Object.entries(areas)) {
    const [text, error] = draft[area]
    note(element, text, error)
    if (!error && text !== SENDING) draft[area] = ['']
  }
  delete talksNote.dataset.poll
  shownTalks = ''
  shownNotes = ''
  apply(data)
  model.value = model.disabled ? '' : draft.model
  panel.hidden = false
  panel.scrollTop = 0
  closeButton.focus()
  dispatchEvent(new CustomEvent('office:duty-open'))
}

machine.addEventListener('change', () => {
  lost = ''
  showMachineNote()
  showFolders()
  allowSend()
})

task.addEventListener('input', () => persona && (draftOf(persona).task = task.value))
newNote.addEventListener('input', () => persona && (draftOf(persona).note = newNote.value))
model.addEventListener('change', () => persona && (draftOf(persona).model = model.value))

form.addEventListener('submit', async event => {
  event.preventDefault()
  const name = persona
  const body = { persona: name, machine: machine.value, folder: folder.value, task: task.value, model: model.value }
  if (sending || !body.machine || !body.folder) return
  sending = true
  allowSend()
  report(name, 'taskStatus', SENDING)
  try {
    const { restarted } = await mutate('/api/duty', body)
    const draft = draftOf(name)
    if (draft.task === body.task) {
      draft.task = ''
      if (persona === name) task.value = ''
    }
    report(name, 'taskStatus', restarted ? RESTARTED : 'Tarefa enviada.')
  } catch (error) {
    report(name, 'taskStatus', error.message, true)
  }
  sending = false
  allowSend()
  refresh()
})

noteForm.addEventListener('submit', event => {
  event.preventDefault()
  const name = persona
  const text = newNote.value
  amend(name, { action: 'add', text }, addButton, () => {
    const draft = draftOf(name)
    if (draft.note !== text) return
    draft.note = ''
    if (persona === name) newNote.value = ''
  })
})

panel.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  close()
})

addEventListener('office:duty', event => open(event.detail))
addEventListener('office:agents', refresh)
addEventListener('office:select', event => event.detail && close())
addEventListener('office:chat', close)
addEventListener('office:card', close)
