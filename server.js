import http from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openOverrides, clean } from './lib/overrides.js'
import { openRemoved } from './lib/removed.js'
import { readResidents } from './lib/residents.js'
import { isModel } from './lib/models.js'
import { HttpError, send, issueToken, requireToken, readMutation, readCollect } from './lib/http.js'
import { MAX_RUNNING, MAX_TASK, stopAll } from './lib/runner.js'
import { createCollector, windowMs } from './lib/collector.js'
import { createHub, conversation, picture, AGENT_ID, IMAGE_REF } from './lib/hub.js'
import { isJoin, serveJoin } from './lib/join.js'
import { openAuth } from './lib/auth.js'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 4545)
const HOST = process.env.HOST || '127.0.0.1'
const DATA_DIR = path.resolve(process.env.DATA_DIR || ROOT)
const EMBEDDED = process.env.EMBEDDED !== '0'
const RESIDENTS_FILE = path.resolve(process.env.RESIDENTS_FILE || path.join(DATA_DIR, 'residents.json'))

const withPort = host => (host.includes(':') && !host.startsWith('[') ? `[${host}]` : host) + `:${PORT}`
const ALLOWED = new Set(['localhost', '127.0.0.1', ...(['0.0.0.0', '::'].includes(HOST) ? [] : [HOST])].map(host => withPort(host).toLowerCase()))
for (const entry of (process.env.ALLOWED_HOSTS || '').split(',').map(item => item.trim().toLowerCase()).filter(Boolean)) {
  ALLOWED.add(entry)
  ALLOWED.add(`${entry}:${PORT}`)
}

await fs.mkdir(DATA_DIR, { recursive: true })
const auth = await openAuth({ dataDir: DATA_DIR, publicDir: path.join(ROOT, 'public'), isPublic: isJoin })
const overrides = await openOverrides(path.join(DATA_DIR, 'overrides.json'))
const removed = await openRemoved(path.join(DATA_DIR, 'removed.json'))
const hub = createHub({ overrides, removed, windowMs: windowMs() })
const collector = EMBEDDED ? createCollector({ allowRun: process.env.ALLOW_RUN !== '0', onChange: () => refresh(), onStream: (id, event) => hub.stream(id, event) }) : null

const clients = new Set()
let latest = '[]'

function publish() {
  latest = JSON.stringify(hub.agents())
  for (const client of clients) client.write(`data: ${latest}\n\n`)
}

async function refresh() {
  try {
    if (collector) {
      const payload = await collector.report()
      hub.ingest(payload, true)
      collector.acknowledge(payload)
    }
    publish()
  } catch (error) {
    console.error(error.message)
  }
}

async function tick() {
  await refresh()
  setTimeout(tick, 1500)
}

async function launch(body) {
  const run = hub.create(body, collector?.machine)
  if (run.local) {
    run.deliveredAt = Date.now()
    try {
      await collector.start(run)
    } catch (error) {
      hub.discard(run.id)
      throw error
    }
    delete run.task
  }
  await overrides.set(run.id, { name: run.name, role: run.role, model: run.model })
  return run.id
}

const histories = new Map()

function history(id) {
  const { machine, local } = hub.locate(id)
  if (local) return collector.history(id).then(conversation)
  const key = `${machine}\n${id}`
  if (!histories.has(key)) histories.set(key, hub.ask(machine, { type: 'history', id }).then(conversation).finally(() => histories.delete(key)))
  return histories.get(key)
}

