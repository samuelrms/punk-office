import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const PREFIX = '/entrar/'
const DEPLOY = [
  'deploy/common.sh',
  'deploy/linux/install.sh',
  'deploy/linux/uninstall.sh',
  'deploy/linux/punk-office-collector.service',
  'deploy/macos/install.sh',
  'deploy/macos/uninstall.sh',
  'deploy/macos/com.punk-office.collector.plist',
]
const IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g
const MODULE = /^lib\/[\w-]+\.js$/

const read = file => fs.readFile(path.join(ROOT, file), 'utf8')
const quote = value => `'${value.replaceAll("'", `'\\''`)}'`

async function allowed() {
  const modules = new Set(['collector.js'])
  for (const file of modules) {
    for (const [, target] of (await read(file)).matchAll(IMPORT)) {
      const next = path.posix.join(path.posix.dirname(file), target)
      if (MODULE.test(next)) modules.add(next)
    }
  }
  return ['package.json', ...modules, ...DEPLOY]
}

function reply(res, status, body = '') {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }).end(body)
}

export const isJoin = pathname => pathname === '/entrar' || pathname.startsWith(PREFIX)

export async function serveJoin(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply(res, 405)
  try {
    const files = await allowed()
    const file = pathname.slice(PREFIX.length)
    if (file) return files.includes(file) ? reply(res, 200, await read(file)) : reply(res, 404)
    const scheme = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'
    const values = { __HUB__: quote(`${scheme}://${req.headers.host}`), __FILES__: quote(files.join(' ')) }
    const script = (await read('lib/join.sh')).replace(/__HUB__|__FILES__/g, key => values[key])
    reply(res, 200, script)
  } catch (error) {
    console.error(error.message)
    if (!res.headersSent) reply(res, 500)
  }
}
