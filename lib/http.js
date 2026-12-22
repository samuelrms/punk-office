import { randomBytes, timingSafeEqual } from 'node:crypto'

const MAX_BODY = 64 * 1024
const MAX_COLLECT = 8 * 1024 * 1024
const TOKEN = randomBytes(32).toString('hex')

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

export const sameOrigin = req => [`http://${req.headers.host}`, `https://${req.headers.host}`].includes(req.headers.origin)

export function issueToken(req) {
  const site = req.headers['sec-fetch-site']
  if (req.headers.origin && !sameOrigin(req)) throw new HttpError(403, 'Origem recusada')
  if (site && site !== 'same-origin') throw new HttpError(403, 'Origem recusada')
  return TOKEN
}

export function requireToken(req) {
  const given = Buffer.from(String(req.headers['x-office-token'] || ''))
  const expected = Buffer.from(TOKEN)
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new HttpError(403, 'Token inválido')
}

export async function readJson(req, limit) {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
  if (type !== 'application/json') throw new HttpError(415, 'Envie application/json')
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size <= limit) chunks.push(chunk)
    else if (size > limit * 16) break
  }
  if (size > limit) throw new HttpError(413, 'Corpo grande demais')
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (body && typeof body === 'object' && !Array.isArray(body)) return body
  } catch {}
  throw new HttpError(400, 'JSON inválido')
}

export async function readMutation(req) {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST')
  if (!sameOrigin(req)) throw new HttpError(403, 'Origem recusada')
  requireToken(req)
  return readJson(req, MAX_BODY)
}

export async function readCollect(req) {
  if (req.method !== 'POST') throw new HttpError(405, 'Use POST')
  if (req.headers.origin !== undefined) throw new HttpError(403, 'Origem recusada')
  if (req.headers['x-office-collector'] !== '1') throw new HttpError(403, 'Coletor não identificado')
  return readJson(req, MAX_COLLECT)
}
