import { request, follow, download } from './ui.js'
import { markdown, liveMarkdown, speechText, safeCut, enlargePicture } from './markdown.js'
import { settings, utterance, voicePanel } from './voice.js'
import { createListener, canListen } from './listen.js'
import { modelSelect } from './models.js'

const SPEECH_CAP = 900
const CHUNK = 180
const REPLY_GRACE = 5
const CONSENT = 'office-voice-consent'
const OLD_SERVER = 'O servidor em execução ainda não tem o chat. Reinicie o escritório para ativar.'

const style = document.createElement('style')
style.textContent = `
  #office-chat-open { width: 100%; margin-bottom: 10px; border-color: var(--green); color: var(--green); }
  #office-chat-open:hover { background: var(--green); color: #0b0a10; }
  #office-chat.wide { width: calc(100vw - 28px); }
  .office-voice { border: 1px solid var(--line); padding: 8px; display: flex; flex-direction: column; gap: 6px; font-size: 12px; overflow-y: auto; max-height: 45vh; flex: none; }
  .office-voice label { display: flex; align-items: center; gap: 6px; }
  .office-voice label > span { width: 92px; flex: none; color: #8f8f9e; }
  .office-voice select, .office-voice input[type=range] { flex: 1; min-width: 0; }
  .office-voice output { width: 44px; flex: none; }
  .office-draft { margin: 0; min-height: 2.6em; max-height: 7em; overflow-y: auto; border: 1px dashed var(--green); padding: 4px 6px; text-align: left; font-size: 13px; }
  .office-hold { touch-action: none; user-select: none; border-color: var(--green); }
  .office-hold.on { background: var(--green); color: #0b0a10; }
  #office-chat { top: 14px; right: 14px; bottom: 14px; width: min(560px, calc(100vw - 28px)); z-index: 100001; display: flex; flex-direction: column; gap: 8px; border-left-color: var(--green); background: #0b0a10; }
  .office-chat-head { display: flex; align-items: center; gap: 8px; }
  .office-chat-head b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--pink); font-size: 16px; }
  .office-chat-messages { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
  .office-bubble { flex: none; max-width: 94%; padding: 6px 9px; border-radius: 4px; border: 1px solid var(--line); white-space: pre-wrap; overflow-wrap: anywhere; }
  .office-bubble small { display: block; margin-top: 3px; color: #8f8f9e; font-size: 10px; }
  .office-bubble-user { align-self: flex-end; border-color: var(--pink); background: #2a1030; }
  .office-bubble-assistant { white-space: normal; min-width: 60%; align-self: flex-start; border-color: var(--cyan); background: #07161b; }
  .office-bubble-system { align-self: stretch; max-width: 100%; border-style: dashed; color: #ffe14d; font-size: 12px; }
  .office-chat-model { display: flex; align-items: center; gap: 8px; font-size: 11px; color: #8f8f9e; text-transform: uppercase; letter-spacing: .08em; }
  .office-chat-model select { flex: 1; min-width: 0; text-transform: none; letter-spacing: normal; }
  .office-chat-note { margin: 0; font-size: 12px; color: #8f8f9e; overflow-wrap: anywhere; }
  .office-chat-note:empty { display: none; }
  .office-chat-alert { color: #ff4d6d; }
  .office-chat-form { display: flex; flex-direction: column; gap: 6px; }
  .office-chat-form textarea { resize: none; height: 66px; width: 100%; }
  .office-chat-actions { display: flex; gap: 8px; justify-content: flex-end; flex-wrap: wrap; }
  .office-consent { border: 1px solid #ffe14d; padding: 8px 10px; font-size: 12px; display: flex; flex-direction: column; gap: 8px; }
  .office-consent p { margin: 0; }
  .office-call { flex: none; display: flex; flex-direction: column; gap: 10px; align-items: stretch; text-align: center; }
  .office-orb { align-self: center; flex: none; width: 64px; height: 64px; margin: 8px; border-radius: 50%; border: 3px solid #555; display: grid; place-items: center; font: 24px var(--stencil); text-transform: uppercase; }
  .office-call[data-state="listening"] .office-orb { border-color: var(--green); animation: office-pulse 1.4s infinite; color: var(--green); }
  .office-call[data-state="speaking"] .office-orb { border-color: var(--pink); animation: office-pulse .6s infinite; color: var(--pink); }
  .office-call[data-state="waiting"] .office-orb { border-color: var(--cyan); animation: office-pulse 2.6s infinite; color: var(--cyan); }
  .office-call-state { font-family: var(--stencil); letter-spacing: 1.5px; text-transform: uppercase; }
  .office-call-actions { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
  .office-hang { border-color: #ff2e4d; background: #ff2e4d; color: #fff; }
  @keyframes office-pulse { 0% { box-shadow: 0 0 0 0 currentColor; } 100% { box-shadow: 0 0 0 14px transparent; } }
  .agent.office-oncall::before { content: "● Em chamada"; background: var(--green); color: #0b0a10; border-radius: 2px; padding: 1px 7px; margin-bottom: 3px; font: 800 10px system-ui, sans-serif; text-transform: uppercase; letter-spacing: 1px; }
`
document.head.append(style)

