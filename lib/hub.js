import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { clean } from './overrides.js'
import { HttpError } from './http.js'
import { MAX_RUNNING, MAX_TASK } from './runner.js'
import { MAX_MESSAGE } from './chat.js'
import { MODELS, isModel } from './models.js'
import { IMAGE_TYPES, MAX_IMAGE, sniff } from './images.js'

const SILENT_MS = 15e3
const PICKUP_MS = 30e3
const REPLY_MS = 15e3
const MISSING_GRACE_MS = 10e3
const MAX_MACHINES = 32
const MAX_AGENTS = 500
const MAX_FOLDERS = 2000
const MAX_OUTPUT = 1024 * 1024
const MAX_TEXT = 200 * 1024
const MAX_STREAMS = 200
const WAIT_MS = 25e3
export const AGENT_ID = /^[A-Za-z0-9._-]{1,128}$/
const STATUSES = ['running', 'done', 'failed', 'stopped']
export const IMAGE_REF = /^[a-f0-9]{32}$/

export function picture(result) {
  const data = typeof result?.data === 'string' && result.data.length <= Math.ceil(MAX_IMAGE / 3) * 4 ? Buffer.from(result.data, 'base64') : null
  if (!data || data.length > MAX_IMAGE || !IMAGE_TYPES.includes(result.type) || sniff(data) !== result.type) throw new HttpError(502, 'Imagem inválida')
  return { type: result.type, data }
}
const ENDINGS = { done: '', failed: 'Falhou', stopped: 'Interrompido' }

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '')
const items = (value, max) => (Array.isArray(value) ? value.slice(0, max) : [])

function sanitize(agent, machine) {
  if (!agent || typeof agent.id !== 'string' || !AGENT_ID.test(agent.id)) return []
  return [{
    id: agent.id,
    parent: typeof agent.parent === 'string' && AGENT_ID.test(agent.parent) ? agent.parent : null,
    name: text(agent.name, 200) || agent.id.slice(0, 8),
    role: text(agent.role, 100),
    project: text(agent.project, 200) || '—',
    model: text(agent.model, 100) || '—',
    activity: text(agent.activity, 20) || 'idle',
    detail: text(agent.detail, 200),
    updatedAt: Number.isFinite(agent.updatedAt) ? agent.updatedAt : Date.now(),
    recent: items(agent.recent, 10).map(step => ({ at: text(step?.at, 40), activity: text(step?.activity, 20), detail: text(step?.detail, 200) })),
    machine,
  }]
}

export function conversation(result) {
  const error = text(result?.error, 500)
  return {
    messages: items(result?.messages, 50).map(message => ({
      role: message?.role === 'user' ? 'user' : 'assistant',
      text: text(message?.text, MAX_MESSAGE),
      at: text(message?.at, 40),
      images: items(message?.images, 12).filter(image => IMAGE_REF.test(image?.ref)).map(image => ({ ref: image.ref, name: text(image.name, 200) })),
    })),
    canSend: result?.canSend === true,
    mode: ['resume', 'fork'].includes(result?.mode) ? result.mode : 'none',
    pending: result?.pending === true,
    ...(error && { error }),
  }
}

