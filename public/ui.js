import { modelSelect } from './models.js'

const style = document.createElement('style')
style.textContent = `
  #panel { max-height: calc(100vh - 28px); overflow-y: auto; }
  .ui-form { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
  .ui-form label { display: flex; flex-direction: column; gap: 3px; color: #8f8f9e; font-size: 11px; text-transform: uppercase; letter-spacing: .08em; }
  .ui-form input, .ui-form select, .ui-form textarea { width: 100%; background: #050507; color: #f2f2f7; border: 1px solid #2c2c3a; border-radius: 4px; padding: 6px 8px; font: 13px system-ui, sans-serif; text-transform: none; letter-spacing: normal; }
  .ui-form textarea { resize: vertical; min-height: 90px; }
  .ui-form input:focus, .ui-form select:focus, .ui-form textarea:focus { outline: none; border-color: #00f0ff; box-shadow: 0 0 8px #00f0ff55; }
  .ui-button { background: #0b0b10; color: #00f0ff; border: 1px solid #00f0ff; border-radius: 4px; padding: 6px 12px; cursor: pointer; text-transform: uppercase; letter-spacing: .08em; font-size: 11px; font-weight: 700; }
  .ui-button:hover { box-shadow: 0 0 10px #00f0ff88; }
  .ui-button:disabled { opacity: .4; cursor: default; box-shadow: none; }
  .ui-button.hot { color: #ff2bd6; border-color: #ff2bd6; }
  .ui-button.hot:hover { box-shadow: 0 0 10px #ff2bd688; }
  .ui-row { display: flex; gap: 8px; justify-content: flex-end; }
  .ui-note { margin: 0; font-size: 12px; color: #8f8f9e; min-height: 1em; overflow-wrap: anywhere; }
  .ui-note.error { color: #ff4d6d; }
  .ui-warning { margin: 0; font-size: 12px; color: #ffe14d; }
  .ui-output { margin: 0; max-height: 220px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; background: #050507; border: 1px solid #2c2c3a; border-radius: 4px; padding: 8px; font: 12px ui-monospace, monospace; color: #d7ffe0; }
  #ui-new { position: fixed; right: 14px; bottom: 14px; z-index: 1000; }
  #ui-dialog { position: fixed; right: 14px; bottom: 56px; z-index: 1001; width: 340px; max-height: calc(100vh - 80px); overflow-y: auto; background: #0b0b10; color: #f2f2f7; border: 1px solid #ff2bd6; border-radius: 6px; padding: 12px 14px; box-shadow: 0 0 24px #ff2bd644; }
  #ui-dialog .ui-form { margin-top: 8px; }
`
document.head.append(style)

function el(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

const field = (label, control) => el('label', {}, label, control)

let session = null

async function openSession() {
  const response = await fetch('/api/session', { cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  session = data
  return data
}

export async function request(path, body, retried = false) {
  if (!session) await openSession()
  const headers = { 'x-office-token': session.token }
  if (body) headers['content-type'] = 'application/json'
  const response = await fetch(path, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), cache: 'no-store' })
  const data = await response.json().catch(() => ({}))
  if (response.status === 403 && !retried) {
    session = null
    return request(path, body, true)
  }
  if (!response.ok) throw Object.assign(new Error(data.error || `Erro ${response.status}`), { status: response.status, body: data.error })
  return data
}

export async function download(path, retried = false) {
  if (!session) await openSession()
  const response = await fetch(path, { headers: { 'x-office-token': session.token }, cache: 'no-store' })
  if (response.status === 403 && !retried) {
    session = null
    return download(path, true)
  }
  if (!response.ok) throw new Error(`Erro ${response.status}`)
  return response.blob()
}

export async function follow(path, onData, signal) {
  while (!signal.aborted) {
    try {
      if (!session) await openSession()
      const response = await fetch(path, { headers: { 'x-office-token': session.token }, cache: 'no-store', signal })
      if (response.status === 404) return
      if (response.status === 403) session = null
      if (!response.ok) throw new Error(response.statusText)
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        const events = (buffer + value).split('\n\n')
        buffer = events.pop()
        for (const event of events) if (event.startsWith('data: ')) onData(JSON.parse(event.slice(6)))
      }
    } catch (error) {
      if (signal.aborted) return
      console.warn(error.message)
    }
    await new Promise(resolve => setTimeout(resolve, 1500))
  }
}

