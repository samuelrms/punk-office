const between = (low, high) => low + Math.random() * (high - low)
const pick = list => list[Math.floor(Math.random() * list.length)]

export function createKit(context) {
  function noise(seconds, brown) {
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * seconds), context.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      const sample = Math.random() * 2 - 1
      if (brown) last = (last + sample * 0.02) / 1.02
      data[i] = brown ? last * 3.5 : sample
    }
    return buffer
  }

  const white = noise(2, false)
  const brown = noise(5, true)

  const gain = (value, output) => {
    const node = context.createGain()
    node.gain.value = value
    node.connect(output)
    return node
  }

  const filter = (type, frequency, q, output) => {
    const node = context.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.Q.value = q
    node.connect(output)
    return node
  }

  function loop(buffer, output) {
    const source = context.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.connect(output)
    source.start(0, Math.random() * buffer.duration)
  }

  function hum(wave, frequency, level, output) {
    const source = context.createOscillator()
    source.type = wave
    source.frequency.value = frequency
    source.connect(gain(level, output))
    source.start()
  }

  function wobble(param, rate, depth) {
    const source = context.createOscillator()
    source.frequency.value = rate
    const amount = context.createGain()
    amount.gain.value = depth
    source.connect(amount).connect(param)
    source.start()
  }

  function envelope(output, start, peak, attack, length) {
    const node = gain(0, output)
    node.gain.setValueAtTime(0.0001, start)
    node.gain.exponentialRampToValueAtTime(peak, start + attack)
    node.gain.exponentialRampToValueAtTime(0.0001, start + length)
    return node
  }

  function burst(output, start, { type, frequency, to, q, peak, length, attack = 0.002, buffer = white }) {
    const source = context.createBufferSource()
    source.buffer = buffer
    const shape = filter(type, frequency, q, envelope(output, start, peak, attack, length))
    if (to) {
      shape.frequency.setValueAtTime(frequency, start)
      shape.frequency.exponentialRampToValueAtTime(to, start + length)
    }
    source.connect(shape)
    source.start(start, Math.random() * Math.max(0, buffer.duration - length - 0.05))
    source.stop(start + length + 0.02)
  }

  function tone(output, start, { wave = 'sine', frequency, to, peak, length, attack = 0.01, through }) {
    const source = context.createOscillator()
    source.type = wave
    source.frequency.setValueAtTime(frequency, start)
    if (to) source.frequency.exponentialRampToValueAtTime(to, start + length)
    const end = envelope(output, start, peak, attack, length)
    source.connect(through ? filter(through.type, through.frequency, through.q, end) : end)
    source.start(start)
    source.stop(start + length + 0.02)
  }

  return { context, white, brown, gain, filter, loop, hum, wobble, envelope, burst, tone }
}

function library({ brown, loop, filter, gain, burst, tone }) {
  return {
    bed(out) {
      loop(brown, filter('lowpass', 220, 0.5, gain(0.09, out)))
    },
    events: [
      { every: () => 1, play: (out, at) => burst(out, at, { type: 'bandpass', frequency: Math.round(at) % 2 ? 2100 : 1500, q: 9, peak: 0.5, length: 0.03 }) },
      { every: () => between(4, 10), play: (out, at) => {
        burst(out, at, { type: 'bandpass', frequency: 1400, to: 5200, q: 0.8, peak: 0.16, length: 0.32, attack: 0.12 })
        burst(out, at + 0.34, { type: 'highpass', frequency: 3000, q: 0.7, peak: 0.1, length: 0.07 })
      } },
      { every: () => between(14, 30), play: (out, at) => tone(out, at, { wave: 'sawtooth', frequency: between(90, 130), to: between(150, 190), peak: 0.04, length: 0.45, attack: 0.15, through: { type: 'bandpass', frequency: 700, q: 6 } }) },
    ],
  }
}

