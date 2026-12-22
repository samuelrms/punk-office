import { createKit, createBand, SOUNDSCAPES, VOICES } from './ambience.js'
import { ROOMS, HALF, GATE_Z, STAGE } from './nav.js'

const KEY = 'office-sound'
const DEFAULT_VOLUME = 0.6
const MAX_TYPISTS = 6
const HORIZON = 0.1
const OUTDOORS = ['overview', 'smoking']

const onStage = (x, z) => Math.abs(x - STAGE.x) < STAGE.w / 2 && Math.abs(z - STAGE.z) < STAGE.d / 2
const whereabouts = (x, z) => (z > GATE_Z ? 'smoking' : onStage(x, z) ? 'stage' : Object.keys(ROOMS).find(key => Math.abs(x - ROOMS[key].x) < HALF && Math.abs(z - ROOMS[key].z) < HALF))

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value))
const between = (low, high) => low + Math.random() * (high - low)

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(KEY))
    return { on: value?.on === true, volume: Number.isFinite(value?.volume) ? clamp(value.volume) : DEFAULT_VOLUME }
  } catch {
    return { on: false, volume: DEFAULT_VOLUME }
  }
}

const style = document.createElement('style')
style.textContent = `
  #office-sound { display: flex; align-items: center; gap: 12px; }
  #office-sound input { flex: 1; min-width: 0; margin: 0; }
  #office-sound input:disabled { opacity: .4; }
  html body .office-column #office-sound button, html body .office-column .office-sound-toggle { flex: none; min-height: 28px; padding: 4px 12px; font-size: 10px; white-space: nowrap; }
  html body .office-column .office-sound-toggle[aria-pressed="true"] { border-color: var(--office-mustard); color: var(--office-mustard); }
  html body .office-column .office-sound-toggle[aria-pressed="true"]:hover { color: var(--office-ink); }
  @media (max-width: 760px), (pointer: coarse) and (max-height: 500px) {
    #office-sound { min-height: 44px; }
    #office-sound::before { content: "Volume"; font: 800 13px system-ui, sans-serif; color: var(--office-muted); }
    html body .office-column .office-sound-toggle { min-height: 44px; font-size: 11px; }
    html #office-sound input { height: 44px; }
  }
`
document.head.append(style)