function note(element, text, error = false) {
  element.textContent = text
  element.classList.toggle('error', error)
}

function onSubmit(form, button, message, action) {
  form.addEventListener('submit', async event => {
    event.preventDefault()
    button.disabled = true
    note(message, 'Enviando…')
    try {
      await action()
    } catch (error) {
      note(message, error.message, true)
    }
    button.disabled = Boolean(button.dataset.blocked)
  })
}

const STATUS = { running: 'Rodando…', done: 'Concluído', failed: 'Falhou', stopped: 'Interrompido' }

let selectedId = null
let poll = null

function watchRun(id, container) {
  const status = el('p', { className: 'ui-note' })
  const stop = el('button', { type: 'button', className: 'ui-button hot', textContent: 'Parar agente' })
  const output = el('pre', { className: 'ui-output', hidden: true })
  const block = el('div', { className: 'ui-form', hidden: true }, status, output, el('div', { className: 'ui-row' }, stop))
  container.append(block)

  stop.addEventListener('click', async () => {
    stop.disabled = true
    try {
      await request('/api/stop', { id })
    } catch (error) {
      note(status, error.message, true)
      stop.disabled = false
    }
  })

  const refresh = async () => {
    let again = false
    try {
      const { run } = await request(`/api/run?id=${encodeURIComponent(id)}`)
      if (selectedId !== id) return
      if (run) {
        block.hidden = false
        note(status, STATUS[run.status], run.status === 'failed')
        stop.hidden = run.status !== 'running'
        output.hidden = !run.output
        if (output.textContent !== run.output) output.textContent = run.output
        again = run.status === 'running'
      }
    } catch (error) {
      if (selectedId !== id) return
      block.hidden = false
      note(status, error.message, true)
      again = true
    }
    if (again) poll = setTimeout(refresh, 2000)
  }
  refresh()
}

function renderActions(agent) {
  const container = document.getElementById('panel-actions')
  if (!container) return
  const id = agent?.id ?? null
  if (id === selectedId && container.childElementCount) return
  selectedId = id
  clearTimeout(poll)
  container.replaceChildren()
  if (!agent) return

  const name = el('input', { value: agent.name, maxLength: 60, autocomplete: 'off' })
  const role = el('input', { value: agent.role, maxLength: 60, autocomplete: 'off' })
  const save = el('button', { className: 'ui-button', textContent: 'Salvar' })
  const message = el('p', { className: 'ui-note' })
  const form = el('form', { className: 'ui-form' }, field('Nome', name), field('Cargo', role), el('p', { className: 'ui-note', textContent: 'Campo vazio volta ao original.' }), el('div', { className: 'ui-row' }, save), message)
  const changed = new Set()
  name.addEventListener('input', () => changed.add('name'))
  role.addEventListener('input', () => changed.add('role'))
  onSubmit(form, save, message, async () => {
    if (!changed.size) return note(message, 'Nada para salvar')
    const values = { name: name.value, role: role.value }
    await request('/api/rename', { id, ...Object.fromEntries([...changed].map(key => [key, values[key]])) })
    note(message, 'Salvo')
  })
  if (!agent.resident) container.append(el('details', { className: 'ui-edit' }, el('summary', { textContent: 'Editar nome e cargo' }), form))
  watchRun(id, container)
}

addEventListener('office:select', event => renderActions(event.detail))