function code({ hum, white, loop, filter, gain, burst, tone }) {
  return {
    bed(out) {
      hum('sine', 60, 0.03, out)
      hum('sine', 120, 0.018, out)
      loop(white, filter('bandpass', 850, 1.4, gain(0.022, out)))
    },
    events: [
      { every: () => between(0.8, 3.5), play: (out, at) => {
        burst(out, at, { type: 'bandpass', frequency: 2600, q: 3, peak: 0.2, length: 0.018 })
        burst(out, at + 0.11, { type: 'bandpass', frequency: 2200, q: 3, peak: 0.15, length: 0.018 })
      } },
      { every: () => between(6, 14), play: (out, at) => {
        const root = pick([523, 587, 698])
        ;[1, 1.25, 1.5, 2].forEach((ratio, i) => tone(out, at + i * 0.09, { wave: 'square', frequency: root * ratio, peak: 0.025, length: 0.16 }))
      } },
    ],
  }
}

function terminal({ hum, white, loop, filter, gain, wobble, burst, tone }) {
  return {
    bed(out) {
      const rush = filter('bandpass', 520, 0.45, gain(0.11, out))
      loop(white, rush)
      wobble(rush.frequency, 0.13, 60)
      loop(white, filter('highpass', 5200, 0.7, gain(0.012, out)))
      hum('sine', 2150, 0.004, out)
      hum('triangle', 98, 0.035, out)
    },
    events: [
      { every: () => between(0.7, 2.6), play: (out, at) => {
        const count = Math.floor(between(3, 10))
        for (let i = 0; i < count; i++) burst(out, at + i * between(0.035, 0.05), { type: 'bandpass', frequency: between(3000, 6000), q: 5, peak: 0.16, length: 0.014 })
      } },
      { every: () => between(3, 8), play: (out, at) => {
        const frequency = pick([880, 1175, 1568])
        tone(out, at, { wave: 'square', frequency, peak: 0.04, length: 0.09 })
        tone(out, at + 0.13, { wave: 'square', frequency, peak: 0.04, length: 0.09 })
      } },
    ],
  }
}

function desks({ hum, brown, loop, filter, gain, burst, tone }) {
  return {
    bed(out) {
      hum('sine', 110, 0.022, out)
      hum('sine', 110.6, 0.022, out)
      hum('sine', 164.8, 0.012, out)
      loop(brown, filter('lowpass', 500, 0.5, gain(0.03, out)))
    },
    events: [
      { every: () => between(2.5, 6), play: (out, at) => {
        const strokes = Math.floor(between(4, 11))
        for (let i = 0; i < strokes; i++) burst(out, at + i * 0.13, { type: 'bandpass', frequency: between(3200, 4600), to: between(2000, 3000), q: 2.2, peak: between(0.08, 0.16), length: between(0.07, 0.11), attack: 0.02 })
      } },
      { every: () => between(5, 12), play: (out, at) => {
        for (let i = 0; i < 4; i++) tone(out, at + i * 0.19, { wave: 'triangle', frequency: 310, to: 190, peak: 0.14, length: 0.05, attack: 0.002 })
      } },
    ],
  }
}

function meeting({ brown, loop, filter, gain, tone }) {
  const talk = (base, formant) => (out, at) => {
    let time = at
    const syllables = Math.floor(between(3, 11))
    for (let i = 0; i < syllables; i++) {
      const length = between(0.09, 0.22)
      tone(out, time, { wave: 'sawtooth', frequency: base * between(0.85, 1.25), to: base * between(0.8, 1.15), peak: between(0.28, 0.5), length, attack: 0.035, through: { type: 'bandpass', frequency: formant * between(0.7, 1.45), q: 5 } })
      time += length * between(0.85, 1.25)
    }
  }
  return {
    bed(out) {
      loop(brown, filter('bandpass', 420, 0.8, gain(0.1, out)))
    },
    events: [
      { every: () => between(1.4, 3.6), play: talk(112, 620) },
      { every: () => between(2, 4.5), play: talk(205, 860) },
      { every: () => between(3.5, 8), play: talk(150, 520) },
    ],
  }
}

