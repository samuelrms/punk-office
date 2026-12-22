const phone = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)')
const sideways = matchMedia('(orientation: landscape) and (pointer: coarse) and (max-height: 500px)')
const root = document.documentElement
const dock = document.getElementById('office-dock')
const top = document.getElementById('office-top')

const make = (tag, props) => Object.assign(document.createElement(tag), props)

const heading = make('button', { type: 'button', textContent: 'Agentes' })
const toggle = make('button', { type: 'button' })
const bar = make('div', { className: 'office-sheet-bar office-phone-only' })
bar.append(heading, toggle)
dock.prepend(bar)
dock.querySelector('details').open = true

const homeButton = make('button', { type: 'button', className: 'office-home-button office-phone-only', textContent: '⌂' })
homeButton.setAttribute('aria-label', 'Vista inicial')
homeButton.addEventListener('click', () => document.getElementById('office-home').click())
top.after(homeButton)

function inset() {
  const detail = { x: 0, y: 0 }
  if (phone.matches) {
    const open = dock.dataset.officeSheet !== 'peek'
    if (sideways.matches) detail.x = open ? -Math.round(innerWidth * 0.23) : 0
    else {
      const covered = open ? Math.min(innerHeight * 0.56, innerHeight - 120) : 60
      detail.y = Math.round((covered - 80) / 2)
    }
  }
  dispatchEvent(new CustomEvent('office:inset', { detail }))
}

function sheet(state) {
  dock.dataset.officeSheet = state
  toggle.textContent = state === 'peek' ? 'Lista' : 'Mapa'
  heading.setAttribute('aria-expanded', String(state !== 'peek'))
  if (state === 'peek') dock.scrollTop = 0
  inset()
}

const step = direction => {
  const order = ['peek', 'half', 'full']
  sheet(order[Math.max(0, Math.min(2, order.indexOf(dock.dataset.officeSheet) + direction))])
}

heading.addEventListener('click', () => sheet(dock.dataset.officeSheet === 'half' ? 'full' : 'half'))
toggle.addEventListener('click', () => sheet(dock.dataset.officeSheet === 'peek' ? 'half' : 'peek'))

let dragged = null
bar.addEventListener('pointerdown', event => (dragged = event.clientY))
bar.addEventListener('pointerup', event => {
  if (dragged !== null && Math.abs(event.clientY - dragged) > 40) step(event.clientY < dragged ? 1 : -1)
  dragged = null
})

addEventListener('office:agents', event => (heading.textContent = `Agentes · ${event.detail.length}`))

let canvasPress = null
addEventListener('pointerdown', event => (canvasPress = event.isPrimary && event.target.tagName === 'CANVAS' ? { x: event.clientX, y: event.clientY } : null), true)
addEventListener('pointerup', event => {
  const start = canvasPress
  canvasPress = null
  if (event.officeRoom || !phone.matches || !start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) return
  let best = null
  for (const tag of document.querySelectorAll('.agent .tag')) {
    const box = tag.getBoundingClientRect()
    if (!box.width) continue
    const dx = Math.abs(event.clientX - (box.left + box.width / 2))
    const dy = Math.abs(event.clientY - (box.top + box.height / 2))
    if (dx > Math.max(22, box.width / 2) || dy > 22) continue
    if (!best || dx + dy < best.distance) best = { tag, distance: dx + dy }
  }
  best?.tag.click()
})

let tallest = 0
let width = 0

function viewport() {
  const view = window.visualViewport
  const height = view?.height ?? innerHeight
  if (innerWidth !== width) {
    width = innerWidth
    tallest = 0
  }
  tallest = Math.max(tallest, height)
  const typing = Boolean(document.activeElement?.matches('input:not([type=checkbox], [type=range]), textarea'))
  root.style.setProperty('--office-view-height', `${Math.round(height)}px`)
  root.style.setProperty('--office-view-top', `${Math.round(view?.offsetTop ?? 0)}px`)
  root.classList.toggle('office-keyboard', phone.matches && typing && tallest - height > 140)
  const list = document.querySelector('.office-chat-messages')
  if (list && root.classList.contains('office-keyboard')) list.scrollTop = list.scrollHeight
}

window.visualViewport?.addEventListener('resize', viewport)
window.visualViewport?.addEventListener('scroll', viewport)
addEventListener('focusin', viewport)
addEventListener('focusout', () => setTimeout(viewport, 100))
addEventListener('resize', () => {
  viewport()
  inset()
})

function unlockSpeech() {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return
  const silent = new window.SpeechSynthesisUtterance(' ')
  silent.volume = 0
  speechSynthesis.speak(silent)
}

if (matchMedia('(pointer: coarse)').matches) addEventListener('click', unlockSpeech, { capture: true, once: true })

function adapt() {
  for (const button of document.querySelectorAll('.office-chat-head button')) {
    if (button.textContent === 'Ampliar' || button.textContent === 'Reduzir') button.classList.add('office-wide-toggle')
  }
  const input = document.querySelector('.office-chat-form textarea')
  if (input && phone.matches) Object.assign(input, { placeholder: 'Escreva uma instrução…', enterKeyHint: 'send' })
}

addEventListener('office:select', adapt)
setTimeout(adapt)

phone.addEventListener('change', inset)
sheet('half')
viewport()