async function say({ id, text, spoken }) {
  if (typeof id !== 'string' || !AGENT_ID.test(id)) throw new HttpError(404, 'Agente desconhecido')
  if (typeof text !== 'string' || !text.trim()) throw new HttpError(400, 'Escreva a mensagem')
  if (text.length > MAX_TASK) throw new HttpError(400, `Mensagem acima de ${MAX_TASK} caracteres`)
  const { agent, machine, local } = hub.locate(id)
  const model = overrides.get(id)?.model || ''
  hub.requireModel(machine, model)
  const command = { type: 'chat', id, text, name: agent?.name || id.slice(0, 8), ...(model && { model }), ...(spoken === true && { spoken }) }
  const reply = local ? await collector.chat(command) : await hub.ask(machine, command)
  if (typeof reply?.id !== 'string' || !AGENT_ID.test(reply.id)) throw new HttpError(502, 'Resposta inválida da máquina')
  if (local) await refresh()
  const custom = overrides.get(id)
  const fork = reply.id !== id
  const name = fork ? clean(reply.name) : agent?.name || ''
  const role = custom?.role || (agent && !['sessão', 'subagente'].includes(agent.role) ? agent.role : '')
  const folder = typeof reply.folder === 'string' ? reply.folder.slice(0, 1024) : ''
  hub.adopt(reply.id, machine, { name, role, ...(folder && { folder }) })
  if (fork) await overrides.set(reply.id, { name, role, model })
  publish()
  return reply.id
}

async function api(req, res, url) {
  const { pathname } = url
  if (pathname === '/api/collect') return send(res, 200, hub.collect(await readCollect(req)))
  if (pathname === '/api/collect/wait') return send(res, 200, await hub.wait(await readCollect(req), res))
  if (pathname === '/api/collect/push') return send(res, 200, hub.push(await readCollect(req)))
  if (pathname === '/api/stream' && req.method === 'GET') {
    requireToken(req)
    const id = url.searchParams.get('id')
    if (!id || !AGENT_ID.test(id)) throw new HttpError(404, 'Agente desconhecido')
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
    res.write(': ok\n\n')
    const unsubscribe = hub.subscribe(id, state => res.write(`data: ${JSON.stringify(state)}\n\n`))
    const beat = setInterval(() => res.write(': ok\n\n'), 20e3)
    res.on('close', () => {
      clearInterval(beat)
      unsubscribe()
    })
    return
  }
  if (pathname === '/api/residents' && req.method === 'GET') {
    issueToken(req)
    return send(res, 200, await readResidents(RESIDENTS_FILE))
  }
  if (pathname === '/api/session' && req.method === 'GET') {
    const token = issueToken(req)
    return send(res, 200, { token, maxRunning: MAX_RUNNING, machines: hub.machines() })
  }
  if (pathname === '/api/run' && req.method === 'GET') {
    requireToken(req)
    return send(res, 200, { run: hub.run(url.searchParams.get('id')) })
  }
  if (pathname === '/api/chat' && req.method === 'GET') {
    requireToken(req)
    const id = url.searchParams.get('id')
    if (!id || !AGENT_ID.test(id)) throw new HttpError(404, 'Agente desconhecido')
    return send(res, 200, await history(id))
  }
  if (pathname === '/api/chat') return send(res, 200, { id: await say(await readMutation(req)) })
  if (pathname === '/api/image' && req.method === 'GET') {
    requireToken(req)
    const id = url.searchParams.get('id')
    const ref = url.searchParams.get('ref')
    if (!id || !AGENT_ID.test(id) || !ref || !IMAGE_REF.test(ref)) throw new HttpError(404, 'Imagem não encontrada')
    const { machine, local } = hub.locate(id)
    if (!local && !hub.showsImages(machine)) throw new HttpError(409, `Reinicie o coletor de ${machine} para ver imagens`)
    const { type, data } = picture(local ? await collector.image(id, ref) : await hub.ask(machine, { type: 'image', id, ref }))
    res.writeHead(200, { 'content-type': type, 'content-length': data.length, 'cache-control': 'no-store', 'content-disposition': 'inline', 'content-security-policy': "default-src 'none'; sandbox" })
    return res.end(data)
  }
  if (pathname === '/api/rename') {
    const { id, name, role } = await readMutation(req)
    if (typeof id !== 'string' || !AGENT_ID.test(id) || !(overrides.has(id) || hub.knows(id))) throw new HttpError(404, 'Agente desconhecido')
    await overrides.set(id, { name, role })
    publish()
    return send(res, 200, { ok: true })
  }
  if (pathname === '/api/model') {
    const { id, model } = await readMutation(req)
    if (typeof id !== 'string' || !AGENT_ID.test(id) || !(overrides.has(id) || hub.knows(id))) throw new HttpError(404, 'Agente desconhecido')
    if (!isModel(model)) throw new HttpError(400, 'Modelo inválido')
    if (model) hub.requireModel(hub.locate(id).machine, model)
    await overrides.set(id, { model })
    publish()
    return send(res, 200, { ok: true })
  }
  if (pathname === '/api/remove') {
    const { ids, idleOnly } = await readMutation(req)
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !ids.every(id => typeof id === 'string' && AGENT_ID.test(id))) throw new HttpError(400, 'Informe os agentes')
    const result = hub.remove(ids, idleOnly === true)
    if (!result.ids.length && idleOnly !== true) throw new HttpError(404, 'Agente desconhecido')
    for (const run of result.stopped) {
      if (run.local && run.status === 'running') collector.stop(run.id)
    }
    for (const id of result.ids) collector?.release(id)
    await removed.save()
    publish()
    return send(res, 200, { ids: result.ids })
  }
  if (pathname === '/api/agents') {
    const id = await launch(await readMutation(req))
    await refresh()
    return send(res, 201, { id })
  }
  if (pathname === '/api/stop') {
    const { id } = await readMutation(req)
    const run = hub.stop(id)
    if (run.local && run.status === 'running') collector.stop(id)
    publish()
    return send(res, 200, { ok: true })
  }
  throw new HttpError(404, 'Rota inexistente')
}