function network({ hum, white, loop, filter, gain, wobble, tone }) {
  return {
    bed(out) {
      const air = filter('bandpass', 1900, 7, gain(0.05, out))
      loop(white, air)
      wobble(air.frequency, 0.21, 800)
      loop(white, filter('highpass', 3500, 0.7, gain(0.01, out)))
      hum('sine', 440, 0.004, out)
    },
    events: [
      { every: () => between(2, 5), play: (out, at) => {
        const count = Math.floor(between(8, 22))
        for (let i = 0; i < count; i++) tone(out, at + i * 0.045, { frequency: pick([1200, 2200]), peak: 0.12, length: 0.04, attack: 0.004 })
      } },
      { every: () => between(6, 13), play: (out, at) => {
        tone(out, at, { frequency: 350, to: 2400, peak: 0.07, length: 0.5, attack: 0.05 })
        tone(out, at + 0.55, { frequency: 2400, to: 700, peak: 0.05, length: 0.4, attack: 0.05 })
      } },
    ],
  }
}

function lobby({ brown, loop, filter, gain, tone }) {
  const chords = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2]]
  let step = 0
  let beat = 0
  return {
    bed(out) {
      loop(brown, filter('lowpass', 300, 0.5, gain(0.04, out)))
    },
    events: [
      { every: () => 0.42, play: (out, at) => {
        const chord = chords[step % chords.length]
        tone(out, at, { frequency: chord[[0, 1, 2, 3, 2, 1][beat % 6]] * 2, peak: 0.07, length: 0.7, attack: 0.02 })
        if (beat % 6 === 0) tone(out, at, { wave: 'triangle', frequency: chord[0] / 2, peak: 0.1, length: 2.2, attack: 0.08 })
        beat++
        if (beat % 6 === 0) step++
      } },
    ],
  }
}

function kitchen({ hum, brown, loop, filter, gain, wobble, tone }) {
  return {
    bed(out) {
      const compressor = gain(1, out)
      hum('sine', 100, 0.03, compressor)
      hum('sawtooth', 100, 0.012, filter('lowpass', 420, 0.7, compressor))
      wobble(compressor.gain, 0.07, 0.6)
      loop(brown, filter('lowpass', 800, 0.5, gain(0.025, out)))
    },
    events: [
      { every: () => between(1.5, 5), play: (out, at) => {
        const frequency = between(2300, 3100)
        for (const [delay, peak] of [[0, 0.22], [0.09, 0.12]]) {
          tone(out, at + delay, { frequency, peak, length: 0.22, attack: 0.002 })
          tone(out, at + delay, { frequency: frequency * 2.71, peak: peak / 3, length: 0.1, attack: 0.002 })
        }
      } },
      { every: () => between(6, 14), play: (out, at) => {
        ;[392, 523, 659, 784, 1047, 784].forEach((frequency, i) => tone(out, at + i * 0.07, { wave: 'square', frequency, peak: 0.07, length: 0.07, attack: 0.003 }))
      } },
    ],
  }
}

function fire({ brown, white, loop, filter, gain, burst }) {
  return {
    bed(out) {
      loop(brown, filter('lowpass', 380, 0.5, gain(0.16, out)))
      loop(white, filter('bandpass', 2600, 0.6, gain(0.012, out)))
    },
    events: [
      { every: () => -Math.log(1 - Math.random()) / 9, play: (out, at) => burst(out, at, Math.random() < 0.08
        ? { type: 'bandpass', frequency: between(500, 1300), q: 2.5, peak: between(0.5, 0.9), length: between(0.03, 0.07), attack: 0.001 }
        : { type: 'highpass', frequency: between(1800, 5200), q: 0.8, peak: between(0.04, 0.3), length: between(0.008, 0.025), attack: 0.001 }) },
    ],
  }
}