function el(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}

const button = (textContent, action, className = '') => {
  const element = el('button', { type: 'button', textContent, className })
  element.addEventListener('click', action)
  return element
}

const title = el('b')
const callButton = button('Ligar', () => startCall(), 'office-call-start')
const voiceSettings = voicePanel(() => sync())
const voiceButton = button('Voz', () => voiceSettings.toggle(chatId))
const wideButton = button('Ampliar', () => {
  wideButton.textContent = windowBox.classList.toggle('wide') ? 'Reduzir' : 'Ampliar'
})
const closeButton = button('Fechar', () => closeChat())
const list = el('div', { className: 'office-chat-messages' })
const info = el('p', { className: 'office-chat-note' })
const alertNote = el('p', { className: 'office-chat-note office-chat-alert' })
const input = el('textarea', { maxLength: 20000, placeholder: 'Escreva uma instrução… (Enter envia, Shift+Enter quebra a linha)' })
const sendButton = el('button', { textContent: 'Enviar' })
const form = el('form', { className: 'office-chat-form' }, input, el('div', { className: 'office-chat-actions' }, sendButton))
const consent = el(
  'div',
  { className: 'office-consent', hidden: true },
  el('p', { textContent: 'Antes da primeira chamada: para transcrever o que você fala, o navegador pode enviar o áudio do microfone para a nuvem do fabricante (por exemplo Google ou Apple). O texto reconhecido é enviado ao agente como instrução.' }),
  el('div', { className: 'office-chat-actions' }, button('Cancelar', () => (consent.hidden = true)), button('Entendi, ligar', () => {
    localStorage.setItem(CONSENT, '1')
    consent.hidden = true
    startCall()
  })),
)

const orb = el('div', { className: 'office-orb' })
const stateLabel = el('div', { className: 'office-call-state' })
const model = modelSelect()
const modelInfo = el('p', { className: 'office-chat-note' })
const modelRow = el('label', { className: 'office-chat-model' }, 'Modelo', model)
const draft = el('p', { className: 'office-draft' })
const muteButton = button('Silenciar', () => {
  call.muted = !call.muted
  sync()
})
const skipButton = button('Pular fala', () => {
  hush()
  sync()
})
const nowButton = button('Enviar', () => listener.flush())
const holdButton = button('Segurar para falar', () => {}, 'office-hold')

function press(event) {
  if (!call || call.holding || busy()) return
  event.preventDefault()
  if (event.pointerId !== undefined) holdButton.setPointerCapture(event.pointerId)
  hush()
  call.holding = true
  call.listenAfter = 0
  sync()
}

function release() {
  if (!call?.holding) return
  call.holding = false
  holdButton.classList.remove('on')
  listener.release()
  sync()
}

holdButton.addEventListener('pointerdown', press)
holdButton.addEventListener('pointerup', release)
holdButton.addEventListener('pointercancel', release)
holdButton.addEventListener('lostpointercapture', release)
holdButton.addEventListener('keydown', event => (event.key === ' ' || event.key === 'Enter') && !event.repeat && press(event))
holdButton.addEventListener('keyup', event => (event.key === ' ' || event.key === 'Enter') && release())

const listener = createListener({
  onDraft: text => {
    draft.textContent = text
    nowButton.disabled = !text
  },
  onSend: text => call && deliver(text),
  onFatal: message => endCall(message),
  onNotice: message => (alertNote.textContent = message),
  config: () => settings(chatId),
})

const callScreen = el(
  'div',
  { className: 'office-call', hidden: true },
  orb,
  stateLabel,
  draft,
  el('div', { className: 'office-call-actions' }, holdButton, nowButton, muteButton, skipButton, button('Desligar', () => endCall(), 'office-hang')),
)

