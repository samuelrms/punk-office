import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { HttpError } from './http.js'
import { isModel } from './models.js'
import { findSession, lastTurn } from './chat.js'

const BIN = process.env.CLAUDE_BIN || 'claude'
export const ROOT = path.resolve(process.env.AGENTS_ROOT || path.join(os.homedir(), 'dev'))
export const MAX_RUNNING = 4
export const MAX_TASK = 20000
const MAX_STDOUT = 8 * 1024 * 1024
const MAX_TEXT = 200 * 1024
const MAX_WARM = 4
const WARM_MS = Number(process.env.WARM_MINUTES || 10) * 60e3
const STAMP_DELAY_MS = 1500
const MAX_STDERR = 16 * 1024
const KILL_AFTER_MS = 5000
const SESSION_VARS = [
  'CLAUDECODE',
  'CLAUDE_PID',
  'CLAUDE_EFFORT',
  'CLAUDE_CODE_SESSION_ID',
  'CLAUDE_CODE_CHILD_SESSION',
  'CLAUDE_CODE_CHILD_NOTES_DIR',
  'CLAUDE_CODE_ENTRYPOINT',
  'CLAUDE_CODE_MESSAGING_SOCKET',
  'CLAUDE_CODE_MESSAGING_TOKEN',
  'CLAUDE_CODE_SESSION_ATTENDED',
]

export const runs = new Map()
const processes = new Map()
let turns = 0

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const running = () => [...runs.values()].filter(run => run.status === 'running')

export async function resolveSession(cwd) {
  const root = await fs.realpath(ROOT).catch(() => null)
  if (!root || typeof cwd !== 'string' || !path.isAbsolute(cwd) || cwd.includes('\0')) return null
  const real = await fs.realpath(cwd).catch(() => null)
  if (!real || (real !== root && !real.startsWith(root + path.sep))) return null
  const stat = await fs.stat(real).catch(() => null)
  return stat?.isDirectory() ? real : null
}

async function resolveInside(folder) {
  const root = await fs.realpath(ROOT).catch(() => null)
  if (!root || typeof folder !== 'string' || !folder || folder.includes('\0')) return null
  const real = await fs.realpath(path.resolve(root, folder)).catch(() => null)
  if (!real || !real.startsWith(root + path.sep)) return null
  const stat = await fs.stat(real).catch(() => null)
  return stat?.isDirectory() ? real : null
}

export async function listFolders() {
  const entries = await fs.readdir(ROOT, { withFileTypes: true }).catch(() => [])
  const names = entries.filter(entry => !entry.name.startsWith('.') && entry.name !== 'node_modules').map(entry => entry.name)
  const resolved = await Promise.all(names.map(async name => ((await resolveInside(name)) ? name : null)))
  return resolved.filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR'))
}

function environment() {
  const env = { ...process.env }
  for (const key of SESSION_VARS) delete env[key]
  return env
}

const SPOKEN = '<office-voice>Você está em uma chamada de voz. Responda como em uma conversa falada: frases curtas, poucas, sem listas, tabelas, código ou formatação, a menos que peçam.</office-voice>'

const newTurn = (id, cwd) => ({ id, cwd, turn: `${Date.now()}-${++turns}`, status: 'running', output: '', text: '', startedAt: Date.now(), endedAt: null, stopped: false })

function signal(child, name) {
  try {
    process.kill(-child.pid, name)
  } catch {}
}

const exited = child => child.exitCode !== null || child.signalCode !== null

function close(proc) {
  clearTimeout(proc.idleTimer)
  clearTimeout(proc.stampTimer)
  if (processes.get(proc.id) === proc) processes.delete(proc.id)
  proc.child.stdin.end()
  setTimeout(() => !exited(proc.child) && signal(proc.child, 'SIGKILL'), 2 * KILL_AFTER_MS).unref()
}

function rest(proc) {
  clearTimeout(proc.idleTimer)
  proc.idleSince = Date.now()
  proc.idleTimer = setTimeout(() => close(proc), WARM_MS)
  proc.idleTimer.unref()
  const idle = [...processes.values()].filter(item => !item.run).sort((a, b) => a.idleSince - b.idleSince)
  for (const item of idle.slice(0, Math.max(0, idle.length - MAX_WARM))) close(item)
  proc.stampTimer = setTimeout(async () => (proc.stamp = await stamp(proc.id)), STAMP_DELAY_MS)
  proc.stampTimer.unref()
}

async function stamp(id) {
  const session = await findSession(id).catch(() => null)
  return session ? lastTurn(session.file).catch(() => null) : null
}

const publish = run => run.onStream?.(run.id, { turn: run.turn, text: run.text, done: run.status !== 'running', status: run.status, ...(run.status !== 'running' && { output: run.output }) })

function finish(proc, status, output) {
  const run = proc.run
  if (!run) return
  proc.run = null
  clearTimeout(run.killTimer)
  Object.assign(run, { status, output, endedAt: Date.now() })
  publish(run)
  run.onChange()
}

function receive(proc, event) {
  if (event.parent_tool_use_id) return
  if (event.type === 'stream_event') {
    const { type, content_block: block, delta } = event.event || {}
    if (type === 'message_start' && !proc.run) {
      clearTimeout(proc.idleTimer)
      clearTimeout(proc.stampTimer)
      proc.run = Object.assign(newTurn(proc.id, proc.cwd), { onChange: proc.onChange, onStream: proc.onStream })
      runs.set(proc.id, proc.run)
      proc.run.onChange()
    }
    const run = proc.run
    if (!run) return
    if (type === 'content_block_start' && block?.type === 'text' && run.text) run.text += '\n\n'
    if (type === 'content_block_delta' && delta?.type === 'text_delta') {
      run.text = (run.text + delta.text).slice(0, MAX_TEXT)
      publish(run)
    }
    return
  }
  if (event.type !== 'result' || !proc.run) return
  const answer = typeof event.result === 'string' ? event.result : ''
  const ok = !event.is_error
  if (!proc.run.text && answer) proc.run.text = answer.slice(0, MAX_TEXT)
  finish(proc, proc.run.stopped ? 'stopped' : ok ? 'done' : 'failed', ok || proc.run.stopped ? answer : answer || proc.stderr.trim() || event.subtype || 'Falha na resposta')
  rest(proc)
}

