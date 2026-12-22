const KEY = 'office-voice-settings'
const DEFAULTS = { voice: '', rate: 1.1, pitch: 1, silence: 1.8, hold: false }
const PERSONAL = ['voice', 'rate', 'pitch']
const SAMPLE = 'Olá! Este é um teste da minha voz no escritório.'

const synth = window.speechSynthesis

function read(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}

export function settings(agentId) {
  return { ...DEFAULTS, ...read(KEY), ...(agentId && read(`${KEY}:${agentId}`)) }
}

const rank = voice => (/^pt[-_]BR/i.test(voice.lang) ? 0 : /^pt/i.test(voice.lang) ? 1 : 2)

const voices = () => [...(synth?.getVoices() ?? [])].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))

export function utterance(text, agentId) {
  const chosen = settings(agentId)
  const item = new window.SpeechSynthesisUtterance(text)
  const all = voices()
  const voice = all.find(entry => entry.voiceURI === chosen.voice) ?? all.find(entry => rank(entry) < 2)
  item.lang = voice?.lang ?? 'pt-BR'
  if (voice) item.voice = voice
  item.rate = chosen.rate
  item.pitch = chosen.pitch
  return item
}

function el(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

const slider = (min, max, step) => el('input', { type: 'range', min, max, step })

export function voicePanel(onChange) {
  const voice = el('select')
  const rate = slider(0.6, 2, 0.05)
  const pitch = slider(0, 2, 0.05)
  const silence = slider(0.8, 5, 0.1)
  const hold = el('select', {}, el('option', { value: '', textContent: 'Contínuo (envia após silêncio)' }), el('option', { value: '1', textContent: 'Segurar para falar' }))
  const own = el('input', { type: 'checkbox' })
  const outputs = { rate: el('output'), pitch: el('output'), silence: el('output') }
  const note = el('p', { className: 'office-chat-note' })
  const test = el('button', { type: 'button', textContent: 'Testar voz' })
  const row = (label, control, output = '') => el('label', {}, el('span', {}, label), control, output)
  const element = el(
    'div',
    { className: 'office-voice', hidden: true },
    row('Voz', voice),
    row('Velocidade', rate, outputs.rate),
    row('Tom', pitch, outputs.pitch),
    el('label', {}, own, 'Voz só deste agente'),
    row('Microfone', hold),
    row('Silêncio antes de enviar', silence, outputs.silence),
    el('div', { className: 'office-chat-actions' }, test),
    note,
  )
  let agent = null
  let attempts = 0

  function show() {
    const current = settings(agent)
    const all = voices()
    voice.replaceChildren(
      el('option', { value: '', textContent: 'Automática (português)' }),
      ...all.map(item => el('option', { value: item.voiceURI, textContent: `${item.name} (${item.lang})` })),
    )
    voice.value = all.some(item => item.voiceURI === current.voice) ? current.voice : ''
    rate.value = current.rate
    pitch.value = current.pitch
    silence.value = current.silence
    hold.value = current.hold ? '1' : ''
    own.checked = Boolean(agent && read(`${KEY}:${agent}`))
    outputs.rate.value = `${Number(current.rate).toFixed(2)}x`
    outputs.pitch.value = Number(current.pitch).toFixed(2)
    outputs.silence.value = `${Number(current.silence).toFixed(1)} s`
    note.textContent = !synth
      ? 'Este navegador não sintetiza voz.'
      : !all.length
        ? 'O navegador ainda não entregou nenhuma voz. Elas podem demorar; toque em "Testar voz" ou reabra este painel.'
        : all.every(item => rank(item) === 2)
          ? 'Nenhuma voz em português instalada. Instale uma nas configurações do sistema ou escolha outra acima.'
          : ''
    test.disabled = !synth
  }

  function retry() {
    if (voices().length || attempts++ > 20) return
    setTimeout(() => {
      show()
      retry()
    }, 500)
  }

  function store(key, value) {
    const personal = own.checked && PERSONAL.includes(key)
    const target = personal ? `${KEY}:${agent}` : KEY
    localStorage.setItem(target, JSON.stringify({ ...read(target), [key]: value }))
    show()
    onChange()
  }

  voice.addEventListener('change', () => store('voice', voice.value))
  rate.addEventListener('change', () => store('rate', Number(rate.value)))
  pitch.addEventListener('change', () => store('pitch', Number(pitch.value)))
  silence.addEventListener('change', () => store('silence', Number(silence.value)))
  hold.addEventListener('change', () => store('hold', Boolean(hold.value)))
  own.addEventListener('change', () => {
    if (own.checked) localStorage.setItem(`${KEY}:${agent}`, JSON.stringify({ voice: voice.value, rate: Number(rate.value), pitch: Number(pitch.value) }))
    else localStorage.removeItem(`${KEY}:${agent}`)
    show()
  })
  test.addEventListener('click', () => {
    synth.cancel()
    synth.speak(utterance(SAMPLE, agent))
    setTimeout(show, 500)
  })
  synth?.addEventListener?.('voiceschanged', () => !element.hidden && show())

  return {
    element,
    toggle(agentId) {
      element.hidden = !element.hidden
      agent = agentId
      attempts = 0
      if (element.hidden) return
      show()
      retry()
    },
    hide: () => (element.hidden = true),
  }
}