for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(name, () => {
    stopAll()
    process.kill(process.pid, name)
    setTimeout(() => process.exit(0), 200)
  })
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }
const VENDOR = {
  '/vendor/marked.js': 'node_modules/marked/lib/marked.esm.js',
  '/vendor/purify.js': 'node_modules/dompurify/dist/purify.es.mjs',
  '/vendor/mermaid.js': 'node_modules/mermaid/dist/mermaid.min.js',
}

http
  .createServer(async (req, res) => {
    const host = req.headers.host
    if (!host || !ALLOWED.has(host.toLowerCase())) return res.writeHead(403).end()
    res.setHeader('x-content-type-options', 'nosniff')
    res.setHeader('x-frame-options', 'DENY')
    res.setHeader('content-security-policy', "frame-ancestors 'none'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'")
    res.setHeader('cross-origin-resource-policy', 'same-origin')
    if (!URL.canParse(req.url, 'http://localhost')) return res.writeHead(400).end()
    const url = new URL(req.url, 'http://localhost')
    const { pathname } = url
    if (await auth.guard(req, res, url)) return
    if (pathname.startsWith('/api/')) {
      try {
        await api(req, res, url)
      } catch (error) {
        if (!(error instanceof HttpError)) console.error(error.message)
        if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : 'Erro interno' })
      }
      return
    }
    if (isJoin(pathname)) return serveJoin(req, res, pathname)
    if (pathname === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
      res.write(`data: ${latest}\n\n`)
      clients.add(res)
      req.on('close', () => clients.delete(res))
      return
    }
    const vendor = pathname.startsWith('/vendor/three/')
    const base = path.join(ROOT, vendor ? 'node_modules/three' : 'public')
    const relative = vendor ? pathname.slice('/vendor/three/'.length) : pathname.slice(1) || 'index.html'
    const library = Object.hasOwn(VENDOR, pathname) ? path.join(ROOT, VENDOR[pathname]) : null
    const file = library || path.join(base, relative)
    if (!library && !file.startsWith(base + path.sep)) return res.writeHead(403).end()
    try {
      const body = await fs.readFile(file)
      res.writeHead(200, { 'content-type': library ? 'text/javascript' : TYPES[path.extname(file)] || 'application/octet-stream' }).end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  .listen(PORT, HOST, () => {
    console.log(`Escritório em http://${['127.0.0.1', '0.0.0.0', '::'].includes(HOST) ? `localhost:${PORT}` : withPort(HOST)}`)
    tick()
  })