async function open(id, args, cwd, model) {
  const child = spawn(BIN, args, { cwd, env: environment(), shell: false, detached: true, stdio: ['pipe', 'pipe', 'pipe'] })
  const proc = { id, child, cwd, model, run: null, line: '', stderr: '', stamp: null, idleSince: 0 }
  child.stdout.setEncoding('utf8').on('data', chunk => {
    const lines = (proc.line + chunk).split('\n')
    proc.line = lines.pop().slice(-MAX_STDOUT)
    for (const line of lines) {
      let event
      try {
        event = JSON.parse(line)
      } catch {
        continue
      }
      if (event) receive(proc, event)
    }
  })
  child.stderr.setEncoding('utf8').on('data', chunk => (proc.stderr = (proc.stderr + chunk).slice(-MAX_STDERR)))
  child.stdin.on('error', () => {})
  child.on('exit', () => {
    setTimeout(() => {
      child.stdout.destroy()
      child.stderr.destroy()
    }, 2000).unref()
  })
  child.on('close', code => {
    clearTimeout(proc.idleTimer)
    clearTimeout(proc.stampTimer)
    if (processes.get(id) === proc) processes.delete(id)
    const run = proc.run
    if (run) finish(proc, run.stopped ? 'stopped' : 'failed', run.stopped ? run.text : proc.stderr.trim() || run.text || `Processo encerrado com código ${code}`)
  })
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve)
    child.once('error', error => reject(new HttpError(500, `Não foi possível iniciar ${path.basename(BIN)}: ${error.code || error.message}`)))
  })
  return proc
}

const starting = new Set()

export async function startRun({ id, name, role, folder, task, session, resume, from, model = '', spoken = false }, onChange, onStream) {
  if (!isModel(model)) throw new HttpError(400, 'Modelo inválido')
  if (typeof id !== 'string' || !UUID.test(id)) throw new HttpError(400, 'Identificador inválido')
  if (from !== undefined && !UUID.test(from)) throw new HttpError(400, 'Identificador inválido')
  if (!resume && !name) throw new HttpError(400, 'Dê um nome ao agente')
  if (typeof task !== 'string' || !task.trim()) throw new HttpError(400, 'Descreva a tarefa')
  if (task.length > MAX_TASK) throw new HttpError(400, `Tarefa acima de ${MAX_TASK} caracteres`)
  const cwd = session === undefined ? await resolveInside(folder) : await resolveSession(session)
  if (!cwd) throw new HttpError(400, 'Pasta fora da raiz permitida ou inexistente')

  let proc = processes.get(id)
  if (proc && !proc.run) {
    const current = proc.stamp ? await stamp(id) : null
    if (proc.model !== model || proc.cwd !== cwd || (current && current !== proc.stamp) || exited(proc.child)) {
      close(proc)
      proc = undefined
    }
  }
  if (starting.has(id) || (resume ? runs.get(id)?.status === 'running' : runs.has(id))) throw new HttpError(409, resume ? 'Esse agente ainda está respondendo' : 'Esse agente já existe')
  if (running().length + starting.size >= MAX_RUNNING) throw new HttpError(429, `Limite de ${MAX_RUNNING} agentes rodando ao mesmo tempo`)

  if (!proc) {
    const prompt = [
      `Seu nome neste escritório é ${JSON.stringify(name)}.`,
      role ? `Seu cargo é ${JSON.stringify(role)}: execute a tarefa como alguém nesse cargo.` : '',
    ].join(' ').trim()
    const identity = resume
      ? ['--resume', id]
      : [
          ...(from ? ['--resume', from, '--fork-session'] : []),
          '--session-id', id,
          `--name=${name}`,
          ...(from ? [] : [`--append-system-prompt=${prompt}`]),
        ]
    const args = ['--print', ...identity, ...(model ? ['--model', model] : []), '--permission-mode', 'auto', '--permission-prompts', 'none', '--input-format', 'stream-json', '--output-format', 'stream-json', '--include-partial-messages', '--verbose']
    starting.add(id)
    try {
      proc = await open(id, args, cwd, model)
    } finally {
      starting.delete(id)
    }
    processes.set(id, proc)
  }

  clearTimeout(proc.idleTimer)
  clearTimeout(proc.stampTimer)
  const run = Object.assign(newTurn(id, cwd), { onChange, onStream })
  Object.assign(proc, { run, onChange, onStream, stderr: '', stamp: null })
  runs.set(id, run)
  const text = spoken ? `${SPOKEN}\n\n${task}` : task
  proc.child.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } })}\n`)
  publish(run)
  return run
}

export function stopRun(id) {
  const run = runs.get(id)
  const proc = processes.get(id)
  if (!run || run.status !== 'running' || !proc) throw new HttpError(404, 'Esse agente não está rodando por aqui')
  run.stopped = true
  processes.delete(id)
  signal(proc.child, 'SIGTERM')
  run.killTimer = setTimeout(() => !exited(proc.child) && signal(proc.child, 'SIGKILL'), KILL_AFTER_MS)
}

export function releaseRun(id) {
  const proc = processes.get(id)
  if (proc && !proc.run) close(proc)
}

export function stopAll() {
  for (const proc of processes.values()) signal(proc.child, 'SIGTERM')
}
