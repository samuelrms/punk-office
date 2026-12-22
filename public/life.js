const CHATTY = new Set(['meeting', 'idle'])
const SEATED_WORK = new Set(['type', 'read', 'sit'])
const EARSHOT = 4.2
const TURN = 3.4
const STRETCH = 3.2

export const still = matchMedia('(prefers-reduced-motion: reduce)')

const arm = () => ({ lift: 0, turn: 0, spread: 0, bend: 0, wrist: 0, tap: 0 })
export const frame = { arms: [arm(), arm()], lean: 0, headX: 0, headY: 0, swivel: 0, mouth: 1 }

export function noise(value) {
  const spread = Math.sin(value * 12.9898) * 43758.5453
  return spread - Math.floor(spread)
}

export function temper(seed) {
  return {
    offset: (seed % 9973) / 97,
    breath: 1.5 + noise(seed % 613) * 0.7,
    blink: 2.6 + noise(seed % 419) * 3,
    gaze: 2.4 + noise(seed % 283) * 2.2,
    stretch: 34 + noise(seed % 167) * 32,
    pace: 0.85 + noise(seed % 89) * 0.3,
  }
}

function wander(clock, seed) {
  const step = Math.floor(clock)
  const blend = Math.min(1, (clock - step) * 4)
  const from = noise(step - 1 + (seed % 101)) * 2 - 1
  const to = noise(step + (seed % 101)) * 2 - 1
  return from + (to - from) * blend
}

export function blinking(person, time) {
  if (still.matches) return false
  const { blink, offset } = person.temper
  return (time + offset) % blink < 0.14
}

export function breathing(person, time) {
  if (still.matches) return 0
  const { breath, offset } = person.temper
  return Math.sin(time * breath + offset)
}

function work(person, time) {
  const { seed, room, temper } = person
  const [left, right] = frame.arms
  const clock = time * temper.pace + temper.offset
  const mood = noise(Math.floor(clock / 4.5) + (seed % 577))
  const quiet = still.matches

  if (person.pose === 'read') {
    if (quiet) return
    const flip = (clock % 7.5) / 0.9
    if (flip < 1) {
      right.lift -= Math.sin(flip * Math.PI) * 0.35
      right.spread -= Math.sin(flip * Math.PI) * 0.45
    }
    frame.headY = Math.sin(clock * 1.3) * 0.12
    frame.headX += Math.sin(clock * 0.4) * 0.06
    return
  }

  if (room === 'thinking' && mood < 0.55) {
    right.lift = -0.95
    right.bend = -2
    right.spread = -0.28
    frame.lean -= 0.1
    frame.headX = -0.12
    frame.headY = quiet ? 0 : wander(clock / 2.2, seed) * 0.3
    frame.swivel = quiet ? 0 : Math.sin(clock * 0.55) * 0.32
    return
  }

  if (room === 'running' && mood < 0.6) {
    frame.lean -= 0.2
    frame.headX -= 0.08
    for (let i = 0; i < 2; i++) {
      frame.arms[i].lift = -0.3
      frame.arms[i].bend = -0.95
    }
    frame.swivel = quiet ? 0 : Math.sin(clock * 0.45) * 0.24
    return
  }

  const mouse = room === 'external' ? mood < 0.6 : mood < 0.18
  if (mouse) {
    right.spread = 0.3
    right.bend = -0.9 + (quiet ? 0 : Math.sin(clock * 2.3) * 0.05)
    right.tap = quiet ? 0 : Math.max(0, Math.sin(clock * 5.1)) ** 8
  }
  if (quiet) return
  const burst = noise(Math.floor(clock / 1.4) + (seed % 211)) > 0.22
  if (!burst) {
    frame.swivel = Math.sin(clock * 0.6) * 0.07
    return
  }
  for (let i = 0; i < 2; i++) {
    if (mouse && i) continue
    const hand = frame.arms[i]
    hand.bend += Math.sin(clock * 15 + i * 2.4) * 0.07
    hand.spread += Math.sin(clock * 3.1 + i * 1.9) * 0.07
    hand.wrist = Math.sin(clock * 17 + i * Math.PI) * 0.16
    hand.tap = 1
  }
}

