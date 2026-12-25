const style = document.createElement('style')
style.textContent = `
  html body #office-info { position: fixed; z-index: 100001; top: var(--office-4); right: var(--office-4); width: var(--office-column); max-height: calc(100vh - 88px); overflow: auto; --office-accent: var(--office-mustard); }
  html body #office-info h3 { margin: 0 0 var(--office-3); padding: var(--office-1) 96px var(--office-3) 0; min-height: 40px; border-bottom: var(--office-divider); font-size: 19px; line-height: 1.5; color: var(--office-mustard); overflow-wrap: anywhere; }
  html body #office-info button { position: absolute; top: var(--office-4); right: var(--office-4); }
  html body #office-info p { margin: 0 0 var(--office-3); line-height: 1.5; color: var(--office-text); overflow-wrap: anywhere; }
  html body #office-info p:empty { display: none; }
  html body #office-info dl { display: grid; grid-template-columns: 92px minmax(0, 1fr); margin: 0; }
  html body #office-info :is(dt, dd) { margin: 0; padding: var(--office-2) 0; border-bottom: var(--office-divider); overflow-wrap: anywhere; }
  html body #office-info :is(dt:last-of-type, dd:last-of-type) { border-bottom: 0; }
  html body #office-info dt { font-weight: 800; font-size: 11px; text-transform: uppercase; color: var(--office-muted); }
  @media (max-width: 760px), (pointer: coarse) and (max-height: 500px) {
    html body #office-info { top: auto; bottom: 0; left: 0; right: 0; width: auto; max-height: 56dvh; border-width: 2.5px 0 0; border-radius: var(--office-round) var(--office-round) 0 0; padding-bottom: calc(env(safe-area-inset-bottom, 0px) + var(--office-4)); overscroll-behavior: contain; }
  }
  @media (orientation: landscape) and (pointer: coarse) and (max-height: 500px) {
    html body #office-info { left: auto; top: var(--office-bar); width: 46vw; max-height: none; border-width: 0 0 0 2.5px; border-radius: 0; }
  }
`
document.head.append(style)

const make = (tag, props) => Object.assign(document.createElement(tag), props)

export function createInfo({ onOpen, onClose }) {
  const title = make('h3')
  const close = make('button', { type: 'button', textContent: 'Fechar' })
  const about = make('p')
  const list = make('dl')
  const panel = make('div', { id: 'office-info', className: 'hud', hidden: true })
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-labelledby', 'office-info-title')
  title.id = 'office-info-title'
  panel.append(close, title, about, list)
  document.body.append(panel)

  let source = null
  let shown = ''
  let wait = 0

  function paint() {
    const data = source?.()
    if (!data) return hide()
    const next = JSON.stringify(data)
    if (next === shown) return
    shown = next
    title.textContent = data.title
    about.textContent = data.about ?? ''
    list.replaceChildren(...data.rows.filter(([, value]) => value).flatMap(([label, value]) => [make('dt', { textContent: label }), make('dd', { textContent: value })]))
  }

  function hide() {
    if (!source) return false
    source = null
    shown = ''
    panel.hidden = true
    onClose()
    return true
  }

  close.addEventListener('click', hide)

  return {
    show(provider, subject) {
      onOpen()
      source = provider
      panel.hidden = false
      panel.scrollTop = 0
      paint()
      if (subject) onOpen(subject)
      dispatchEvent(new CustomEvent('office:card'))
    },
    hide,
    update(delta) {
      wait += delta
      if (!source || wait < 0.4) return
      wait = 0
      paint()
    },
  }
}
