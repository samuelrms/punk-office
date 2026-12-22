import { marked } from '/vendor/marked.js'
import DOMPurify from '/vendor/purify.js'

const TAGS = ['a', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'input', 'li', 'ol', 'p', 'pre', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'ul']
const ATTRIBUTES = ['href', 'title', 'class', 'align', 'start', 'type', 'checked', 'disabled']
const SAFE_LINK = /^(?:https?:|mailto:)/i
const FENCE = /^\s{0,3}(`{3,}|~{3,})/

const style = document.createElement('style')
style.textContent = `
  .md { white-space: normal; overflow-wrap: anywhere; line-height: 1.45; }
  .md > :first-child { margin-top: 0; } .md > :last-child { margin-bottom: 0; }
  .md p, .md ul, .md ol, .md blockquote, .md pre, .md table { margin: 6px 0; }
  .md ul, .md ol { padding-left: 20px; }
  .md h1, .md h2, .md h3, .md h4, .md h5, .md h6 { margin: 10px 0 4px; font-size: 14px; color: var(--cyan); }
  .md h1 { font-size: 16px; }
  .md a { color: var(--green); }
  .md blockquote { border-left: 2px solid var(--purple); padding-left: 8px; color: #b9b5c9; }
  .md code { font: 12px ui-monospace, Menlo, monospace; background: #ffffff14; border-radius: 2px; padding: 0 3px; }
  .md pre { background: #050507; border: 1px solid var(--line); border-radius: 4px; padding: 8px; overflow: auto; max-height: 320px; }
  .md pre code { background: none; padding: 0; white-space: pre; overflow-wrap: normal; color: #d7ffe0; }
  .md-scroll { overflow-x: auto; }
  .md table { border-collapse: collapse; font-size: 12px; }
  .md th, .md td { border: 1px solid #ffffff33; padding: 3px 7px; overflow-wrap: normal; }
  .md th { background: #ffffff14; }
  .md-code { position: relative; }
  .md-copy { position: absolute; top: 4px; right: 4px; font-size: 9px; padding: 1px 6px; }
  .md-diagram { overflow: auto; max-height: 360px; background: #050507; border: 1px solid var(--line); border-radius: 4px; padding: 6px; cursor: zoom-in; }
  .md-diagram svg { display: block; margin: 0 auto; max-width: 100%; height: auto; }
  .md-gallery { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .md-thumb { padding: 2px; border-color: var(--line); background: #050507; cursor: zoom-in; text-transform: none; }
  .md-thumb:hover { background: #17141f; border-color: var(--cyan); }
  .md-thumb img { display: block; max-width: 160px; max-height: 120px; min-width: 40px; min-height: 30px; }
  .md-tail { white-space: pre-wrap; color: #b9b5c9; }
  #office-zoom { inset: 0; margin: auto; width: 96vw; height: 92vh; max-width: none; max-height: none; flex-direction: column; gap: 8px; color: #eceaf4; }
  #office-zoom[open] { display: flex; }
  #office-zoom > div { flex: 1; min-height: 0; overflow: auto; background: #050507; }
  #office-zoom svg { display: block; margin: 0 auto; }
  #office-zoom button { align-self: flex-end; }
`
document.head.append(style)

const escape = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)

marked.use({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => escape(text),
    image: ({ href, text }) => (/^https?:/i.test(href) ? `<a href="${escape(href)}">${escape(`[imagem: ${text || href}]`)}</a>` : escape(`[imagem: ${text || href}]`)),
  },
})

const zoomed = document.createElement('div')
const shut = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Fechar' })
const zoom = Object.assign(document.createElement('dialog'), { id: 'office-zoom', className: 'hud' })
zoom.append(shut, zoomed)
shut.addEventListener('click', () => zoom.close())
document.body.append(zoom)

function enlarge(diagram) {
  const svg = diagram.querySelector('svg')
  if (!svg) return
  const copy = svg.cloneNode(true)
  const width = svg.viewBox.baseVal?.width
  const fit = () => Object.assign(copy.style, { width: '100%', height: '100%', maxWidth: 'none', cursor: 'zoom-in' })
  const full = () => Object.assign(copy.style, { width: `${Math.max(width * 1.5, 600)}px`, height: 'auto', cursor: 'zoom-out' })
  let enlarged = false
  copy.addEventListener('click', () => width && ((enlarged = !enlarged) ? full() : fit()))
  fit()
  zoomed.replaceChildren(copy)
  zoom.showModal()
}

export function enlargePicture(source, name) {
  const picture = Object.assign(document.createElement('img'), { src: source, alt: name })
  const fit = () => Object.assign(picture.style, { width: '100%', height: '100%', objectFit: 'contain', cursor: 'zoom-in' })
  const full = () => Object.assign(picture.style, { width: 'auto', height: 'auto', cursor: 'zoom-out' })
  let enlarged = false
  picture.addEventListener('click', () => ((enlarged = !enlarged) ? full() : fit()))
  fit()
  zoomed.replaceChildren(picture)
  zoom.showModal()
}

let library = null

function loadMermaid() {
  library ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: '/vendor/mermaid.js' })
    script.onload = () => {
      window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'dark', suppressErrorRendering: true, htmlLabels: false, flowchart: { htmlLabels: false } })
      resolve(window.mermaid)
    }
    script.onerror = () => {
      library = null
      script.remove()
      reject(new Error('mermaid'))
    }
    document.head.append(script)
  })
  return library
}

function scrub(markup) {
  const template = document.createElement('template')
  template.innerHTML = markup
  template.content.querySelectorAll('image, img, iframe, script, object, embed, link').forEach(node => node.remove())
  for (const node of template.content.querySelectorAll('*')) {
    for (const { name, value } of [...node.attributes]) {
      if (name.startsWith('on') || (/(^|:)(href|src)$/.test(name) && !value.startsWith('#'))) node.removeAttribute(name)
    }
  }
  return template.content
}

const drawings = new Map()
let drawn = 0

function draw(source) {
  if (!drawings.has(source)) {
    const clean = source.replace(/^\s*---\n[\s\S]*?\n---\n/, '').replace(/%%\{[\s\S]*?\}%%/g, '')
    drawings.set(source, loadMermaid().then(mermaid => mermaid.render(`office-diagram-${++drawn}`, clean)).then(result => result.svg))
    if (drawings.size > 100) drawings.delete(drawings.keys().next().value)
  }
  return drawings.get(source)
}

async function copy(text, button) {
  try {
    await navigator.clipboard.writeText(text)
    button.textContent = 'Copiado'
  } catch {
    const area = Object.assign(document.createElement('textarea'), { value: text })
    button.parentElement.append(area)
    area.select()
    button.textContent = document.execCommand('copy') ? 'Copiado' : 'Falhou'
    area.remove()
  }
  setTimeout(() => (button.textContent = 'Copiar'), 1500)
}

function codeBlock(pre) {
  const source = pre.textContent.replace(/\n$/, '')
  const box = Object.assign(document.createElement('div'), { className: 'md-code' })
  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'md-copy', textContent: 'Copiar' })
  button.addEventListener('click', () => copy(source, button))
  pre.replaceWith(box)
  box.append(pre, button)
  if (!pre.querySelector('code.language-mermaid')) return
  draw(source).then(svg => {
    const diagram = Object.assign(document.createElement('div'), { className: 'md-diagram', title: 'Clique para ampliar', tabIndex: 0 })
    diagram.append(scrub(svg))
    diagram.addEventListener('click', () => enlarge(diagram))
    diagram.addEventListener('keydown', event => event.key === 'Enter' && enlarge(diagram))
    pre.replaceWith(diagram)
  }).catch(() => box.prepend(Object.assign(document.createElement('small'), { textContent: 'Não foi possível desenhar o diagrama. Código abaixo.' })))
}

export function markdown(text) {
  const element = Object.assign(document.createElement('div'), { className: 'md' })
  element.append(DOMPurify.sanitize(marked.parse(String(text)), {
    ALLOWED_TAGS: TAGS,
    ALLOWED_ATTR: ATTRIBUTES,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  }))
  for (const link of element.querySelectorAll('a')) {
    if (!SAFE_LINK.test(link.getAttribute('href') ?? '')) link.removeAttribute('href')
    else Object.assign(link, { target: '_blank', rel: 'noopener noreferrer' })
  }
  for (const input of element.querySelectorAll('input')) Object.assign(input, { type: 'checkbox', disabled: true })
  for (const table of element.querySelectorAll('table')) {
    const scroll = Object.assign(document.createElement('div'), { className: 'md-scroll' })
    table.replaceWith(scroll)
    scroll.append(table)
  }
  element.querySelectorAll('pre').forEach(codeBlock)
  return element
}

export function safeCut(text, done, sentences = false) {
  if (done) return text.length
  let fence = null
  let position = 0
  let cut = 0
  for (const line of text.split('\n')) {
    const end = position + line.length + 1
    const complete = end <= text.length
    const mark = line.match(FENCE)?.[1]
    if (fence) {
      if (complete && mark?.startsWith(fence) && line.trim() === mark) {
        fence = null
        cut = end
      }
    } else if (mark) {
      cut = position
      fence = mark
    } else if (!line.trimStart().startsWith('|')) {
      if (complete && (sentences || !line.trim())) cut = end
      else if (sentences) {
        const last = [...line.matchAll(/[.!?…]["')\]]?\s/g)].at(-1)
        if (last) cut = position + last.index + last[0].length
      }
    }
    position = end
  }
  return Math.min(cut, text.length)
}

export function liveMarkdown() {
  const element = document.createElement('div')
  const done = document.createElement('div')
  const tail = Object.assign(document.createElement('div'), { className: 'md-tail' })
  element.append(done, tail)
  let shown = ''
  return {
    element,
    set(text) {
      const cut = safeCut(text, false)
      const ready = text.slice(0, cut)
      if (ready !== shown) {
        shown = ready
        done.replaceChildren(markdown(ready))
      }
      tail.textContent = text.slice(cut) || (ready ? '' : 'Trabalhando…')
    },
  }
}

export function speechText(source) {
  return String(source)
    .replace(/(```|~~~)\s*mermaid[\s\S]*?(\1|$)/g, ' Diagrama no chat. ')
    .replace(/(```|~~~)[\s\S]*?(\1|$)/g, ' Trecho de código no chat. ')
    .replace(/(^\s*\|.*(\n|$))+/gm, ' Tabela no chat. ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/<[^>\n]+>/g, ' ')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/`([^`\n]*)`/g, '$1')
    .replace(/[*_~`|#]+/g, ' ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\s+/g, ' ')
    .replace(/([.!?…:])(?: ?\.)+/g, '$1')
    .trim()
}