const windowBox = el(
  'section',
  { id: 'office-chat', className: 'hud', hidden: true },
  el('div', { className: 'office-chat-head' }, title, voiceButton, wideButton, callButton, closeButton),
  voiceSettings.element,
  modelRow,
  modelInfo,
  consent,
  callScreen,
  list,
  info,
  alertNote,
  form,
)
document.body.append(windowBox)

const names = new Map()
const details = new Map()
let choosing = null
let selected = null
let chatId = null
let chat = null
let notices = []
let outbox = null
let sending = false
let call = null
let timer = null
let generation = 0
let shown = ''
let live = null
let streaming = null
const rendered = new Map()
const liveBox = liveMarkdown()
liveBox.element.className = 'office-bubble office-bubble-assistant'

const busy = () => sending || Boolean(chat?.pending)

const nameOf = id => names.get(id) ?? 'Agente'

function emit(type, detail) {
  dispatchEvent(new CustomEvent(type, { detail }))
}

function clock(at) {
  const date = new Date(at)
  return at && !Number.isNaN(date.getTime()) ? date.toLocaleTimeString('pt-BR') : ''
}

function bubble(role, text, footer) {
  const element = el('div', { className: `office-bubble office-bubble-${role}` })
  element.append(role === 'assistant' ? markdown(text) : text)
  if (footer) element.append(el('small', { textContent: footer }))
  return element
}

const pictures = new Map()

function source(agent, ref) {
  const key = `${agent}|${ref}`
  if (!pictures.has(key)) {
    const loading = download(`/api/image?id=${encodeURIComponent(agent)}&ref=${ref}`).then(data => URL.createObjectURL(data))
    loading.catch(() => pictures.delete(key))
    pictures.set(key, loading)
  }
  return pictures.get(key)
}

function forgetPictures() {
  for (const loading of pictures.values()) loading.then(url => URL.revokeObjectURL(url), () => {})
  pictures.clear()
}

function gallery(agent, images) {
  const box = el('div', { className: 'md-gallery' })
  for (const { ref, name } of images) {
    const picture = el('img', { alt: name })
    const thumb = button('', () => picture.src && enlargePicture(picture.src, name), 'md-thumb')
    thumb.title = name
    thumb.append(picture)
    box.append(thumb)
    source(agent, ref).then(url => (picture.src = url), error => thumb.replaceWith(el('small', { textContent: `${name}: imagem indisponível (${error.message})` })))
  }
  return box
}

function cached(item, index) {
  const images = item.images ?? []
  const key = `${chatId}|${index}|${item.role}|${item.at}|${item.text}|${images.map(image => image.ref)}`
  if (!rendered.has(key)) {
    const element = bubble(item.role === 'user' ? 'user' : 'assistant', item.text, clock(item.at))
    if (images.length) element.append(gallery(chatId, images))
    rendered.set(key, element)
  }
  return rendered.get(key)
}

const countUsers = (messages, text) => messages.filter(item => item.role === 'user' && (text === undefined || item.text.trim() === text)).length

const noticesAt = (index, total) => notices.filter(item => Math.min(item.after, total) === index).map(item => bubble('system', item.text))
const notice = text => notices.push({ text, after: chat?.messages.length ?? 0 })

const writable = () => Boolean(chat) && chat.mode !== 'none' && Boolean(chat.canSend || chat.pending)

const missingRoute = error => error.status === 404 && (!error.body || error.body === 'Rota inexistente')

