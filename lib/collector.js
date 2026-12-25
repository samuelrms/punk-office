import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { snapshot } from './transcripts.js'
import { clean } from './overrides.js'
import { runs, listFolders, startRun, stopRun, releaseRun, resolveSession, MAX_TASK, ROOT } from './runner.js'
import { findSession, originalCwd, history as readHistory, historyEntry, remember, launchedHere } from './chat.js'
import { createRegistry, imageBlocks, pathsIn, resolveImage, readImage, sniff, MAX_IMAGE } from './images.js'
import { HttpError } from './http.js'
import { MODELS } from './models.js'

const MAX_OUTPUT = 256 * 1024
const MAX_PICTURES = 12

export const windowMs = () => Number(process.env.WINDOW_HOURS || 3) * 3600e3

export function createCollector({ allowRun, onChange = () => {}, onStream = () => {}, onReply = () => {} }) {
  const machine = clean(process.env.MACHINE || os.hostname()) || 'local'
  const delivered = new Set()
  const refused = new Map()
  const replies = []
  const bulky = []
  const registry = createRegistry()

  async function report() {
    const limit = windowMs()
    const agents = await snapshot(limit)
    const folders = allowRun ? await listFolders() : []
    const now = Date.now()
    for (const run of runs.values()) {
      if (run.status === 'running' || now - run.endedAt <= limit) continue
      runs.delete(run.id)
      delivered.delete(run.id)
    }
    const pending = [...runs.values(), ...refused.values()]
      .filter(run => run.status === 'running' || !delivered.has(run.id))
      .map(({ id, status, output }) => ({ id, status, output: output.slice(-MAX_OUTPUT) }))
    return { machine, agents, folders, canRun: allowRun, models: MODELS, images: true, runs: pending, replies: replies.splice(0) }
  }

  function acknowledge(payload) {
    for (const run of payload.runs) {
      if (run.status === 'running') continue
      if (!refused.delete(run.id)) delivered.add(run.id)
    }
  }

  const forget = () => delivered.clear()

  async function start(command) {
    if (!allowRun) throw new Error('Esta máquina não permite rodar agentes (ALLOW_RUN desligado)')
    const { id, folder, task } = command
    await startRun({ id, name: clean(command.name), role: clean(command.role), folder, task, model: command.model }, onChange, onStream)
    await remember(id)
  }

  async function inspect(id) {
    const session = await findSession(id)
    const run = runs.get(id)
    if (!session && !run) throw new HttpError(404, 'Conversa não encontrada nesta máquina')
    const pending = run?.status === 'running'
    const resume = Boolean(run) || (await launchedHere(id))
    const cwd = run?.cwd || (session && (await originalCwd(session.file)))
    let blocked = ''
    if (session?.parent) blocked = 'Subagentes não recebem mensagens'
    else if (!allowRun) blocked = 'Esta máquina não permite rodar agentes (ALLOW_RUN desligado)'
    else if (!(await resolveSession(cwd))) blocked = 'A pasta dessa sessão está fora da raiz permitida'
    const mode = blocked ? 'none' : resume ? 'resume' : 'fork'
    const error = blocked || (run?.status === 'failed' ? run.output.slice(0, 500) : '')
    return { session, cwd, mode, canSend: !blocked && !pending, pending, ...(error && { error }) }
  }

  async function illustrate(id, message, cwd) {
    const sources = [...message.images]
    if (message.role === 'assistant') {
      for (const raw of pathsIn(message.text)) {
        const file = await resolveImage(raw, cwd, ROOT)
        if (file && !sources.some(source => source.file === file)) sources.push({ file, name: path.basename(file) })
      }
    }
    const images = sources.slice(-MAX_PICTURES).map(source => ({ ref: registry.register(id, source), name: source.name }))
    return { ...message, images }
  }

  async function image(id, ref) {
    const source = registry.lookup(id, ref)
    const session = source && (await findSession(id))
    if (!session) throw new HttpError(404, 'Imagem não encontrada')
    let data = null
    if (source.file) {
      const cwd = runs.get(id)?.cwd || (await originalCwd(session.file))
      const file = await resolveImage(source.file, cwd, ROOT)
      if (file) data = await readImage(file).catch(() => null)
    } else {
      const block = imageBlocks((await historyEntry(session.file, source.entry)) || {})[source.index]
      if (block && block.data.length <= Math.ceil(MAX_IMAGE / 3) * 4) data = Buffer.from(block.data, 'base64')
    }
    const type = data && data.length <= MAX_IMAGE && sniff(data)
    if (!type) throw new HttpError(404, 'Imagem indisponível')
    return { type, data: data.toString('base64') }
  }

  async function history(id) {
    const { session, cwd, mode, canSend, pending, error } = await inspect(id)
    const stored = session ? await readHistory(session.file) : []
    const messages = await Promise.all(stored.map(message => illustrate(id, message, cwd)))
    return { messages, canSend, mode, pending, ...(error && { error }) }
  }

  async function chat({ id, text, name, model, spoken }) {
    if (typeof text !== 'string' || !text.trim()) throw new HttpError(400, 'Escreva a mensagem')
    if (text.length > MAX_TASK) throw new HttpError(400, `Mensagem acima de ${MAX_TASK} caracteres`)
    const { session, cwd, mode, pending, error } = await inspect(id)
    if (!session && !pending) throw new HttpError(404, 'Conversa não encontrada nesta máquina')
    if (mode === 'none') throw new HttpError(403, error)
    if (pending) throw new HttpError(409, 'Esse agente ainda está respondendo')
    const resume = mode === 'resume'
    const target = resume ? id : randomUUID()
    const title = resume ? '' : `${clean(name).slice(0, 53) || id.slice(0, 8)} (chat)`
    await startRun({ id: target, name: title, task: text, session: cwd, resume, from: resume ? undefined : id, model, spoken: spoken === true }, onChange, onStream)
    delivered.delete(target)
    await remember(target)
    return { id: target, name: title, folder: runs.get(target)?.cwd || cwd }
  }

  async function answer(command) {
    const { reqId } = command
    try {
      if (command.type === 'image') bulky.push({ reqId, result: await image(command.id, command.ref) })
      else replies.push({ reqId, result: command.type === 'history' ? await history(command.id) : await chat(command) })
    } catch (error) {
      console.error(error.message)
      replies.push({ reqId, status: error.status || 500, error: error.status ? error.message : 'Erro na máquina do agente' })
    }
    onReply()
  }

  async function handle(commands) {
    for (const command of Array.isArray(commands) ? commands : []) {
      try {
        if (command?.type === 'run') await start(command)
        if (command?.type === 'stop') stopRun(command.id)
        if (command?.type === 'release') releaseRun(command.id)
        if (['history', 'chat', 'image'].includes(command?.type)) await answer(command)
      } catch (error) {
        console.error(error.message)
        if (command.type === 'run' && typeof command.id === 'string' && !runs.has(command.id)) {
          refused.set(command.id, { id: command.id, status: 'failed', output: error.message })
        }
      }
    }
  }

  const takeReplies = () => replies.splice(0)
  const returnReplies = items => replies.unshift(...items)
  const takeBulky = () => bulky.shift()

  return { machine, allowRun, report, acknowledge, forget, handle, start, stop: stopRun, release: releaseRun, history, image, chat, takeReplies, returnReplies, takeBulky }
}
