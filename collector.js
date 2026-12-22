import { createCollector } from './lib/collector.js'
import { stopAll } from './lib/runner.js'

const INTERVAL_MS = 1500
const BUSY_MS = 100
const TIMEOUT_MS = 10e3
const WAIT_TIMEOUT_MS = 40e3
const RETRY_MS = 2000
const PUSH_GAP_MS = 60

if (!process.env.HUB || !URL.canParse(process.env.HUB)) {
  console.error('Defina HUB com o endereço do hub, por exemplo HUB=http://my-hub:4545')
  process.exit(1)
}

const endpoint = new URL('/api/collect', process.env.HUB)
const key = process.env.OFFICE_KEY?.trim()
delete process.env.OFFICE_KEY
const authorization = key ? { authorization: `Bearer ${key}` } : {}
const REFUSED_MS = 60e3
const refused = status => status === 401 || status === 429
const streams = new Map()
const collector = createCollector({
  allowRun: process.env.ALLOW_RUN === '1',
  onChange: () => wake(),
  onReply: () => push(),
  onStream: (id, event) => {
    streams.set(id, { id, ...event })
    push()
  },
})
let state = ''
let sleeping = null
let early = false
let pushing = false
let instant = true

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

function announce(next) {
  if (next !== state) console.log(next)
  state = next
}

async function post(path, body, timeout = TIMEOUT_MS) {
  const response = await fetch(new URL(path, endpoint), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-office-collector': '1', ...authorization },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || `resposta ${response.status}`), { status: response.status })
  return data
}

const run = commands => {
  for (const command of Array.isArray(commands) ? commands : []) collector.handle([command])
}

async function push() {
  if (pushing || !instant) return
  pushing = true
  let replies = []
  try {
    for (;;) {
      replies = collector.takeReplies()
      const events = [...streams.values()]
      streams.clear()
      const large = collector.takeBulky()
      if (large) await post('/api/collect/push', { machine: collector.machine, replies: [large], events: [] })
      if (!replies.length && !events.length) {
        if (large) continue
        break
      }
      await post('/api/collect/push', { machine: collector.machine, replies, events })
      await delay(PUSH_GAP_MS)
    }
  } catch (error) {
    collector.returnReplies(replies)
    if (error.status === 404) instant = false
  }
  pushing = false
}

async function listen() {
  while (instant) {
    try {
      const data = await post('/api/collect/wait', { machine: collector.machine }, WAIT_TIMEOUT_MS)
      run(data.commands)
    } catch (error) {
      if (error.status === 404) instant = false
      else await delay(refused(error.status) ? REFUSED_MS : RETRY_MS)
    }
  }
}

async function exchange() {
  const payload = await collector.report()
  try {
    const data = await post('/api/collect', payload)
    collector.acknowledge(payload)
    run(data.commands)
    return data.commands?.length > 0
  } catch (error) {
    collector.returnReplies(payload.replies)
    throw error
  }
}

function wake() {
  if (sleeping) sleeping()
  else early = true
}

async function loop() {
  for (;;) {
    let busy = false
    let pause = 0
    try {
      busy = await exchange()
      announce(`Conectado a ${endpoint.origin} como ${collector.machine}`)
    } catch (error) {
      collector.forget()
      instant = true
      if (refused(error.status)) pause = REFUSED_MS
      announce(`Sem conexão com ${endpoint.origin}: ${error.cause?.code || error.message}`)
    }
    if (pause) await delay(pause)
    else if (!early) {
      await new Promise(resolve => {
        const timer = setTimeout(resolve, busy ? BUSY_MS : INTERVAL_MS)
        sleeping = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    }
    sleeping = null
    early = false
  }
}

for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.once(name, () => {
    stopAll()
    process.kill(process.pid, name)
    setTimeout(() => process.exit(0), 200)
  })
}

console.log(`Coletor ${collector.machine} (${collector.allowRun ? 'pode rodar agentes' : 'somente leitura'})`)
loop()
listen()
