import path from 'node:path'
import { HttpError } from './http.js'
import { isModel } from './models.js'
import { envelope, extractNotes } from './memory.js'

export const MAX_RESIDENT_TASK = 11000
const LOST_MS = 60e3
const ABSENT_MS = 600e3
const MAX_PAST = 20

const pair = ({ persona, machine, folder }) => JSON.stringify([persona, machine, folder])

export function createDuty({ memory, posts, personas, folders, launch, send, reopen, alive, connected, now = Date.now }) {
  const flying = new Set()
  const missing = new Map()
  let names = []

  const refresh = async () => (names = await personas())

  async function known(persona) {
    if (!(await refresh()).includes(persona)) throw new HttpError(404, 'Morador desconhecido')
  }

  function check(task) {
    if (typeof task !== 'string' || !task.trim()) throw new HttpError(400, 'Descreva a tarefa')
    if (task.length > MAX_RESIDENT_TASK) throw new HttpError(400, `Tarefa acima de ${MAX_RESIDENT_TASK} caracteres`)
  }

  function idle(post, busy = post?.status === 'running') {
    if (busy || (post && flying.has(pair(post)))) throw new HttpError(409, 'Esse morador ainda está trabalhando nessa conversa')
  }

  const carry = (persona, text) => `${envelope(persona, memory.list(persona))}\n\n${text}`

  function wrap(session, text) {
    const post = posts.bySession(session)
    if (!post) return { text, seen: '' }
    const seen = memory.stamp(post.persona)
    return { text: post.seen === seen ? text : carry(post.persona, text), seen }
  }

  function point(key, session) {
    const current = posts.get(...key)
    if (!current || current.session === session) return
    const past = [...(current.past || []), current.session].filter(id => id && id !== session).slice(-MAX_PAST)
    return posts.set({ ...current, session, ...(past.length && { past }) })
  }

  async function occupy(previous, reserved, work) {
    const { persona, machine, folder } = reserved
    const key = pair(reserved)
    flying.add(key)
    try {
      let reply
      try {
        await posts.set(reserved)
        reply = await work()
      } catch (error) {
        const current = posts.get(persona, machine, folder)
        if (error.status === 504 && current) await posts.set({ ...current, seen: previous?.seen || '' })
        else await (previous ? posts.set(previous) : posts.drop(persona, machine, folder))
        throw error
      }
      await point([persona, machine, folder], reply.id)
      reopen(reply.id, machine, { name: persona, ...(reply.folder && { folder: reply.folder }) }, reserved.updatedAt)
      return reply
    } finally {
      flying.delete(key)
    }
  }

  async function dispatch({ persona, machine, folder, task, model = '' }) {
    await known(persona)
    check(task)
    if (!isModel(model)) throw new HttpError(400, 'Modelo inválido')
    if (!connected(machine)) throw new HttpError(404, 'Máquina desconhecida ou desconectada')
    if (!folders(machine).includes(folder)) throw new HttpError(400, 'Pasta fora da raiz permitida ou inexistente')
    const previous = posts.get(persona, machine, folder)
    idle(previous || { persona, machine, folder }, previous?.status === 'running')
    const resumed = previous?.session ? wrap(previous.session, task) : null
    const reserved = { persona, machine, folder, session: previous?.session || '', status: 'running', unread: false, updatedAt: now(), seen: memory.stamp(persona), ...(previous?.past && { past: previous.past }) }
    let restarted = false
    const claim = session => point([persona, machine, folder], session)
    const start = async () => ({ id: await launch({ name: persona, role: '', machine, folder, task: carry(persona, task), model }, claim) })
    const reply = await occupy(previous, reserved, async () => {
      if (!resumed) return start()
      try {
        return await send(machine, { type: 'chat', id: previous.session, text: resumed.text, name: persona, model })
      } catch (error) {
        if (error.status !== 404 || !connected(machine)) throw error
        restarted = true
        return start()
      }
    })
    return { id: reply.id, restarted }
  }

  async function follow(session, text, deliver) {
    const post = posts.bySession(session)
    if (!post) throw new HttpError(404, 'Conversa não encontrada')
    check(text)
    idle(post)
    const wrapped = wrap(session, text)
    const { notice, ...rest } = post
    return occupy(post, { ...rest, status: 'running', unread: false, updatedAt: now(), seen: wrapped.seen }, () => deliver(wrapped.text))
  }

  async function finished(run) {
    const post = posts.bySession(run.id)
    if (post?.status !== 'running' || run.status === 'running' || !connected(post.machine)) return
    const { persona, machine, folder } = post
    const { notes } = extractNotes(run.output)
    await posts.set({ ...post, status: run.status === 'done' ? 'done' : 'failed', unread: true, updatedAt: now() })
    let notice = ''
    for (const text of notes) {
      try {
        await memory.add(persona, { text, machine, folder, by: 'agent' })
      } catch (error) {
        if (error.status === 409) notice = error.message
        else console.error(error.message)
      }
    }
    const current = posts.bySession(run.id)
    if (notice && current) await posts.set({ ...current, notice })
  }

  async function reap() {
    await refresh()
    const lost = new Map()
    for (const post of posts.list()) {
      if (post.status !== 'running' || flying.has(pair(post))) continue
      const absent = !connected(post.machine)
      if (absent || !alive(post.session)) lost.set(`${pair(post)}${post.updatedAt}${absent}`, { post, limit: absent ? ABSENT_MS : LOST_MS })
    }
    for (const key of missing.keys()) if (!lost.has(key)) missing.delete(key)
    let changed = false
    for (const [key, { post, limit }] of lost) {
      if (!missing.has(key)) missing.set(key, now())
      if (now() - missing.get(key) < limit) continue
      missing.delete(key)
      const current = posts.get(post.persona, post.machine, post.folder)
      if (current?.status !== 'running' || current.updatedAt !== post.updatedAt || flying.has(pair(post))) continue
      changed = true
      await posts.set({ ...current, status: 'failed', unread: true, updatedAt: now() })
    }
    return changed
  }

  async function visit(session, load, changed) {
    const read = async () => {
      if (await posts.markRead(session)) changed()
    }
    try {
      const result = await load()
      await read()
      return result
    } catch (error) {
      if (error.status === 404 && connected(posts.bySession(session)?.machine)) await read()
      throw error
    }
  }

  async function view(persona) {
    await known(persona)
    return { conversations: posts.list(persona), notes: memory.list(persona) }
  }

  async function reset(persona, machine, folder) {
    await known(persona)
    const post = posts.get(persona, machine, folder)
    idle(post || { persona, machine, folder }, post?.status === 'running' && connected(machine))
    if (post) await posts.drop(persona, machine, folder)
    return post
  }

  async function amend({ persona, action, noteId, text }) {
    await known(persona)
    if (action === 'add') await memory.add(persona, { text, by: 'user' })
    else if (action === 'edit') await memory.edit(persona, noteId, text)
    else if (action === 'remove') await memory.remove(persona, noteId)
    else throw new HttpError(400, 'Ação inválida')
    return memory.list(persona)
  }

  function seat(persona, agents) {
    const list = posts.list(persona).filter(post => post.session)
    const latest = post => agents.find(item => item.id === post.session)?.updatedAt ?? post.updatedAt
    const post = list.filter(item => item.status === 'running').sort((a, b) => latest(b) - latest(a))[0] || list.find(item => item.unread)
    if (!post) return []
    const running = post.status === 'running'
    const agent = agents.find(item => item.id === post.session) || {
      id: post.session,
      parent: null,
      role: 'sessão',
      project: path.basename(post.folder),
      model: '—',
      updatedAt: post.updatedAt,
      recent: [],
      machine: post.machine,
      chosenModel: '',
    }
    const state = running
      ? { activity: agent.activity || 'thinking', detail: agent.detail || '' }
      : { activity: 'waiting', detail: post.status === 'done' ? 'terminei' : 'falhou', updatedAt: post.updatedAt }
    return [{ ...agent, ...state, name: persona, resident: persona }]
  }

  function compose(agents) {
    const sessions = new Set(posts.list().filter(post => names.includes(post.persona)).flatMap(post => [post.session, ...(post.past || [])]))
    return [...agents.filter(agent => !sessions.has(agent.id)), ...names.flatMap(persona => seat(persona, agents))].sort((a, b) => a.id.localeCompare(b.id))
  }

  return { dispatch, follow, wrap, finished, read: session => posts.markRead(session), visit, reset, reap, view, amend, compose }
}