function render() {
  if (!chatId) return
  title.textContent = nameOf(chatId)
  orb.textContent = nameOf(chatId).slice(0, 2)
  let messages = chat?.messages ?? []
  const echoed = outbox && (countUsers(messages) > outbox.users || countUsers(messages, outbox.text) > outbox.same)
  if (echoed) outbox = null
  const streamed = Boolean(live?.text)
  if (streamed && !outbox) {
    const asked = messages.findLastIndex(item => item.role === 'user')
    if (asked >= 0) messages = messages.slice(0, asked + 1)
  }
  const working = !streamed && Boolean(chat?.pending)
  const signature = JSON.stringify([chatId, messages, notices, outbox, working, streamed])
  const stick = list.scrollHeight - list.scrollTop - list.clientHeight < 60 || !shown
  if (signature !== shown) {
    shown = signature
    list.replaceChildren(
      ...messages.flatMap((item, index) => [...noticesAt(index, messages.length), cached(item, index)]),
      ...noticesAt(messages.length, messages.length),
      ...(outbox ? [bubble('user', outbox.text, 'enviada')] : []),
      ...(streamed ? [liveBox.element] : working ? [bubble('assistant', 'Trabalhando…')] : []),
    )
    if (!messages.length && !outbox && !notices.length && chat && !chat.pending) list.append(el('p', { className: 'office-chat-note', textContent: 'Nenhuma mensagem ainda.' }))
  }
  if (streamed) liveBox.set(live.text)
  if (stick) list.scrollTop = list.scrollHeight
  const open = writable()
  info.textContent = !chat
    ? 'Carregando conversa…'
    : chat.unavailable
      ? ''
      : !open
        ? 'Somente leitura: não é possível enviar instruções para este agente.'
        : chat.mode === 'fork'
          ? 'Ao enviar, será criada uma cópia deste agente. A sessão do terminal não é alterada.'
          : ''
  input.disabled = !open
  sendButton.disabled = !open || sending || Boolean(chat?.pending)
  callButton.disabled = !open || Boolean(call)
  showModel()
}

function showModel() {
  const agent = details.get(chatId)
  const open = writable()
  if (agent && !choosing) model.value = agent.chosenModel ?? ''
  const supported = agent?.canPickModel !== false
  model.disabled = !open || !supported || Boolean(choosing)
  modelInfo.textContent = [
    agent ? `Em uso: ${agent.model}.` : '',
    !open ? '' : supported ? 'A troca vale a partir da próxima mensagem.' : `Para trocar, reinicie o coletor de ${agent.machine}.`,
  ].filter(Boolean).join(' ')
}

function chooseModel() {
  const id = chatId
  const value = model.value
  if (!id) return
  choosing = request('/api/model', { id, model: value })
    .then(() => {
      const agent = details.get(id)
      if (agent) details.set(id, { ...agent, chosenModel: value })
      return true
    })
    .catch(error => {
      if (chatId === id) alertNote.textContent = `Não foi possível trocar o modelo: ${error.message}`
      return false
    })
    .finally(() => {
      choosing = null
      showModel()
    })
  showModel()
}

async function load() {
  clearTimeout(timer)
  const id = chatId
  const ticket = ++generation
  if (!id) return
  let delay = call ? 1000 : 2000
  try {
    const data = await request(`/api/chat?id=${encodeURIComponent(id)}`)
    if (ticket !== generation) return
    const previous = chat?.error
    chat = { ...data, messages: Array.isArray(data.messages) ? data.messages : [] }
    if (live?.done && !chat.pending) live = null
    alertNote.textContent = data.error ?? ''
    if (call) receive(Boolean(data.error) && data.error !== previous)
  } catch (error) {
    if (ticket !== generation) return
    delay = 5000
    if (missingRoute(error)) {
      chat = { messages: [], canSend: false, mode: 'none', unavailable: true }
      alertNote.textContent = OLD_SERVER
      if (call) endCall(OLD_SERVER)
    } else {
      alertNote.textContent = error instanceof TypeError ? 'Sem conexão com o escritório.' : error.message
    }
  }
  render()
  sync()
  timer = setTimeout(load, delay)
}

async function deliver(text) {
  const from = chatId
  if (!from || sending) return false
  sending = true
  live = null
  outbox = { text, users: countUsers(chat?.messages ?? []), same: countUsers(chat?.messages ?? [], text) }
  if (call) {
    call.sent = text
    call.awaiting = REPLY_GRACE
    call.streamed = false
    for (const item of chat?.messages ?? []) {
      if (item.role === 'user') continue
      call.spoken.add(`${item.at}|${item.text}`)
      call.baseline.add(item.text)
    }
  }
  render()
  sync()
  let ok = false
  try {
    if (choosing && !(await choosing)) throw new Error('o modelo escolhido não foi salvo')
    const { id } = await request('/api/chat', { id: from, text, ...(call && { spoken: true }) })
    ok = true
    if (chatId === from) {
      alertNote.textContent = ''
      if (id && id !== from) adopt(from, id)
      else chat = { ...chat, pending: true }
    }
  } catch (error) {
    if (chatId === from) {
      outbox = null
      if (call) call.awaiting = 0
      const message = missingRoute(error) ? OLD_SERVER : `Não foi possível enviar: ${error.message}`
      alertNote.textContent = message
    }
  }
  sending = false
  render()
  sync()
  if (chatId) {
    clearTimeout(timer)
    timer = setTimeout(load, 500)
  }
  return ok
}