const open = el('button', { id: 'ui-new', type: 'button', className: 'ui-button hot', textContent: '+ Novo agente' })
const name = el('input', { required: true, maxLength: 60, autocomplete: 'off' })
const role = el('input', { maxLength: 60, autocomplete: 'off', placeholder: 'ex.: revisor de código' })
const machine = el('select')
const machineField = field('Máquina', machine)
const machineNote = el('p', { className: 'ui-note' })
const folder = el('select', { required: true })
const task = el('textarea', { required: true, maxLength: 20000 })
const model = modelSelect()
const modelNote = el('p', { className: 'ui-note', hidden: true })
const create = el('button', { className: 'ui-button hot', textContent: 'Criar e rodar' })
const cancel = el('button', { type: 'button', className: 'ui-button', textContent: 'Fechar' })
const message = el('p', { className: 'ui-note' })
const form = el(
  'form',
  { className: 'ui-form' },
  field('Nome', name),
  field('Cargo', role),
  machineField,
  machineNote,
  field('Pasta do projeto', folder),
  field('Modelo', model),
  modelNote,
  field('Tarefa', task),
  el('p', { className: 'ui-warning', textContent: 'O agente roda de verdade: pode editar arquivos e executar comandos a partir da pasta escolhida.' }),
  el('div', { className: 'ui-row' }, cancel, create),
  message,
)
const dialog = el('div', { id: 'ui-dialog', hidden: true }, el('b', { textContent: 'Novo agente' }), form)
document.body.append(dialog, open)

let machines = null
let fallback = []

function showFolders() {
  const chosen = machines?.find(item => item.name === machine.value)
  const folders = machines ? (chosen?.folders ?? []) : fallback
  const current = folder.value
  folder.replaceChildren(
    el('option', { value: '', textContent: folders.length ? 'Escolha…' : 'Nenhuma pasta disponível' }),
    ...folders.map(item => el('option', { value: item, textContent: item })),
  )
  folder.value = folders.includes(current) ? current : ''
  const fixed = Boolean(chosen) && !chosen.models?.length
  model.disabled = fixed
  if (fixed) model.value = ''
  modelNote.hidden = !fixed
  modelNote.textContent = fixed ? `Para escolher o modelo, reinicie o coletor de ${chosen.name}.` : ''
}

function showMachines(data) {
  machines = Array.isArray(data.machines) ? data.machines : null
  fallback = data.folders ?? []
  machineField.hidden = !machines
  const blocked = machines?.filter(item => !item.canRun) ?? []
  const able = machines?.filter(item => item.canRun) ?? []
  machineNote.hidden = !machines || !blocked.length
  machineNote.textContent = blocked.length
    ? `${able.length ? '' : 'Nenhuma máquina pode criar agentes agora. '}Indisponível: ${blocked.map(item => item.name).join(', ')} (só mostra os agentes, não aceita criar por aqui).`
    : ''
  const current = machine.value
  machine.replaceChildren(...(machines ?? []).map(item => el('option', { value: item.name, disabled: !item.canRun, textContent: item.canRun ? item.name : `${item.name} (indisponível)` })))
  machine.value = able.some(item => item.name === current) ? current : (able[0]?.name ?? '')
  machine.disabled = Boolean(machines) && !able.length
  folder.disabled = machine.disabled
  create.dataset.blocked = machine.disabled ? '1' : ''
  create.disabled = machine.disabled
  showFolders()
}

machine.addEventListener('change', showFolders)

open.addEventListener('click', async () => {
  dialog.hidden = !dialog.hidden
  if (dialog.hidden) return
  note(message, '')
  name.focus()
  try {
    showMachines(await openSession())
  } catch (error) {
    note(message, error.message, true)
  }
})

cancel.addEventListener('click', () => (dialog.hidden = true))

onSubmit(form, create, message, async () => {
  await request('/api/agents', { name: name.value, role: role.value, folder: folder.value, task: task.value, model: model.value, ...(machines && { machine: machine.value }) })
  task.value = ''
  name.value = ''
  note(message, 'Agente criado. Clique nele na sala para acompanhar.')
})