function chat(person, time) {
  const { partner, group, body } = person
  if (!partner || !partner.settled || partner.room !== person.room || !partner.group.visible) return false
  const dx = partner.group.position.x - group.position.x
  const dz = partner.group.position.z - group.position.z
  const gap = Math.atan2(dx, dz) - body.rotation.y
  const toward = Math.atan2(Math.sin(gap), Math.cos(gap))
  const turned = Math.max(-1.25, Math.min(1.25, toward))
  if (person.pose === 'sit') frame.swivel = turned * 0.45
  else if (person.pose === 'drink') frame.swivel = turned * 0.4
  frame.headY = Math.max(-1.1, Math.min(1.1, toward - frame.swivel))
  if (still.matches) return true
  const first = person.seed > partner.seed
  const clock = time + ((person.seed % 1009) + (partner.seed % 1009)) / 61
  const speaking = (Math.floor(clock / TURN) % 2 === 0) === first
  if (speaking) {
    frame.mouth = 1 + Math.abs(Math.sin(time * 11 + person.seed % 7)) * 3.2
    frame.headX += Math.sin(clock * 4.2) * 0.07
    const hand = frame.arms[0]
    if (noise(Math.floor(clock / TURN) + (person.seed % 331)) > 0.25) {
      hand.lift = -0.75 + Math.sin(clock * 3.3) * 0.22
      hand.bend = -1.45 + Math.sin(clock * 4.7) * 0.3
      hand.spread = -0.28 + Math.sin(clock * 2.1) * 0.18
    }
  } else if (noise(Math.floor(clock / 1.7) + (person.seed % 131)) > 0.6) {
    frame.headX += Math.max(0, Math.sin(clock * 7)) * 0.16
  }
  return true
}

function stretch(person, time) {
  if (still.matches || !SEATED_WORK.has(person.pose)) return
  const { stretch: every, offset } = person.temper
  const at = (time + offset * 3) % every
  if (at > STRETCH) return
  const reach = Math.sin((at / STRETCH) * Math.PI) ** 0.5
  for (let i = 0; i < 2; i++) {
    const hand = frame.arms[i]
    const side = i ? 1 : -1
    hand.lift += (-2.75 - hand.lift) * reach
    hand.bend += (-0.35 - hand.bend) * reach
    hand.spread += (side * 0.42 - hand.spread) * reach
    hand.wrist = 0
    hand.tap = 0
  }
  frame.lean += (-0.24 - frame.lean) * reach
  frame.headX += (-0.3 - frame.headX) * reach
}

function raise(person, time) {
  const hand = frame.arms[0]
  const wave = still.matches ? 0 : Math.sin(time * 5.5 * person.temper.pace + person.temper.offset)
  hand.lift = -2.9
  hand.turn = 0
  hand.spread = -0.3 + wave * 0.16
  hand.bend = -0.25 - wave * 0.2
  hand.wrist = 0
  hand.tap = 0
}

export function act(person, time, rest, settled) {
  const { seed, pose, temper } = person
  for (let i = 0; i < 2; i++) {
    const hand = frame.arms[i]
    hand.lift = rest.shoulder
    hand.bend = rest.elbow
    hand.spread = (i ? 1 : -1) * rest.spread
    hand.turn = hand.wrist = hand.tap = 0
  }
  frame.lean = rest.lean
  frame.headX = rest.head
  frame.headY = 0
  frame.swivel = 0
  frame.mouth = 1
  if (!settled) return

  const quiet = still.matches
  const clock = time / temper.gaze + temper.offset
  const reach = pose === 'type' || pose === 'read' ? 0.2 : 0.65
  frame.headY = quiet ? 0 : wander(clock, seed) * reach
  if (!quiet && pose !== 'type' && pose !== 'read') frame.headX += wander(clock * 0.7 + 19, seed) * 0.07

  if (person.room === 'waiting') {
    frame.headX = -0.16
    raise(person, time)
    return
  }
  if (pose === 'type' || pose === 'read') work(person, time)
  else if (CHATTY.has(person.room)) chat(person, time)
  if (!quiet && (pose === 'sit' || pose === 'read') && !frame.swivel) frame.swivel = Math.sin(time * 0.5 * temper.pace + temper.offset) * 0.14
  stretch(person, time)
}

export function pair(people) {
  const free = []
  for (const person of people) {
    person.partner = null
    if (person.group.visible && CHATTY.has(person.room)) free.push(person)
  }
  for (const person of free) {
    if (person.partner) continue
    let nearest = null
    let best = EARSHOT
    for (const other of free) {
      if (other === person || other.partner || other.room !== person.room) continue
      const distance = Math.hypot(other.seat.x - person.seat.x, other.seat.z - person.seat.z)
      if (distance < best) [nearest, best] = [other, distance]
    }
    if (!nearest) continue
    person.partner = nearest
    nearest.partner = person
  }
}