function adopt(from, id) {
  const text = `Foi criada uma cópia de ${nameOf(from)} para responder. A sessão do terminal não foi alterada; a conversa continua com a cópia.`
  if (!names.has(id)) names.set(id, `Cópia de ${nameOf(from)}`)
  generation++
  chatId = id
  watch(id)
  notice(text)
  chat = { ...chat, mode: 'resume', pending: true }
  if (call) emit('office:call', id)
  emit('office:focus', id)
}

function watch(id) {
  streaming?.abort()
  streaming = null
  live = null
  if (!id) return
  streaming = new AbortController()
  follow(`/api/stream?id=${encodeURIComponent(id)}`, state => {
    if (id !== chatId) return
    live = state
    if (call) narrate(live)
    render()
    if (!state.done) return
    if (state.error) alertNote.textContent = state.error
    load()
  }, streaming.signal)
}

let unsent = { id: null, text: '' }

function openChat(id) {
  if (!id) return
  if (id !== chatId) {
    if (call) endCall()
    chatId = id
    chat = null
    notices = []
    outbox = null
    shown = ''
    input.value = unsent.id === id ? unsent.text : ''
    model.value = ''
    rendered.clear()
    forgetPictures()
    voiceSettings.hide()
    watch(id)
    alertNote.textContent = ''
    list.replaceChildren()
  }
  consent.hidden = true
  windowBox.hidden = false
  render()
  load()
  closeButton.focus()
}

function closeChat() {
  if (call) endCall()
  generation++
  clearTimeout(timer)
  watch(null)
  voiceSettings.hide()
  unsent = { id: chatId, text: input.value }
  chatId = null
  chat = null
  windowBox.hidden = true
}

function chunks(text) {
  const parts = []
  for (const word of text.split(' ')) {
    const last = parts.at(-1)
    if (last !== undefined && last.length + word.length < CHUNK && !/[.!?…]$/.test(last)) parts[parts.length - 1] = `${last} ${word}`
    else parts.push(word)
  }
  return parts.filter(Boolean)
}

function say(text) {
  if (!call) return
  call.queue.push(...chunks(text))
  if (!call.utterance) speakNext()
}

function speakNext() {
  if (!call) return
  clearTimeout(call.watchdog)
  const text = call.queue.shift()
  if (!text) {
    call.utterance = null
    call.listenAfter = Date.now() + 400
    setTimeout(sync, 450)
    return sync()
  }
  const current = call
  const item = utterance(text, chatId)
  const next = () => {
    if (call === current && current.utterance === item) speakNext()
  }
  item.onend = next
  item.onerror = next
  current.utterance = item
  current.watchdog = setTimeout(next, 4000 + (text.length * 120) / item.rate)
  sync()
  speechSynthesis.speak(item)
}

function hush() {
  if (!call) return
  clearTimeout(call.watchdog)
  call.queue = []
  call.utterance = null
  speechSynthesis.cancel()
  call.listenAfter = Date.now() + 400
  setTimeout(sync, 450)
}

function narrate(state) {
  if (state.turn !== call.turn) Object.assign(call, { turn: state.turn, consumed: 0, said: 0 })
  if (state.text) call.streamed = true
  const end = safeCut(state.text, state.done, true)
  if (end <= call.consumed) return
  const text = speechText(state.text.slice(call.consumed, end))
  call.consumed = end
  if (text) speak(text)
}

function speak(text) {
  if (call.said >= SPEECH_CAP) return
  call.said += text.length
  if (call.said < SPEECH_CAP) return say(text)
  say(`${text.slice(0, Math.max(0, text.lastIndexOf(' ', SPEECH_CAP)))}… O restante está no chat.`)
}

function receive(failed) {
  const { messages } = chat
  if (failed) {
    call.awaiting = 0
    notice(chat.error)
  }
  if (chat.pending || sending) return
  const asked = call.sent === null ? -1 : messages.findLastIndex(item => item.role === 'user' && item.text.trim().endsWith(call.sent))
  const candidates = asked >= 0 ? messages.slice(asked + 1) : messages.filter(item => !call.baseline.has(item.text))
  let heard = call.streamed
  for (const item of candidates) {
    const key = `${item.at}|${item.text}`
    if (item.role === 'user' || call.spoken.has(key)) continue
    call.spoken.add(key)
    heard = true
    if (call.streamed) continue
    call.said = 0
    speak(speechText(item.text))
  }
  call.streamed = false
  if (heard) call.awaiting = 0
  else if (call.awaiting > 0) call.awaiting--
}

