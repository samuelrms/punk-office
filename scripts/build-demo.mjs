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

const TITLE = 'punk-office: escritório virtual 3D para agentes Claude Code (demo)'
const SUMMARY = 'Demo do punk-office: veja sessões do Claude Code de várias máquinas como personagens em um escritório 3D punk. Open source e self-hosted.'
const HOME = `https://${DOMAIN}/`
const ALT = 'Escritório 3D visto de cima à noite, com agentes de várias máquinas nas salas'
const DATA = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'punk-office',
  description: SUMMARY,
  url: HOME,
  image: `${HOME}og.jpg`,
  applicationCategory: 'DeveloperApplication',
  operatingSystem: 'Linux, macOS',
  inLanguage: 'pt-BR',
  isAccessibleForFree: true,
  license: 'https://opensource.org/license/mit',
  codeRepository: REPOSITORY,
  author: { '@type': 'Person', name: 'Samuel Ramos', url: 'https://github.com/samuelrms' },
  offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
}
const SEO = [
  `<meta name="description" content="${SUMMARY}">`,
  `<link rel="canonical" href="${HOME}">`,
  '<meta name="robots" content="index, follow, max-image-preview:large">',
  '<meta property="og:type" content="website">',
  '<meta property="og:site_name" content="punk-office">',
  '<meta property="og:locale" content="pt_BR">',
  `<meta property="og:title" content="${TITLE}">`,
  `<meta property="og:description" content="${SUMMARY}">`,
  `<meta property="og:url" content="${HOME}">`,
  `<meta property="og:image" content="${HOME}og.jpg">`,
  `<meta property="og:image:url" content="${HOME}og.jpg">`,
  `<meta property="og:image:secure_url" content="${HOME}og.jpg">`,
  `<meta property="og:image:alt" content="${ALT}">`,
  '<meta property="og:image:type" content="image/jpeg">',
  '<meta property="og:image:width" content="1200">',
  '<meta property="og:image:height" content="630">',
  '<meta name="twitter:card" content="summary_large_image">',
  `<meta name="twitter:title" content="${TITLE}">`,
  `<meta name="twitter:description" content="${SUMMARY}">`,
  `<meta name="twitter:url" content="${HOME}">`,
  `<meta name="twitter:image" content="${HOME}og.jpg">`,
  `<meta name="twitter:image:alt" content="${ALT}">`,
  `<meta itemprop="name" content="${TITLE}">`,
  `<meta itemprop="description" content="${SUMMARY}">`,
  `<meta itemprop="image" content="${HOME}og.jpg">`,
  `<link rel="image_src" href="${HOME}og.jpg">`,
  '<meta name="author" content="Samuel Ramos">',
  '<meta name="application-name" content="punk-office">',
  '<meta name="apple-mobile-web-app-title" content="punk-office">',
  '<meta name="theme-color" content="#141210">',
  `<script type="application/ld+json">${JSON.stringify(DATA)}</script>`,
]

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
    ...SEO,
    '<link rel="stylesheet" href="/demo/demo.css">',
    '<script src="/demo/demo.js"></script>',
  ].join('\n'))
  html = replace(html, '<title>Escritório</title>', `<title>${TITLE}</title>`)
  html = replace(html, '<meta name="robots" content="noindex, nofollow">\n', '')
  html = replace(html, '>conectando…<', '>● demo<')
  html = replace(html, '</body>', [
    '<aside class="demo-banner" id="demo-banner" aria-label="Demonstração">',
    '<strong>DEMO</strong>',
    '<span>Máquinas e agentes inventados, sem servidor.</span>',
    '<button type="button" class="demo-live">Entrar na sala ao vivo</button>',
    `<a href="${REPOSITORY}" target="_blank" rel="noopener noreferrer">GitHub</a>`,
    '<a href="/about/">Sobre</a>',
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
await fs.cp(path.join(ROOT, 'site'), OUT, { recursive: true, filter: source => !path.basename(source).startsWith('.') })
await fs.writeFile(path.join(OUT, 'CNAME'), `${DOMAIN}\n`)
console.log(`Demo built in ${path.relative(ROOT, OUT)}`)