export function createHub({ overrides, removed, windowMs, onFinish = () => {} }) {
  const machines = new Map()
  const runs = new Map()
  const waiting = new Map()
  const pollers = new Map()
  const streams = new Map()
  const listeners = new Map()

  const record = (id, machine, extra) => ({ id, machine, name: '', role: '', folder: '', status: 'running', output: '', startedAt: Date.now(), deliveredAt: Date.now(), endedAt: null, adopted: true, local: machines.get(machine)?.local === true, ...extra })

  const finish = (run, status, output = run.output) => {
    Object.assign(run, { status, output, endedAt: Date.now() })
    onFinish(run)
  }

  function sweep() {
    const now = Date.now()
    for (const [name, machine] of machines) {
      if (machine.local || now - machine.seenAt <= SILENT_MS) continue
      machines.delete(name)
      for (const run of runs.values()) {
        if (run.machine === name && run.status === 'running') finish(run, 'failed', 'Máquina desconectada')
      }
    }
    for (const run of runs.values()) {
      if (run.status === 'running' && !run.deliveredAt && now - run.startedAt > PICKUP_MS) {
        finish(run, 'failed', 'A máquina não buscou o pedido a tempo')
      }
      if (run.status !== 'running' && now - run.endedAt > windowMs) runs.delete(run.id)
    }
  }

  function apply(name, reported) {
    const seen = new Set()
    const now = Date.now()
    for (const item of items(reported, 100)) {
      if (!item || typeof item.id !== 'string' || !AGENT_ID.test(item.id) || !STATUSES.includes(item.status)) continue
      let run = runs.get(item.id)
      if (run && (run.machine !== name || !run.deliveredAt)) continue
      if (!run) {
        run = record(item.id, name)
        runs.set(run.id, run)
      }
      seen.add(run.id)
      const output = typeof item.output === 'string' ? item.output.slice(-MAX_OUTPUT) : ''
      if (item.status === 'running') Object.assign(run, { status: 'running', output, endedAt: null })
      else if (run.status !== item.status || run.output !== output) finish(run, item.status, output)
    }
    for (const run of runs.values()) {
      if (run.machine !== name || run.status !== 'running' || !run.deliveredAt || seen.has(run.id)) continue
      if (now - run.deliveredAt > MISSING_GRACE_MS) finish(run, 'failed', 'O coletor perdeu esse agente')
    }
  }

  function ingest(payload, local = false) {
    const name = clean(payload.machine)
    if (!name) throw new HttpError(400, 'Informe a máquina')
    sweep()
    const previous = machines.get(name)
    if (previous?.local && !local) throw new HttpError(409, 'Já existe uma máquina com esse nome')
    if (!previous && machines.size >= MAX_MACHINES) throw new HttpError(429, 'Máquinas demais')
    const machine = {
      name,
      local,
      seenAt: Date.now(),
      agents: items(payload.agents, MAX_AGENTS).flatMap(agent => sanitize(agent, name)),
      folders: items(payload.folders, MAX_FOLDERS).filter(folder => typeof folder === 'string' && folder.length <= 1024),
      canRun: payload.canRun === true,
      models: MODELS.filter(model => items(payload.models, 20).includes(model)),
      images: payload.images === true,
      queue: previous?.queue || [],
    }
    machines.set(name, machine)
    apply(name, payload.runs)
    settle(name, payload.replies)
    return machine
  }

  function settle(name, replies) {
    for (const reply of items(replies, 100)) {
      const request = waiting.get(reply?.reqId)
      if (!request || request.machine !== name) continue
      if (reply.error) request.reject(new HttpError(Number.isInteger(reply.status) && reply.status >= 400 && reply.status < 600 ? reply.status : 502, text(reply.error, 500)))
      else request.resolve(reply.result)
    }
  }

  function take(machine) {
    const commands = []
    for (const run of runs.values()) {
      if (run.machine !== machine.name || run.status !== 'running' || run.deliveredAt) continue
      const { id, name, role, folder, task, model } = run
      commands.push({ type: 'run', id, name, role, folder, task, ...(model && { model }) })
      run.deliveredAt = Date.now()
      delete run.task
    }
    commands.push(...machine.queue.splice(0))
    return commands
  }

  const collect = payload => ({ commands: take(ingest(payload)) })

  function remoteMachine(payload) {
    const machine = machines.get(clean(payload.machine))
    if (!machine || machine.local) throw new HttpError(409, 'Máquina não registrada')
    machine.seenAt = Date.now()
    return machine
  }

  function wake(name) {
    pollers.get(name)?.()
  }

  function wait(payload, res) {
    const machine = remoteMachine(payload)
    const { name } = machine
    pollers.get(name)?.()
    return new Promise(resolve => {
      const answer = () => {
        clearTimeout(timer)
        res.off('close', answer)
        if (pollers.get(name) === answer) pollers.delete(name)
        const current = machines.get(name)
        resolve({ commands: current && !res.destroyed ? take(current) : [] })
      }
      const timer = setTimeout(answer, WAIT_MS)
      res.on('close', answer)
      pollers.set(name, answer)
      if (machine.queue.length || [...runs.values()].some(run => run.machine === name && run.status === 'running' && !run.deliveredAt)) answer()
    })
  }

  function stream(id, event) {
    const state = { turn: text(event.turn, 64), text: text(event.text, MAX_TEXT), done: event.done === true }
    if (state.done && event.status !== 'done') state.error = text(event.output, 500)
    streams.delete(id)
    streams.set(id, state)
    while (streams.size > MAX_STREAMS) streams.delete(streams.keys().next().value)
    for (const listener of listeners.get(id) ?? []) listener(state)
  }

  function subscribe(id, listener) {
    if (!listeners.has(id)) listeners.set(id, new Set())
    listeners.get(id).add(listener)
    if (streams.get(id)?.done === false) listener(streams.get(id))
    return () => {
      listeners.get(id)?.delete(listener)
      if (!listeners.get(id)?.size) listeners.delete(id)
    }
  }

  function push(payload) {
    const { name } = remoteMachine(payload)
    for (const event of items(payload.events, 100)) {
      if (!event || typeof event.id !== 'string' || !AGENT_ID.test(event.id)) continue
      const run = runs.get(event.id)
      if (run && (run.machine !== name || !run.deliveredAt)) continue
      if (!run && !machines.get(name).agents.some(agent => agent.id === event.id) && ![...waiting.values()].some(request => request.machine === name)) continue
      stream(event.id, event)
      if (run && event.done === true && run.status === 'running' && STATUSES.includes(event.status) && event.status !== 'running') finish(run, event.status, typeof event.output === 'string' ? event.output.slice(-MAX_OUTPUT) : '')
    }
    settle(name, payload.replies)
    return { ok: true }
  }

  function release(id) {
    const name = agents().find(agent => agent.id === id)?.machine || runs.get(id)?.machine
    const machine = machines.get(name)
    if (!machine || machine.local) return
    machine.queue.push({ type: 'release', id })
    wake(name)
  }

  function create(body, fallback) {
    sweep()
    const machine = machines.get(body.machine === undefined ? fallback : clean(body.machine))
    const name = clean(body.name)
    const role = clean(body.role)
    const { folder, task, model = '' } = body
    if (!isModel(model)) throw new HttpError(400, 'Modelo inválido')
    if (!name) throw new HttpError(400, 'Dê um nome ao agente')
    if (!machine) throw new HttpError(404, 'Máquina desconhecida ou desconectada')
    if (!machine.canRun) throw new HttpError(403, 'Essa máquina não permite rodar agentes')
    if (typeof task !== 'string' || !task.trim()) throw new HttpError(400, 'Descreva a tarefa')
    if (task.length > MAX_TASK) throw new HttpError(400, `Tarefa acima de ${MAX_TASK} caracteres`)
    if (typeof folder !== 'string' || !folder || folder.length > 1024 || folder.includes('\0')) throw new HttpError(400, 'Pasta fora da raiz permitida ou inexistente')
    requireModel(machine.name, model)
    const active = [...runs.values()].filter(run => run.machine === machine.name && run.status === 'running')
    if (active.length >= MAX_RUNNING) throw new HttpError(429, `Limite de ${MAX_RUNNING} agentes rodando ao mesmo tempo`)
    const run = { id: randomUUID(), machine: machine.name, local: machine.local, name, role, folder, task, model, status: 'running', output: '', startedAt: Date.now(), deliveredAt: null, endedAt: null }
    runs.set(run.id, run)
    wake(run.machine)
    return run
  }

  function running(id) {
    sweep()
    const run = runs.get(id)
    if (!run || run.status !== 'running') throw new HttpError(404, 'Esse agente não está rodando por aqui')
    return run
  }

  function stop(id) {
    const run = running(id)
    if (!run.deliveredAt) finish(run, 'stopped')
    else if (!run.local) {
      const queue = machines.get(run.machine)?.queue
      if (queue && !queue.some(command => command.type === 'stop' && command.id === id)) queue.push({ type: 'stop', id })
      wake(run.machine)
    }
    return run
  }

  function ask(name, command) {
    const machine = machines.get(name)
    if (!machine) return Promise.reject(new HttpError(404, 'Máquina desconhecida ou desconectada'))
    const reqId = randomUUID()
    return new Promise((resolve, reject) => {
      const settle = (done, value) => {
        clearTimeout(timer)
        waiting.delete(reqId)
        const queue = machines.get(name)?.queue
        const index = queue?.findIndex(item => item.reqId === reqId) ?? -1
        if (index >= 0) queue.splice(index, 1)
        done(value)
      }
      const timer = setTimeout(() => settle(reject, new HttpError(504, 'A máquina do agente não respondeu')), REPLY_MS)
      waiting.set(reqId, { machine: name, resolve: value => settle(resolve, value), reject: error => settle(reject, error) })
      machine.queue.push({ ...command, reqId })
      wake(name)
    })
  }

  function locate(id) {
    const agent = agents().find(item => item.id === id)
    const name = agent?.machine || runs.get(id)?.machine
    const machine = machines.get(name)
    if (!machine) throw new HttpError(404, 'Agente desconhecido')
    return { agent, machine: name, local: machine.local }
  }

  function adopt(id, machine, extra) {
    const run = runs.get(id) || record(id, machine)
    runs.set(id, Object.assign(run, extra, { adopted: false }))
  }

  function reopen(id, machine, extra, since) {
    const known = runs.get(id)
    const ended = known && known.status !== 'running'
    const late = ended && known.endedAt >= since
    adopt(id, machine, extra)
    const run = runs.get(id)
    if (late) onFinish(run)
    else if (ended) Object.assign(run, { status: 'running', output: '', endedAt: null, deliveredAt: Date.now() })
  }

  function requireModel(name, model) {
    if (model && !machines.get(name)?.models.includes(model)) throw new HttpError(409, `Reinicie o coletor de ${name} para poder escolher o modelo`)
  }

  function activity() {
    const latest = new Map()
    for (const machine of machines.values()) {
      for (const agent of machine.agents) {
        if (!latest.has(agent.id) || latest.get(agent.id) < agent.updatedAt) latest.set(agent.id, agent.updatedAt)
      }
    }
    return latest
  }

  const isRunning = id => runs.get(id)?.status === 'running'

  function remove(ids, idleOnly) {
    const list = agents()
    const wanted = new Set(ids)
    const targets = list.filter(agent => wanted.has(agent.id) && (!idleOnly || agent.activity === 'idle'))
    const hidden = new Map()
    for (const target of targets) {
      const stopping = isRunning(target.id)
      hidden.set(target.id, stopping || hidden.get(target.id) === true)
      for (const sub of list) {
        if (sub.parent === target.id && (stopping || sub.activity === 'idle')) hidden.set(sub.id, stopping)
      }
    }
    for (const id of hidden.keys()) release(id)
    const latest = activity()
    for (const [id, settling] of hidden) removed.add(id, latest.get(id), settling)
    const stopped = [...hidden.keys()].filter(isRunning).map(stop)
    return { ids: [...hidden.keys()], stopped }
  }

  function agents() {
    sweep()
    const latest = activity()
    const byId = new Map()
    for (const machine of machines.values()) {
      for (const agent of machine.agents) {
        if (!byId.has(agent.id) || byId.get(agent.id).updatedAt < agent.updatedAt) byId.set(agent.id, { ...agent })
      }
    }
    for (const run of runs.values()) {
      if (!machines.has(run.machine)) continue
      let agent = byId.get(run.id)
      if (!agent) {
        if (run.adopted && run.status !== 'running') continue
        agent = {
          id: run.id,
          parent: null,
          name: run.name || run.id.slice(0, 8),
          role: run.role || 'sessão',
          project: run.folder ? path.basename(run.folder) : '—',
          model: '—',
          activity: 'thinking',
          detail: 'Iniciando',
          updatedAt: run.startedAt,
          recent: [],
          machine: run.machine,
        }
        byId.set(run.id, agent)
      }
      if (run.status !== 'running') {
        Object.assign(agent, { activity: 'idle', detail: ENDINGS[run.status], updatedAt: run.endedAt })
      } else if (agent.activity === 'idle') {
        agent.activity = 'thinking'
      }
    }
    return [...byId.values()]
      .filter(agent => !removed.hides(agent.id, latest.get(agent.id), isRunning(agent.id)))
      .map(agent => {
        const custom = overrides.get(agent.id)
        return {
          ...agent,
          name: custom?.name || agent.name,
          role: custom?.role || agent.role,
          chosenModel: custom?.model || '',
          canPickModel: machines.get(agent.machine)?.models.length > 0,
        }
      })
      .sort((a, b) => a.id.localeCompare(b.id))
  }

  return {
    ingest,
    ask,
    locate,
    showsImages: name => machines.get(name)?.images === true,
    adopt,
    reopen,
    collect,
    wait,
    push,
    stream,
    subscribe,
    create,
    stop,
    remove,
    requireModel,
    agents,
    discard: id => runs.delete(id),
    run(id) {
      sweep()
      const run = runs.get(id)
      return run ? { status: run.status, output: run.output } : null
    },
    knows: id => runs.has(id) || agents().some(agent => agent.id === id),
    machines() {
      sweep()
      return [...machines.values()]
        .map(({ name, folders, canRun, models }) => ({ name, folders, canRun, models }))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    },
  }
}