function sync() {
  if (!call) return
  if (chat && !chat.unavailable && !writable()) return endCall('Este agente passou a ser somente leitura.')
  const { hold } = settings(chatId)
  const speaking = Boolean(call.utterance)
  const waiting = busy() || call.awaiting > 0
  const allowed = hold ? call.holding : !call.muted && !speaking && !waiting
  if (!allowed) listener.pause()
  else if (Date.now() >= call.listenAfter) listener.start()
  const state = speaking ? 'speaking' : waiting ? 'waiting' : allowed ? 'listening' : 'muted'
  callScreen.dataset.state = state
  stateLabel.textContent = { speaking: 'Falando', muted: hold ? 'Segure para falar' : 'Microfone silenciado', waiting: 'Aguardando resposta', listening: 'Ouvindo' }[state]
  muteButton.hidden = hold
  holdButton.hidden = !hold
  holdButton.disabled = waiting
  holdButton.classList.toggle('on', call.holding)
  nowButton.hidden = hold
  nowButton.disabled = waiting || !draft.textContent
  muteButton.textContent = call.muted ? 'Ativar microfone' : 'Silenciar'
  skipButton.hidden = !speaking
}

function blocker() {
  if (!window.isSecureContext) return 'A chamada por voz exige uma conexão segura. Abra o escritório por http://localhost ou por HTTPS. O chat por texto continua funcionando.'
  if (!canListen || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return 'Este navegador não tem suporte à chamada por voz. Tente o Chrome, Edge ou Safari. O chat por texto continua funcionando.'
  return null
}

function startCall() {
  if (call || !chatId || !writable()) return
  const problem = blocker()
  if (problem) return void (alertNote.textContent = problem)
  if (!localStorage.getItem(CONSENT)) return void (consent.hidden = false)
  const replies = chat.messages.filter(item => item.role !== 'user')
  call = {
    muted: false,
    holding: false,
    streamed: false,
    turn: live?.turn ?? null,
    consumed: live?.text.length ?? 0,
    said: 0,
    sent: null,
    awaiting: 0,
    queue: [],
    utterance: null,
    listenAfter: 0,
    watchdog: null,
    spoken: new Set(replies.map(item => `${item.at}|${item.text}`)),
    baseline: new Set(replies.map(item => item.text)),
  }
  alertNote.textContent = ''
  draft.textContent = ''
  callScreen.hidden = false
  form.hidden = true
  emit('office:call', chatId)
  render()
  say('Chamada iniciada.')
  load()
}

function endCall(reason) {
  if (!call) return
  clearTimeout(call.watchdog)
  call = null
  listener.reset()
  speechSynthesis.cancel()
  callScreen.hidden = true
  form.hidden = false
  if (reason) notice(reason)
  emit('office:call', null)
  shown = ''
  render()
}

async function submit() {
  const text = input.value.trim()
  if (!text || sendButton.disabled) return
  input.value = ''
  if (!(await deliver(text)) && !input.value) input.value = text
}

model.addEventListener('change', chooseModel)
form.addEventListener('submit', event => {
  event.preventDefault()
  submit()
})
input.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return
  event.preventDefault()
  submit()
})
windowBox.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return
  event.stopPropagation()
  if (!call) closeChat()
})

document.getElementById('office-chat-open').addEventListener('click', () => openChat(selected))
addEventListener('office:duty-open', () => chatId && !call && closeChat())
addEventListener('office:select', event => (selected = event.detail?.id ?? null))
addEventListener('office:chat', event => {
  const { id, name } = event.detail
  names.set(id, name)
  openChat(id)
})
addEventListener('office:agents', event => {
  for (const agent of event.detail) {
    names.set(agent.id, agent.name)
    details.set(agent.id, agent)
  }
  if (chatId) {
    showModel()
    title.textContent = nameOf(chatId)
    orb.textContent = nameOf(chatId).slice(0, 2)
  }
})
addEventListener('office:removed', event => {
  if (chatId && event.detail.includes(chatId)) closeChat()
})
addEventListener('pagehide', () => endCall())
