import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'dist-demo')
const DOMAIN = 'punkoffice.samuelramos.dev'
const REPOSITORY = 'https://github.com/samuelrms/punk-office'
const SERVER_ONLY = new Set(['login.html', 'login.js'])
const THREE = path.join(ROOT, 'node_modules/three')
const VENDOR = {
  'marked.js': 'node_modules/marked/lib/marked.esm.js',
  'purify.js': 'node_modules/dompurify/dist/purify.es.mjs',
  'mermaid.js': 'node_modules/mermaid/dist/mermaid.min.js',
}

async function copy(from, to) {
  await fs.mkdir(path.dirname(to), { recursive: true })
  await fs.copyFile(from, to)
}

async function addons() {
  const found = new Set()
  for (const name of await fs.readdir(path.join(ROOT, 'public'))) {
    if (!name.endsWith('.js')) continue
    const source = await fs.readFile(path.join(ROOT, 'public', name), 'utf8')
    for (const [, addon] of source.matchAll(/['"]three\/addons\/([^'"]+)['"]/g)) found.add(`examples/jsm/${addon}`)
  }
  return found
}

async function copyThree() {
  const queue = ['build/three.module.js', ...await addons()]
  const seen = new Set()
  while (queue.length) {
    const file = queue.pop()
    if (seen.has(file)) continue
    seen.add(file)
    await copy(path.join(THREE, file), path.join(OUT, 'vendor/three', file))
    const source = await fs.readFile(path.join(THREE, file), 'utf8')
    for (const [, relative] of source.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]/gm)) queue.push(path.posix.join(path.posix.dirname(file), relative))
  }
}

function replace(html, anchor, text) {
  if (!html.includes(anchor)) throw new Error(`public/index.html no longer contains ${anchor}`)
  return html.replace(anchor, () => text)
}

async function page() {
  const file = path.join(OUT, 'index.html')
  let html = await fs.readFile(file, 'utf8')
  html = replace(html, '<meta charset="utf-8">', [
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'">`,
    '<link rel="icon" href="data:,">',
    '<link rel="stylesheet" href="/demo/demo.css">',
    '<script src="/demo/demo.js"></script>',
  ].join('\n'))
  html = replace(html, '<title>Escritório</title>', '<title>punk-office · demo</title>')
  html = replace(html, '>conectando…<', '>● demo<')
  html = replace(html, '</body>', [
    '<aside class="demo-banner" aria-label="Demonstração">',
    '<strong>DEMO</strong>',
    '<span>Máquinas e agentes inventados, sem servidor.</span>',
    '<button type="button" class="demo-live">Entrar na sala ao vivo</button>',
    `<a href="${REPOSITORY}" target="_blank" rel="noopener noreferrer">GitHub</a>`,
    '</aside>',
    '</body>',
  ].join('\n'))
  await fs.writeFile(file, html)
}

await fs.rm(OUT, { recursive: true, force: true })
await fs.cp(path.join(ROOT, 'public'), OUT, { recursive: true, filter: source => !SERVER_ONLY.has(path.basename(source)) && !path.basename(source).startsWith('.') })
await fs.cp(path.join(ROOT, 'demo'), path.join(OUT, 'demo'), { recursive: true, filter: source => !path.basename(source).startsWith('.') })
for (const [name, from] of Object.entries(VENDOR)) await copy(path.join(ROOT, from), path.join(OUT, 'vendor', name))
await copyThree()
await page()
await fs.writeFile(path.join(OUT, 'CNAME'), `${DOMAIN}\n`)
console.log(`Demo built in ${path.relative(ROOT, OUT)}`)