function overview({ brown, white, hum, loop, filter, gain, wobble, burst, tone }) {
  return {
    bed(out) {
      loop(brown, filter('lowpass', 170, 0.7, gain(0.16, out)))
      loop(white, filter('lowpass', 650, 0.4, gain(0.022, out)))
      const gust = filter('bandpass', 480, 1.6, gain(0.022, out))
      loop(white, gust)
      wobble(gust.frequency, 0.09, 220)
      hum('sawtooth', 120, 0.012, filter('bandpass', 1900, 2.5, out))
    },
    events: [
      { every: () => between(7, 16), play: (out, at) => burst(out, at, { type: 'lowpass', frequency: between(250, 400), to: between(900, 1500), q: 0.9, peak: between(0.2, 0.36), length: between(2.2, 3.6), attack: 1.3, buffer: brown }) },
      { every: () => between(20, 45), play: (out, at) => {
        for (const delay of [0, 0.32]) tone(out, at + delay, { wave: 'sawtooth', frequency: 430, to: 250, peak: 0.06, length: 0.17, attack: 0.012, through: { type: 'bandpass', frequency: 900, q: 3 } })
      } },
      { every: () => between(35, 75), play: (out, at) => {
        for (let i = 0; i < 6; i++) tone(out, at + i * 0.6, { wave: 'triangle', frequency: i % 2 ? 620 : 830, peak: 0.03, length: 0.6, attack: 0.1, through: { type: 'lowpass', frequency: 1500, q: 0.7 } })
      } },
      { every: () => between(16, 34), play: (out, at) => {
        for (const ring of [0, 0.9]) for (let i = 0; i < 8; i++) tone(out, at + ring + i * 0.05, { frequency: i % 2 ? 1320 : 1100, peak: 0.022, length: 0.05, attack: 0.004 })
      } },
    ],
  }
}

const stage = () => ({ bed() {}, events: [] })

export const SOUNDSCAPES = { stage, overview, reading: library, coding: code, running: terminal, thinking: desks, meeting, external: network, waiting: lobby, idle: kitchen, smoking: fire }

export const VOICES = {
  bark({ tone, burst }, out, at) {
    const pitch = between(0.75, 1.35)
    for (let i = 0; i < 2; i++) {
      tone(out, at + i * 0.19, { wave: 'sawtooth', frequency: 420 * pitch, to: 190 * pitch, peak: 0.34, length: 0.13, attack: 0.008, through: { type: 'bandpass', frequency: 900 * pitch, q: 2 } })
      burst(out, at + i * 0.19, { type: 'bandpass', frequency: 1100 * pitch, q: 1.2, peak: 0.18, length: 0.07 })
    }
  },
  meow({ tone }, out, at) {
    const pitch = between(0.85, 1.25)
    tone(out, at, { wave: 'sawtooth', frequency: 520 * pitch, to: 840 * pitch, peak: 0.16, length: 0.24, attack: 0.07, through: { type: 'bandpass', frequency: 1500, q: 3 } })
    tone(out, at + 0.2, { wave: 'sawtooth', frequency: 830 * pitch, to: 430 * pitch, peak: 0.18, length: 0.42, attack: 0.02, through: { type: 'bandpass', frequency: 1100, q: 3 } })
  },
  purr({ burst, brown }, out, at) {
    for (let i = 0; i < 34; i++) burst(out, at + i * 0.042, { type: 'lowpass', frequency: 420, q: 1, peak: i % 17 < 9 ? 0.5 : 0.3, length: 0.034, attack: 0.008, buffer: brown })
  },
  hiss({ burst }, out, at) {
    burst(out, at, { type: 'highpass', frequency: 3800, to: 2600, q: 0.8, peak: 0.34, length: 0.75, attack: 0.05 })
  },
  chirp({ tone }, out, at) {
    const root = between(2300, 2900)
    for (let i = 0; i < 3; i++) tone(out, at + i * 0.11, { frequency: root, to: root * between(1.25, 1.6), peak: 0.11, length: 0.075, attack: 0.006 })
  },
  whistle({ tone }, out, at) {
    const root = between(1500, 1900)
    ;[[1, 1.5, 0.22], [1.5, 1.2, 0.14], [1.2, 1.9, 0.3]].reduce((time, [from, to, length]) => {
      tone(out, time, { frequency: root * from, to: root * to, peak: 0.1, length, attack: 0.02 })
      return time + length + 0.04
    }, at)
  },
  bleat({ tone }, out, at) {
    const pitch = between(0.9, 1.2)
    for (let i = 0; i < 7; i++) tone(out, at + i * 0.075, { wave: 'sawtooth', frequency: (i % 2 ? 430 : 480) * pitch, peak: 0.15 - i * 0.012, length: 0.09, attack: 0.012, through: { type: 'bandpass', frequency: 1250, q: 2.5 } })
  },
  moo({ tone }, out, at) {
    const pitch = between(0.85, 1.1)
    tone(out, at, { wave: 'sawtooth', frequency: 105 * pitch, to: 150 * pitch, peak: 0.3, length: 0.65, attack: 0.18, through: { type: 'lowpass', frequency: 600, q: 4 } })
    tone(out, at + 0.55, { wave: 'sawtooth', frequency: 150 * pitch, to: 90 * pitch, peak: 0.34, length: 0.9, attack: 0.08, through: { type: 'lowpass', frequency: 520, q: 4 } })
  },
  crash({ burst, tone }, out, at) {
    burst(out, at + 0.4, { type: 'highpass', frequency: 2400, q: 0.9, peak: 0.3, length: 0.18 })
    for (const frequency of [1870, 2630, 3490]) tone(out, at + 0.4, { frequency, peak: 0.09, length: 0.22, attack: 0.002 })
  },
}