export function createSound({ camera, focus }) {
  const saved = read()
  let { on, volume } = saved
  let calling = false
  let context = null
  let master = null
  let ambience = null
  let kit = null
  let channels = null
  let rainfall = null
  let raining = false
  let nextBrew = 0
  let nextDistant = 0
  let distant = null
  let nextMix = 0
  let waiting = null
  const typists = new WeakMap()
  const voiced = {}
  let playing = []
  let band = null
  let amp = null

  const button = Object.assign(document.createElement('button'), { type: 'button', className: 'office-sound-toggle' })
  const slider = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 100, step: 1, value: Math.round(volume * 100) })
  slider.setAttribute('aria-label', 'Volume do som ambiente')
  const row = Object.assign(document.createElement('div'), { id: 'office-sound' })
  row.append(button, slider)
  document.getElementById('office-foot').before(row)

  const phone = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)')
  function arrange() {
    const bar = document.querySelector('.office-sheet-bar')
    if (phone.matches && bar) {
      bar.lastElementChild.before(button)
      bar.after(row)
    } else {
      row.prepend(button)
      document.getElementById('office-foot').before(row)
    }
  }
  addEventListener('DOMContentLoaded', arrange)
  phone.addEventListener('change', arrange)

  const store = () => localStorage.setItem(KEY, JSON.stringify({ on, volume }))
  const level = () => volume * volume * 1.5

  function paint() {
    const pending = on && !context
    button.textContent = pending ? 'Ativar som' : on ? 'Som ligado' : 'Som mudo'
    button.setAttribute('aria-pressed', String(on && !pending))
    button.title = calling ? 'Som pausado durante a chamada' : on ? 'Desligar o som do escritório' : 'Ligar o som do escritório'
    slider.disabled = !on
  }

  function build() {
    context = new AudioContext()
    kit = createKit(context)
    const limiter = context.createDynamicsCompressor()
    limiter.connect(context.destination)
    master = kit.gain(level(), limiter)
    ambience = kit.gain(1, master)
    channels = new Map(Object.entries(SOUNDSCAPES).map(([key, soundscape]) => {
      const input = kit.gain(0, ambience)
      const { bed, events } = soundscape(kit)
      bed(input)
      return [key, { input, weight: 0, events: events.map(event => ({ ...event, next: 0 })) }]
    }))
    rainfall = OUTDOORS.map(key => {
      const tap = kit.gain(raining ? 1 : 0, channels.get(key).input)
      kit.loop(kit.white, kit.filter('highpass', 900, 0.5, kit.filter('lowpass', 7000, 0.5, kit.gain(0.09, tap))))
      return tap
    })
    amp = kit.gain(0, ambience)
    band = createBand(kit)
    distant = kit.filter('lowpass', 1600, 0.5, kit.gain(0.6, channels.get('overview').input))
  }

  function apply() {
    paint()
    if (!context) return
    if (on && !calling) context.resume()
    else context.suspend()
  }

  function unlock() {
    if (!on) return
    if (!context) build()
    apply()
  }

  for (const type of ['pointerup', 'click', 'keydown']) {
    addEventListener(type, event => {
      if (event.target !== button && (!context || context.state !== 'running') && !calling) unlock()
    }, true)
  }

  button.addEventListener('click', () => {
    if (on && !context) return unlock()
    on = !on
    store()
    if (on) unlock()
    apply()
  })

  slider.addEventListener('input', () => {
    volume = slider.value / 100
    store()
    if (!context) return unlock()
    master.gain.setTargetAtTime(level(), context.currentTime, 0.03)
  })

  function chime() {
    if (!context || context.state !== 'running') return
    const now = context.currentTime
    for (const [delay, frequency] of [[0, 660], [0.16, 990]]) {
      kit.tone(master, now + delay, { wave: 'triangle', frequency, peak: 0.3, length: 0.55 })
      kit.tone(master, now + delay, { wave: 'sine', frequency: frequency * 2, peak: 0.07, length: 0.3 })
    }
  }

  addEventListener('office:agents', ({ detail }) => {
    if (waiting && !detail.length) return
    const next = new Set(detail.filter(agent => agent.activity === 'waiting').map(agent => agent.id))
    const arrived = waiting && [...next].some(id => !waiting.has(id))
    waiting = next
    if (arrived && on && !calling) chime()
  })

  addEventListener('office:weather', ({ detail }) => {
    raining = detail?.raining === true
    for (const tap of rainfall ?? []) tap.gain.setTargetAtTime(raining ? 1 : 0, context.currentTime, 1.5)
  })

  addEventListener('office:band', ({ detail }) => (playing = detail))

  addEventListener('office:pet', ({ detail: { sound, x, z } }) => {
    if (!context || context.state !== 'running' || document.hidden) return
    const active = focus.key ?? 'overview'
    if (focus.key && whereabouts(x, z) !== active) return
    const now = context.currentTime
    if ((voiced[sound] ?? 0) > now || (!focus.key && (voiced.any ?? 0) > now)) return
    voiced[sound] = now + (focus.key ? 0.5 : 1.6)
    voiced.any = now + 0.7
    const out = kit.gain(focus.key ? 0.75 : 0.34, channels.get(active).input)
    VOICES[sound]?.(kit, out, now + 0.02)
    setTimeout(() => out.disconnect(), 3000)
  })

  addEventListener('office:lightning', () => {
    const active = focus.key ?? 'overview'
    if (!context || context.state !== 'running' || !OUTDOORS.includes(active)) return
    kit.burst(channels.get(active).input, context.currentTime + between(0.3, 1.6), { type: 'lowpass', frequency: 320, to: 70, q: 0.7, peak: 0.8, length: between(2.5, 4), attack: 0.08, buffer: kit.brown })
  })

  addEventListener('office:call', ({ detail }) => {
    calling = Boolean(detail)
    apply()
  })

  document.addEventListener('visibilitychange', () => ambience?.gain.setTargetAtTime(document.hidden ? 0 : 1, context.currentTime, 0.05))

  function mix(now) {
    const active = focus.key ?? 'overview'
    const weight = 0.8 + 0.2 * clamp((camera.zoom - 1) / 2.5)
    for (const [key, channel] of channels) {
      channel.weight = key === active ? weight : 0
      channel.input.gain.setTargetAtTime(channel.weight, now, 0.3)
    }
    amp.gain.setTargetAtTime(active === 'stage' ? 0.8 : active === 'overview' ? 0.28 : 0, now, 0.3)
  }

  function atmosphere(now) {
    for (const channel of channels.values()) {
      if (!channel.weight) continue
      for (const event of channel.events) {
        if (event.next < now - 1) event.next = now + Math.random() * Math.min(1.5, event.every())
        while (event.next < now + HORIZON) {
          const at = Math.max(event.next, now)
          event.play(channel.input, at)
          event.next = at + event.every()
        }
      }
    }
  }

  function keystroke(output, start) {
    const space = Math.random() < 0.12
    kit.burst(output, start, { type: 'bandpass', frequency: space ? between(700, 1100) : between(1900, 4200), q: space ? 1.2 : 1.8, peak: space ? 0.3 : between(0.14, 0.26), length: space ? 0.06 : between(0.022, 0.04) })
    kit.burst(output, start + between(0.045, 0.075), { type: 'highpass', frequency: 3500, q: 0.7, peak: 0.05, length: 0.018 })
  }

  function type(people, now) {
    const working = [...people.values()].filter(person => person.group.visible && person.pose === 'type' && person.sit > 0.9 && !person.walking && !person.path.length && !person.onCall)
    if (!focus.key && working.length && now >= nextDistant) {
      const strokes = Math.floor(between(5, 14))
      for (let i = 0; i < strokes; i++) keystroke(distant, now + 0.05 + i * between(0.1, 0.14))
      nextDistant = now + between(2.5, 7)
    }
    for (const person of working.filter(person => person.room === focus.key).slice(0, MAX_TYPISTS)) {
      const next = typists.get(person) ?? now + between(0, 0.8)
      if (next > now + HORIZON) {
        typists.set(person, next)
        continue
      }
      keystroke(channels.get(person.room).input, Math.max(next, now))
      typists.set(person, Math.max(next, now) + (Math.random() < 0.07 ? between(0.5, 1.8) : between(0.08, 0.22)))
    }
  }

  function brew(output, start) {
    kit.tone(output, start, { wave: 'sawtooth', frequency: 92, peak: 0.03, length: 3.2, attack: 0.3 })
    kit.tone(output, start, { wave: 'sine', frequency: 184, peak: 0.05, length: 3.2, attack: 0.3 })
    for (let at = 0.4; at < 3; at += between(0.05, 0.13)) {
      kit.burst(output, start + at, { type: 'bandpass', frequency: between(250, 750), q: 6, peak: between(0.15, 0.4), length: between(0.04, 0.09), attack: 0.01 })
    }
    kit.burst(output, start + 2.9, { type: 'highpass', frequency: 4200, q: 0.7, peak: 0.12, length: 1.3, attack: 0.35 })
  }

  function coffee(people, now) {
    if (now < nextBrew) return
    const drinking = [...people.values()].some(person => person.group.visible && person.room === 'idle' && (person.pose === 'drink' || person.sit > 0.9) && !person.walking && !person.path.length)
    const channel = channels.get('idle')
    if (!drinking || !channel.weight) return
    brew(channel.input, now + 0.05)
    nextBrew = now + between(18, 34)
  }

  paint()

  return {
    animate(people) {
      if (!context || context.state !== 'running' || document.hidden) return
      const now = context.currentTime
      if (now >= nextMix) {
        nextMix = now + 0.1
        mix(now)
      }
      type(people, now)
      atmosphere(now)
      coffee(people, now)
      if (playing.length && (!focus.key || focus.key === 'stage')) band(amp, now, playing)
    },
  }
}
