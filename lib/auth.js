import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { HttpError, send, sameOrigin, readJson } from './http.js'

const WINDOW_MS = 5 * 60e3
const MAX_FAILURES = 20
const MAX_CLIENTS = 5000
const MAX_LOGIN_BODY = 4096
const MAX_AGE = 180 * 24 * 3600
const VALID_KEY = /^[!-~]{8,256}$/
const LOCAL_PROXY = /^(::1$|(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.))/
const PAGES = { '/login': ['login.html', 'text/html'], '/login.js': ['login.js', 'text/javascript'] }
const ICONS = new Set(['/favicon.svg', '/apple-touch-icon.png'])
const WRONG = 'Chave de acesso ausente ou incorreta (defina OFFICE_KEY)'
const BLOCKED = 'Muitas tentativas com a chave errada; aguarde alguns minutos'

const digest = value => createHash('sha256').update(value).digest()
const same = (given, expected) => timingSafeEqual(digest(given), digest(expected))

async function loadKey(dataDir) {
  const file = path.join(dataDir, 'office.key')
  const given = process.env.OFFICE_KEY?.trim()
  if (given) {
    if (!VALID_KEY.test(given)) throw new Error('OFFICE_KEY precisa ter de 8 a 256 caracteres ASCII, sem espaços')
    console.log('Proteção de acesso ligada com a chave de OFFICE_KEY')
    return given
  }
  const created = randomBytes(24).toString('base64url')
  try {
    await fs.writeFile(file, `${created}\n`, { flag: 'wx', mode: 0o600 })
    console.log(`Chave de acesso gerada: ${created}\nEla não será mostrada de novo. Para ler: cat "${file}" (no Docker: docker compose exec hub cat ${file})`)
    return created
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const stored = (await fs.readFile(file, 'utf8')).trim()
  if (!VALID_KEY.test(stored)) throw new Error(`Chave inválida em ${file}; apague o arquivo para gerar outra`)
  await fs.chmod(file, 0o600)
  console.log(`Proteção de acesso ligada; a chave está em ${file}`)
  return stored
}

export async function openAuth({ dataDir, publicDir, isPublic }) {
  const enabled = process.env.OFFICE_AUTH?.trim().toLowerCase() !== 'off'
  const key = enabled ? await loadKey(dataDir) : ''
  delete process.env.OFFICE_KEY
  if (!enabled) console.log('Proteção de acesso DESLIGADA (OFFICE_AUTH=off): quem alcançar o hub tem acesso total')
  const session = enabled ? createHmac('sha256', key).update('office-session').digest('base64url') : ''
  const failures = new Map()

  const secure = req => req.headers['x-forwarded-proto'] === 'https' || Boolean(req.socket.encrypted)
  const cookieName = req => (secure(req) ? 'office_session_tls' : 'office_session')

  function client(req) {
    const address = req.socket.remoteAddress || ''
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()
    return LOCAL_PROXY.test(address) && forwarded ? forwarded : address
  }

  function blocked(req) {
    const entry = failures.get(client(req))
    return Boolean(entry) && entry.count >= MAX_FAILURES && Date.now() < entry.until
  }

  function fail(req) {
    const now = Date.now()
    const id = client(req)
    let entry = failures.get(id)
    if (!entry || now >= entry.until) {
      if (failures.size >= MAX_CLIENTS) failures.delete(failures.keys().next().value)
      entry = { count: 0, until: now + WINDOW_MS }
      failures.set(id, entry)
    }
    entry.count++
  }

  const bearer = req => /^Bearer +(\S+)$/i.exec(req.headers.authorization || '')?.[1]

  function cookie(req) {
    const prefix = `${cookieName(req)}=`
    return String(req.headers.cookie || '')
      .split(';')
      .map(part => part.trim())
      .find(part => part.startsWith(prefix))
      ?.slice(prefix.length)
  }

  function check(req, given, expected) {
    if (!given) return 401
    if (blocked(req)) return 429
    if (same(given, expected)) return 0
    fail(req)
    return 401
  }

  function refuse(res, status) {
    send(res, status, { error: status === 429 ? BLOCKED : WRONG })
  }

  async function login(req, res) {
    try {
      if (!sameOrigin(req)) throw new HttpError(403, 'Origem recusada')
      if (blocked(req)) throw new HttpError(429, BLOCKED)
      const body = await readJson(req, MAX_LOGIN_BODY)
      const status = check(req, typeof body.key === 'string' ? body.key.trim() : '', key)
      if (status) return refuse(res, status)
      failures.delete(client(req))
      res.setHeader('set-cookie', `${cookieName(req)}=${session}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${MAX_AGE}${secure(req) ? '; Secure' : ''}`)
      send(res, 200, { ok: true })
    } catch (error) {
      if (!(error instanceof HttpError)) console.error(error.message)
      if (!res.headersSent) send(res, error.status || 500, { error: error.status ? error.message : 'Erro interno' })
    }
  }

  async function page(res, [file, type]) {
    const body = await fs.readFile(path.join(publicDir, file))
    res.writeHead(200, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }).end(body)
  }

  async function guard(req, res, { pathname }) {
    if (ICONS.has(pathname)) return false
    const reply = (status, headers = {}, body = '') => {
      res.writeHead(status, { 'cache-control': 'no-store', ...headers }).end(body)
      return true
    }
    if (pathname === '/healthz') return reply(200, { 'content-type': 'text/plain' }, 'ok')
    if (!enabled) {
      if (pathname === '/auth') return reply(204)
      return Object.hasOwn(PAGES, pathname) ? reply(303, { location: '/' }) : false
    }
    if (isPublic(pathname)) return false
    if (Object.hasOwn(PAGES, pathname)) {
      await page(res, PAGES[pathname])
      return true
    }
    if (pathname === '/auth') {
      if (req.method === 'POST') {
        await login(req, res)
        return true
      }
      const status = bearer(req) ? check(req, bearer(req), key) : check(req, cookie(req), session)
      if (!status) return reply(204)
      refuse(res, status)
      return true
    }
    const status = pathname.startsWith('/api/collect') ? check(req, bearer(req), key) : check(req, cookie(req), session)
    if (!status) return false
    if (status === 401 && (pathname === '/' || pathname === '/index.html')) return reply(303, { location: '/login' })
    refuse(res, status)
    return true
  }

  return { enabled, guard }
}