const STEP = 60 / 132 / 2
const ROOTS = [82.4, 82.4, 98, 110, 82.4, 82.4, 130.8, 110]
const SHOUTS = [2, 3, 2.67, 2]

export function createBand({ brown, white, tone, burst }) {
  let next = 0
  let step = 0

  const parts = {
    drums(out, at, beat) {
      if (beat % 4 === 0 || beat === 3) tone(out, at, { frequency: 140, to: 45, peak: 0.6, length: 0.16, attack: 0.003 })
      if (beat % 4 === 2) {
        burst(out, at, { type: 'bandpass', frequency: 1900, q: 0.8, peak: 0.42, length: 0.14 })
        tone(out, at, { wave: 'triangle', frequency: 230, to: 150, peak: 0.2, length: 0.09, attack: 0.002 })
      }
      burst(out, at, { type: 'highpass', frequency: 7000, q: 0.7, peak: beat % 2 ? 0.09 : 0.15, length: 0.04, buffer: white })
    },
    bass(out, at, beat, root) {
      tone(out, at, { wave: 'sawtooth', frequency: root * (beat === 7 ? 1.5 : 1), peak: 0.26, length: STEP * 0.9, attack: 0.008, through: { type: 'lowpass', frequency: 420, q: 2 } })
    },
    guitar(out, at, beat, root) {
      if (beat === 1 || beat === 5) return
      const length = beat % 4 === 0 ? STEP * 1.7 : STEP * 0.6
      for (const ratio of [2, 2.996, 4.01]) tone(out, at, { wave: 'sawtooth', frequency: root * ratio, peak: 0.075, length, attack: 0.006, through: { type: 'bandpass', frequency: 1300, q: 0.8 } })
    },
    vocal(out, at, beat, root, bar) {
      if (bar % 4 < 2 || (beat !== 0 && beat !== 3 && beat !== 6)) return
      const pitch = root * SHOUTS[(bar + beat) % SHOUTS.length] * 2
      for (const [frequency, q] of [[800, 6], [1250, 8]]) tone(out, at, { wave: 'sawtooth', frequency: pitch, to: pitch * 0.92, peak: 0.22, length: STEP * (beat === 6 ? 1.8 : 1.1), attack: 0.02, through: { type: 'bandpass', frequency, q } })
      burst(out, at, { type: 'bandpass', frequency: 900, q: 2, peak: 0.05, length: 0.12, buffer: brown })
    },
  }

  return (out, now, playing) => {
    if (next < now - 0.5) next = now + 0.05
    while (next < now + 0.25) {
      const beat = step % 8
      const bar = Math.floor(step / 8)
      const root = ROOTS[bar % ROOTS.length]
      for (const name of playing) parts[name]?.(out, Math.max(next, now), beat, root, bar)
      next += STEP
      step++
    }
  }
}
