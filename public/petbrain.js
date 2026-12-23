import { ROOMS, SEATS, FURNITURE, YARD, GATE_Z, LANE } from './nav.js'
import { createGrid, floorHeight } from './petnav.js'

export const SPECIES = {
  bird: { label: 'Calopsita', speed: 0.5, run: 5.5, size: 0.3, grid: 'small', call: ['chirp', 'whistle'], word: 'PIU!' },
  cat: { label: 'Gato', speed: 1.7, run: 4.6, size: 0.42, grid: 'small', call: ['meow'], word: 'MIAU' },
  dog: { label: 'Cachorro', speed: 2, run: 5, size: 0.65, grid: 'small', call: ['bark'], word: 'AU AU!' },
  goat: { label: 'Cabrito', speed: 1.9, run: 4.4, size: 0.55, grid: 'small', call: ['bleat'], word: 'MÉÉÉ' },
  cow: { label: 'Mini vaca', speed: 0.75, run: 1.5, size: 0.9, grid: 'big', call: ['moo'], word: 'MUUU' },
}

export const ROSTER = [
  { key: 'cockatiel1', species: 'bird', name: 'Pipoca', about: 'Calopsita cinza e tagarela. Acha que todo ombro é poleiro.' },
  { key: 'cockatiel2', species: 'bird', name: 'Fubá', about: 'Calopsita clarinha. Segue a outra e briga por cafuné.' },
  { key: 'tricolor', species: 'cat', name: 'Paçoca', about: 'Gata tricolor, mandona. Derruba caneca olhando nos seus olhos.' },
  { key: 'black', species: 'cat', name: 'Breu', about: 'Gato todo preto. Aparece do nada e dorme em qualquer colo.' },
  { key: 'orange', species: 'cat', name: 'Mingau', about: 'Gato amarelinho, guloso e sem um pingo de juízo.' },
  { key: 'blacktan', species: 'dog', name: 'Tobias', about: 'Pequeno, costas pretas, patas beges, pelo médio. Vigia a porta e pede carinho.' },
  { key: 'malinois', species: 'dog', name: 'Malinois', about: 'Elétrica. Corre antes de pensar.' },
  { key: 'golden', species: 'dog', name: 'Golden', about: 'Carente. Faz amizade até com a vaca.' },
  { key: 'goat', species: 'goat', name: 'Cabrito', about: 'Filhote. Pula, mastiga papel e dá cabeçada.' },
  { key: 'cow', species: 'cow', name: 'Mini vaca', about: 'Sem pressa. O corredor é dela.' },
]

export const YARD_SHELTER = { x: YARD.x + 7.6, z: YARD.z - 4.5 }

const DESK_TOP = 1
const between = (low, high) => low + Math.random() * (high - low)
const pick = list => list[Math.floor(Math.random() * list.length)]
const chance = p => Math.random() < p
const angleTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z)

const perches = []
const perch = (kind, x, y, z, who, label) => perches.push({ kind, x, y, z, who: who.split(' '), label, from: null })
for (const [key, items] of Object.entries(FURNITURE)) {
  for (const item of items) {
    if (item.kind === 'sofa') for (const dx of [-1.8, 0, 1.8]) perch('sofa', item.x + dx, 0.58, item.z, 'cat dog goat bird', 'no sofá')
    if (item.kind === 'counter') for (const dx of [-2.3, 1.9]) perch('counter', item.x + dx, 1.15, item.z + 0.15, 'cat bird goat', `no balcão da ${ROOMS[key].label}`)
    if (item.kind === 'shelf') perch('shelf', item.x, 2.64, item.z, 'cat bird', 'em cima da estante')
    if (item.kind === 'rack') perch('rack', item.x, 2.92, item.z, 'cat bird', 'em cima do rack')
    if (item.kind === 'table') for (const a of [0.4, 2.5, 4.6]) perch('table', item.x + Math.cos(a), 1.08, item.z + Math.sin(a), 'cat bird goat', 'na mesa de reunião')
  }
  for (const seat of SEATS[key]) {
    if (!seat.desk) continue
    perch('desk', seat.desk.x - 0.55, DESK_TOP, seat.desk.z + 0.18, 'cat goat bird', `numa mesa (${ROOMS[key].label})`)
    if (key !== 'reading') perch('monitor', seat.desk.x, 1.93, seat.desk.z - 0.28, 'bird', 'em cima de um monitor')
  }
}
for (const [x, z, size] of [[-6, -2.4, 1.3], [-6.9, -1, 0.9], [6.2, 2.4, 1.1], [5.4, -3.6, 0.8]]) perch('crate', YARD.x + x, size - 0.06, YARD.z + z, 'cat bird goat', 'num caixote do fumódromo')

const MUG_ROOMS = ['coding', 'thinking', 'external', 'running']

export function createBrain({ people, emit, still }) {
  const grids = { small: createGrid(0.32), big: createGrid(0.62) }
  const acts = []
  const gestures = new Map()
  const pairs = new Map()
  const mugs = perches.filter(p => p.kind === 'desk' && MUG_ROOMS.some(key => p.label.includes(ROOMS[key].label)))
    .filter((_, i) => i % 3 === 0)
    .map(p => ({ x: p.x + 0.28, y: DESK_TOP, z: p.z + 0.12, fallen: -1, desk: p }))
  let clock = 0
  let scan = 0
  let budget = 0
  let raining = false
  let away = false

  const spawns = [[0, 7.25], [1.2, 7.25], [-7.25, -3], [7.25, 3], [-14.5, -10], [14.5, 4], [-3, 25], [4, 24], [7.25, 14], [-7.25, 12]]
  const spawn = (entry, point) => {
    const kind = SPECIES[entry.species]
    const grid = grids[kind.grid]
    const at = grid.nearest(...point)
    return {
      ...entry, kind, grid,
      x: grid.cellX(at), y: floorHeight(grid.cellX(at), grid.cellZ(at)), z: grid.cellZ(at), yaw: between(-3, 3),
      mode: 'rest', pose: 'stand', t: between(0.5, 3), route: new Float32Array(64), count: 0, step: 0, pace: 0, moving: 0,
      then: null, arc: null, spot: null, host: null, person: null, act: null, cool: 0, urgent: false,
      doing: 'chegando', last: '', mood: 'curioso', lift: 0, carry: false,
    }
  }
  const pets = ROSTER.map((entry, i) => spawn(entry, spawns[i]))

  const seen = p => p && p.group.visible && p.group.parent !== null
  const px = p => p.group.position.x + p.body.position.x
  const pz = p => p.group.position.z + p.body.position.z
  const settled = p => !p.walking && !p.path.length
  const seated = p => settled(p) && p.sit > 0.9
  const taken = (p, self) => pets.some(other => other !== self && (other.person === p || other.host?.p === p))
  const crowd = (filter, self) => {
    const found = []
    for (const p of people()) if (seen(p) && !taken(p, self) && filter(p)) found.push(p)
    return found
  }

  const say = (pet, word = pet.kind.word, sound = pick(pet.kind.call)) => {
    emit('sound', pet, sound)
    emit('emote', pet, word)
  }

  function rest(pet, pose, time, doing) {
    pet.mode = 'rest'
    pet.pose = pose
    pet.t = time
    pet.count = 0
    pet.then = null
    pet.urgent = false
    pet.doing = doing ?? { stand: 'olhando em volta', sit: 'sentado, observando tudo', lie: 'deitado', sleep: 'dormindo', groom: 'se lambendo', graze: 'mastigando alguma coisa', sniff: 'farejando' }[pose] ?? pet.doing
  }

  function go(pet, x, z, then, { run = false, doing = 'passeando', urgent = false } = {}) {
    if (budget <= 0) {
      rest(pet, 'stand', between(0.1, 0.4))
      return false
    }
    budget--
    const count = pet.grid.path(pet.x, pet.z, x, z, pet.route)
    if (!count) {
      rest(pet, 'stand', 1)
      return false
    }
    Object.assign(pet, { mode: 'walk', pose: 'stand', count, step: 0, then, pace: run ? pet.kind.run : pet.kind.speed, doing, urgent, person: null })
    return true
  }

  function leap(pet, x, y, z, then, doing) {
    const flying = pet.species === 'bird'
    const distance = Math.hypot(x - pet.x, z - pet.z)
    pet.arc = { x0: pet.x, y0: pet.y, z0: pet.z, x1: x, y1: y, z1: z, t: 0, duration: still() ? 0.001 : flying ? Math.max(0.5, distance / pet.kind.run) : 0.55, height: still() ? 0 : flying ? Math.min(3, 0.8 + distance * 0.18) : 0.5 }
    pet.mode = flying ? 'fly' : 'hop'
    pet.then = then
    pet.host = null
    pet.spot = null
    pet.person = null
    if (doing) pet.doing = doing
    if (distance > 0.05) pet.yaw = Math.atan2(x - pet.x, z - pet.z)
  }

  function down(pet, then) {
    const at = pet.grid.nearest(pet.x, pet.z)
    const x = pet.grid.cellX(at)
    const z = pet.grid.cellZ(at)
    leap(pet, x, floorHeight(x, z), z, then ?? (() => rest(pet, 'stand', between(0.5, 2))), 'pulando pro chão')
  }

  const occupied = (spot, self) => pets.some(other => other !== self && other.spot === spot)

  function climb(pet, spot) {
    const landing = () => leap(pet, spot.x, spot.y, spot.z, () => {
      pet.spot = spot
      pet.mode = 'perch'
      pet.pose = pet.species === 'goat' ? (chance(0.6) ? 'graze' : 'stand') : pick(['sit', 'sit', 'lie', 'sleep', 'groom'])
      pet.t = pet.species === 'bird' ? between(3, 9) : between(5, 16)
      pet.doing = `${pet.pose === 'sleep' ? 'cochilando' : pet.pose === 'graze' ? 'roendo coisas' : 'empoleirado'} ${spot.label}`
      if (pet.species === 'bird' && chance(0.6)) say(pet, '♪', 'whistle')
    }, `subindo ${spot.label}`)
    pet.spot = spot
    if (pet.species === 'bird') return landing()
    if (spot.from === null) spot.from = grids.small.nearest(spot.x, spot.z + 0.9)
    const x = grids.small.cellX(spot.from)
    const z = grids.small.cellZ(spot.from)
    if (go(pet, x, z, landing, { doing: `indo subir ${spot.label}` })) pet.spot = spot
  }

  function anywhere(pet) {
    const grid = pet.grid
    let at = grid.random()
    for (let i = 0; i < 6 && raining && grid.cellZ(at) > GATE_Z; i++) at = grid.random()
    return at
  }

  function wander(pet, run = false) {
    const at = anywhere(pet)
    go(pet, pet.grid.cellX(at), pet.grid.cellZ(at), () => settle(pet), { run })
  }

  function settle(pet) {
    const roll = Math.random()
    if (pet.species === 'cow') return rest(pet, roll < 0.5 ? 'stand' : roll < 0.75 ? 'graze' : 'lie', between(5, 14))
    if (pet.species === 'goat') return rest(pet, roll < 0.6 ? 'graze' : roll < 0.8 ? 'stand' : 'lie', between(2, 6))
    if (pet.species === 'cat') return rest(pet, roll < 0.35 ? 'sit' : roll < 0.55 ? 'groom' : roll < 0.7 ? 'sleep' : 'stand', between(3, 10))
    return rest(pet, roll < 0.35 ? 'sit' : roll < 0.55 ? 'sniff' : roll < 0.65 ? 'sleep' : 'stand', between(2, 7))
  }

  function beside(pet, p, gap) {
    const angle = p.body.rotation.y + (chance(0.5) ? 1 : -1) * between(0.7, 1.4)
    for (let i = 0; i < 6; i++) {
      const x = px(p) + Math.sin(angle + i) * gap
      const z = pz(p) + Math.cos(angle + i) * gap
      if (pet.grid.open(x, z)) return { x, z }
    }
    const at = pet.grid.nearest(px(p), pz(p))
    return { x: pet.grid.cellX(at), z: pet.grid.cellZ(at) }
  }

  function approach(pet, p, doing, then, run = false) {
    const target = beside(pet, p, 0.55 + pet.kind.size)
    const started = go(pet, target.x, target.z, () => {
      pet.person = p
      if (!seen(p) || Math.hypot(px(p) - pet.x, pz(p) - pet.z) > 2.6) return settle(pet)
      pet.yaw = Math.atan2(px(p) - pet.x, pz(p) - pet.z)
      then()
    }, { run, doing })
    if (started) pet.person = p
  }

  function accompany(pet, p, pose, time, doing) {
    rest(pet, pose, time, doing)
    pet.person = p
  }

  const petting = (pet, p) => {
    accompany(pet, p, 'sit', 5, 'ganhando carinho')
    gestures.set(p, { kind: 'pet', t: 0, duration: 4.5, pet })
    pet.mood = 'feliz da vida'
    pet.last = `ganhou carinho de ${p.agent.name}`
    emit('emote', pet, '♥')
    emit('sound', pet, pet.species === 'cat' ? 'purr' : pick(pet.kind.call))
  }

  const visits = {
    carinho(pet) {
      const list = crowd(settled, pet)
      if (!list.length) return false
      const p = pick(list)
      approach(pet, p, `indo pedir carinho pra ${p.agent.name}`, () => petting(pet, p))
      return true
    },
    follow(pet) {
      const list = crowd(p => p.path.length > 0, pet)
      if (!list.length) return false
      const p = pick(list)
      rest(pet, 'stand', 0)
      Object.assign(pet, { mode: 'follow', person: p, t: between(8, 18), doing: `seguindo ${p.agent.name}`, pace: 0 })
      return true
    },
    beg(pet) {
      const list = crowd(p => p.room === 'idle' && settled(p), pet)
      if (!list.length) return false
      const p = pick(list)
      approach(pet, p, 'indo à copa atrás de comida', () => {
        accompany(pet, p, 'sit', between(5, 9), `pedindo comida pra ${p.agent.name}`)
        say(pet)
        pet.mood = 'faminto'
      })
      return true
    },
    keep(pet) {
      const list = crowd(p => p.room === 'waiting' && settled(p), pet)
      if (!list.length) return false
      const p = pick(list)
      approach(pet, p, `indo fazer companhia pra ${p.agent.name}`, () => {
        accompany(pet, p, 'sleep', between(14, 30), `dormindo ao lado de ${p.agent.name}`)
        pet.last = `fez companhia pra ${p.agent.name}`
        emit('emote', pet, 'Zz')
      })
      return true
    },
    startle(pet) {
      const list = crowd(settled, pet)
      if (!list.length) return false
      const p = pick(list)
      approach(pet, p, `aprontando pra cima de ${p.agent.name}`, () => {
        accompany(pet, p, 'play', 1.6, `assustando ${p.agent.name}`)
        gestures.set(p, { kind: 'jolt', t: 0, duration: 1.2, pet })
        say(pet)
        emit('emote', p, '!')
        pet.last = `deu um susto em ${p.agent.name}`
        pet.mood = 'levado'
      }, true)
      return true
    },
    lap(pet) {
      const list = crowd(seated, pet)
      if (!list.length) return false
      const p = pick(list)
      const target = beside(pet, p, 1)
      go(pet, target.x, target.z, () => {
        if (!seen(p) || !seated(p) || taken(p, pet)) return settle(pet)
        leap(pet, px(p), 0.9 * p.scale, pz(p), () => {
          Object.assign(pet, { mode: 'ride', host: { p, spot: 'lap' }, pose: 'lie', t: between(12, 28), doing: `no colo de ${p.agent.name}`, mood: 'aconchegado', last: `deitou no colo de ${p.agent.name}` })
          emit('sound', pet, 'purr')
          emit('emote', pet, '♥')
        }, `pulando no colo de ${p.agent.name}`)
      }, { doing: `de olho no colo de ${p.agent.name}` })
      return true
    },
    desk(pet) {
      const list = crowd(p => seated(p) && p.seat.desk, pet)
      const full = mugs.filter(mug => mug.fallen < 0)
      const spots = list.map(p => perches.find(s => s.kind === 'desk' && Math.abs(s.x + 0.55 - p.seat.desk.x) < 0.1 && Math.abs(s.z - 0.18 - p.seat.desk.z) < 0.1))
      const spot = full.length && chance(0.6) ? pick(full).desk : spots.length ? pick(spots) : null
      if (!spot || occupied(spot, pet)) return false
      climb(pet, spot)
      return true
    },
  }

  const mateOf = bird => pets.find(other => other !== bird && other.species === 'bird')

  function join(pet, mate) {
    const goal = mate.mode === 'fly' ? { x: mate.arc.x1, y: mate.arc.y1, z: mate.arc.z1 } : mate
    const side = chance(0.5) ? 0.42 : -0.42
    const person = mate.host?.p
    emit('sound', pet, 'chirp')
    if (person) {
      return leap(pet, mate.x + side, mate.y, mate.z, () => {
        if (!seen(person) || !settled(person)) return fly(pet)
        Object.assign(pet, { mode: 'ride', host: { p: person, spot: mate.host?.spot === 'shoulder' ? 'head' : 'shoulder' }, pose: 'sit', t: between(6, 14), doing: `junto de ${mate.name}, em ${person.agent.name}`, last: `voou com ${mate.name}` })
      }, `voando atrás de ${mate.name}`)
    }
    const spot = mate.spot
    const at = pet.grid.nearest(goal.x + side, goal.z)
    const x = spot ? goal.x + side : pet.grid.cellX(at)
    const z = spot ? goal.z : pet.grid.cellZ(at)
    leap(pet, x, spot ? goal.y : floorHeight(x, z), z, () => {
      pet.last = `voou com ${mate.name}`
      if (spot) {
        Object.assign(pet, { mode: 'perch', spot, pose: 'sit', t: between(4, 10), doing: `empoleirado com ${mate.name} ${spot.label}` })
      } else rest(pet, 'sit', between(2, 6), `do lado de ${mate.name}`)
    }, `voando atrás de ${mate.name}`)
  }

  function flock() {
    const [a, b] = pets.filter(pet => pet.species === 'bird')
    if (a.mode === 'fly' || b.mode === 'fly' || Math.hypot(a.x - b.x, a.z - b.z) > 0.9 || Math.abs(a.y - b.y) > 0.6 || (pairs.get('birds') ?? 0) > clock) return
    pairs.set('birds', clock + between(6, 14))
    face(a, b)
    const squabble = chance(0.3)
    for (const [bird, other] of [[a, b], [b, a]]) {
      bird.pose = squabble ? 'play' : 'groom'
      bird.t = Math.max(bird.t, 3)
      bird.doing = squabble ? `batendo boca com ${other.name}` : `fazendo cafuné em ${other.name}`
      bird.last = squabble ? `brigou com ${other.name}` : `trocou cafuné com ${other.name}`
      bird.mood = squabble ? 'ciumento' : 'apaixonado'
    }
    say(a, squabble ? 'PIU!!' : '♥', squabble ? 'chirp' : 'whistle')
    emit('encounter', a, squabble ? 'squabble' : 'preen')
  }

  function fly(pet) {
    if (still()) return rest(pet, 'sit', between(20, 40))
    const mate = mateOf(pet)
    if (chance(0.35) && Math.hypot(mate.x - pet.x, mate.z - pet.z) > 0.9 && !(mate.host?.pet) && (!raining || mate.z < GATE_Z)) return join(pet, mate)
    const roll = Math.random()
    if (roll < 0.35) {
      const list = crowd(settled, pet)
      if (list.length) {
        const p = pick(list)
        const spot = chance(0.5) ? 'head' : 'shoulder'
        emit('sound', pet, 'chirp')
        return leap(pet, px(p), 2.4, pz(p), () => {
          if (!seen(p) || !settled(p)) return fly(pet)
          Object.assign(pet, { mode: 'ride', host: { p, spot }, pose: 'sit', t: between(6, 16), doing: `${spot === 'head' ? 'na cabeça' : 'no ombro'} de ${p.agent.name}`, last: `pousou em ${p.agent.name}`, mood: 'cantante' })
          say(pet, '♪', 'whistle')
        }, `voando até ${p.agent.name}`)
      }
    }
    if (roll < 0.55) {
      const hosts = pets.filter(other => other !== pet && (other.species === 'cow' || other.species === 'dog') && other.mode !== 'act' && !pets.some(rider => rider.host?.pet === other))
      if (hosts.length) {
        const host = pick(hosts)
        return leap(pet, host.x, host.y + (host.species === 'cow' ? 1.5 : 1.15), host.z, () => {
          Object.assign(pet, { mode: 'ride', host: { pet: host }, pose: 'sit', t: between(8, 18), doing: `pegando carona em ${host.name}`, last: `montou em ${host.name}` })
          emit('emote', host, '?')
          say(pet)
        }, `voando até ${host.name}`)
      }
    }
    const list = perches.filter(spot => spot.who.includes('bird') && !occupied(spot, pet) && (!raining || spot.z < GATE_Z))
    if (roll < 0.9) return climb(pet, pick(list))
    const at = anywhere(pet)
    emit('sound', pet, 'chirp')
    leap(pet, pet.grid.cellX(at), floorHeight(pet.grid.cellX(at), pet.grid.cellZ(at)), pet.grid.cellZ(at), () => rest(pet, 'stand', between(2, 5), 'ciscando no chão'), 'voando à toa')
  }

  function seek(pet) {
    const others = pets.filter(other => other !== pet && !other.act && other.mode !== 'hop' && other.mode !== 'fly' && other.y < 0.5)
    if (!others.length) return false
    others.sort((a, b) => Math.hypot(a.x - pet.x, a.z - pet.z) - Math.hypot(b.x - pet.x, b.z - pet.z))
    const other = others[Math.floor(Math.random() * Math.min(4, others.length))]
    return go(pet, other.x, other.z, () => rest(pet, 'stand', 1.5), { run: chance(0.35), doing: `atrás de ${other.name}` })
  }

  function heel(pet, time) {
    rest(pet, 'stand', 0)
    Object.assign(pet, { mode: 'heel', t: time, wait: 0, doing: `seguindo ${pet.owner.agent.name}`, mood: 'fiel' })
  }

  function choose(pet) {
    const owner = pet.owner
    if (owner && !still()) {
      const gap = Math.hypot(px(owner) - pet.x, pz(owner) - pet.z)
      if (gap > 4 || chance(0.7)) return heel(pet, between(6, 14))
      if (chance(0.6) && seek(pet)) return
      return heel(pet, between(3, 6))
    }
    if (still()) {
      const at = pet.grid.random()
      pet.x = pet.grid.cellX(at)
      pet.z = pet.grid.cellZ(at)
      pet.y = floorHeight(pet.x, pet.z)
      if (owner) {
        const spot = beside(pet, owner, 1.2)
        Object.assign(pet, { x: spot.x, z: spot.z, y: floorHeight(spot.x, spot.z) })
        return rest(pet, 'sit', 2)
      }
      return rest(pet, pick(['sit', 'lie', 'sleep']), between(40, 90))
    }
    if (pet.species === 'bird') return fly(pet)
    const roll = Math.random()
    if (raining && pet.species === 'cat' && chance(0.2)) return go(pet, YARD_SHELTER.x, YARD_SHELTER.z, () => rest(pet, 'sleep', between(10, 20), 'escondido da chuva na caixa'), { run: true, doing: 'correndo da chuva' })
    const dog = pet.species === 'dog'
    const cat = pet.species === 'cat'
    if (pet.species === 'cow' && roll < 0.3) {
      const x = chance(0.5) ? (chance(0.5) ? LANE : -LANE) : between(-13, 13)
      const z = Math.abs(x) === LANE ? between(-6, 14) : chance(0.5) ? LANE : -LANE
      return go(pet, x, z, () => {
        rest(pet, 'stand', between(10, 22), 'atravancando o corredor')
        say(pet)
      }, { doing: 'indo atravancar o corredor' })
    }
    if (roll < 0.28) {
      if (seek(pet)) return
      return wander(pet)
    }
    if (roll < 0.62) {
      const options = cat ? ['lap', 'lap', 'desk', 'desk', 'carinho', 'keep', 'startle'] : dog ? ['carinho', 'carinho', 'follow', 'follow', 'beg', 'keep', 'startle'] : pet.species === 'goat' ? ['desk', 'desk', 'follow', 'beg', 'startle', 'carinho'] : ['carinho', 'beg', 'follow', 'keep']
      if (visits[pick(options)](pet)) return
    }
    if (roll < 0.8 && pet.species !== 'cow' && (!dog || chance(0.3))) {
      const list = perches.filter(spot => spot.who.includes(pet.species) && !occupied(spot, pet) && (!raining || spot.z < GATE_Z))
      const near = list.filter(spot => Math.hypot(spot.x - pet.x, spot.z - pet.z) < 16)
      if (near.length) return climb(pet, pick(near))
    }
    wander(pet, chance(dog || pet.species === 'goat' ? 0.3 : 0.12))
  }

  const floored = pet => (pet.mode === 'rest' || pet.mode === 'walk' || pet.mode === 'heel') && !pet.urgent

  function face(a, b) {
    a.yaw = angleTo(a, b)
    b.yaw = angleTo(b, a)
  }

  function shove(pet, dx, dz) {
    const x = pet.x + dx
    const z = pet.z + dz
    if (!pet.grid.open(x, z)) return false
    pet.x = x
    pet.z = z
    pet.y = floorHeight(x, z)
    return true
  }

  function retreat(pet, from, run = true) {
    let best = null
    let far = 0
    for (let i = 0; i < 8; i++) {
      const at = anywhere(pet)
      const x = pet.grid.cellX(at)
      const z = pet.grid.cellZ(at)
      const gap = Math.hypot(x - from.x, z - from.z) - Math.hypot(x - pet.x, z - pet.z) * 0.6
      if (!best || gap > far) [best, far] = [{ x, z }, gap]
    }
    go(pet, best.x, best.z, () => settle(pet), { run, doing: `fugindo de ${from.name}` })
  }

  function free(pet) {
    pet.act = null
    pet.cool = between(6, 14)
  }

  function finish(act, after) {
    acts.splice(acts.indexOf(act), 1)
    for (const pet of [act.a, act.b]) {
      free(pet)
      rest(pet, 'stand', between(0.4, 1.5))
    }
    after?.()
  }

  function begin(kind, a, b) {
    const act = { kind, a, b, t: 0, phase: 0 }
    acts.push(act)
    for (const pet of [a, b]) {
      pet.act = act
      pet.mode = 'act'
      pet.pose = 'stand'
      pet.count = 0
      pet.then = null
      pet.person = null
      pet.host = null
    }
    face(a, b)
    opening[kind](a, b, act)
    a.last = `${verbs[kind]} ${b.name}`
    b.last = `${verbs[kind]} ${a.name}`
    emit('encounter', a, kind)
    return act
  }

  const verbs = { sniff: 'cheirou', play: 'brincou com', hiss: 'encarou', bark: 'latiu com', scuffle: 'brigou com', headbutt: 'trocou cabeçada com', moo: 'mugiu com', cuddle: 'se aninhou com' }

  const opening = {
    sniff(a, b) {
      for (const pet of [a, b]) Object.assign(pet, { pose: 'sniff', doing: `cheirando ${pet === a ? b.name : a.name}`, mood: 'curioso' })
    },
    play(a, b) {
      a.pose = b.pose = 'play'
      a.doing = `brincando de pega com ${b.name}`
      b.doing = `brincando de pega com ${a.name}`
      a.mood = b.mood = 'animado'
      say(a)
    },
    hiss(a, b) {
      const cat = a.species === 'cat' ? a : b
      const other = cat === a ? b : a
      cat.pose = 'arch'
      cat.doing = `bufando pra ${other.name}`
      cat.mood = 'irritado'
      other.doing = `encarando ${cat.name}`
      say(cat, 'FSSSS!', 'hiss')
    },
    bark(a, b) {
      a.pose = 'play'
      a.doing = `latindo pra ${b.name}`
      b.doing = `aguentando latido de ${a.name}`
      a.mood = 'agitado'
      say(a)
    },
    scuffle(a, b) {
      a.pose = b.pose = 'play'
      a.doing = `brigando com ${b.name}`
      b.doing = `brigando com ${a.name}`
      a.mood = b.mood = 'bravo'
      say(a)
      emit('dust', { x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 }, 3)
    },
    headbutt(a, b) {
      a.pose = 'butt'
      a.doing = `mirando uma cabeçada em ${b.name}`
      b.doing = `sem entender ${a.name}`
      a.mood = 'marrento'
      say(a)
    },
    moo(a, b) {
      const cow = a.species === 'cow' ? a : b
      const other = cow === a ? b : a
      cow.doing = `mugindo pra ${other.name}`
      other.doing = `estranhando ${cow.name}`
      say(cow)
    },
    cuddle(a, b) {
      a.pose = b.pose = 'sleep'
      a.doing = `cochilando com ${b.name}`
      b.doing = `cochilando com ${a.name}`
      a.mood = b.mood = 'em paz'
      emit('emote', a, 'Zz')
    },
  }

  const running = {
    sniff(act) {
      if (act.t < 2.6) return
      finish(act, () => {
        if (chance(0.5)) begin(pick(['play', 'cuddle', 'sniff']), act.a, act.b)
        else emit('emote', act.a, '♥')
      })
    },
    play(act) {
      const { a, b } = act
      act.wait = (act.wait ?? 0) - 1 / 30
      if (act.t > act.phase) {
        act.phase += 1.4
        const [runner, chaser] = Math.floor(act.t / 2.8) % 2 ? [a, b] : [b, a]
        const at = anywhere(runner)
        let x = runner.grid.cellX(at)
        let z = runner.grid.cellZ(at)
        const length = Math.hypot(x - runner.x, z - runner.z) || 1
        x = runner.x + ((x - runner.x) / length) * Math.min(5, length)
        z = runner.z + ((z - runner.z) / length) * Math.min(5, length)
        for (const [pet, tx, tz] of [[runner, x, z], [chaser, runner.x, runner.z]]) {
          pet.count = pet.grid.path(pet.x, pet.z, tx, tz, pet.route)
          pet.step = 0
          pet.pace = pet.kind.run * (pet === chaser ? 0.92 : 1)
        }
        if (chance(0.5)) emit('sound', chaser, pick(chaser.kind.call))
      }
      if (act.t > 7) finish(act, () => emit('emote', a, '♥'))
    },
    hiss(act) {
      if (act.t < 1.8) return
      const { a, b } = act
      const cat = a.species === 'cat' ? a : b
      const other = cat === a ? b : a
      const roll = Math.random()
      finish(act, () => {
        if (roll < 0.45) return begin('scuffle', a, b)
        if (roll < 0.75) {
          say(other)
          retreat(cat, other)
          go(other, cat.x, cat.z, () => settle(other), { run: true, doing: `correndo atrás de ${cat.name}` })
        } else retreat(other, cat)
      })
    },
    bark(act) {
      if (act.phase === 0 && act.t > 0.9) {
        act.phase = 1
        say(act.a)
      }
      if (act.t < 2.2) return
      const { a, b } = act
      finish(act, () => {
        if (b.species === 'cat') return retreat(b, a)
        if (chance(0.5)) begin(pick(['play', 'scuffle', 'sniff']), a, b)
      })
    },
    scuffle(act) {
      const { a, b } = act
      if (act.phase === 0) {
        const spin = act.t * 9
        a.yaw = spin
        b.yaw = spin + Math.PI
        a.lift = Math.abs(Math.sin(act.t * 11)) * 0.25
        b.lift = Math.abs(Math.cos(act.t * 11)) * 0.25
        if (act.t > (act.next ?? 0.8)) {
          act.next = act.t + 0.8
          say(chance(0.5) ? a : b)
        }
        if (act.t > 3) {
          act.phase = 1
          a.lift = b.lift = 0
          face(a, b)
          a.pose = b.pose = 'sit'
          a.doing = b.doing = 'fazendo as pazes'
        }
        return
      }
      if (act.t < 4.6) return
      const friends = chance(0.6)
      finish(act, () => {
        if (friends) {
          a.mood = b.mood = 'de boa'
          emit('emote', a, '♥')
          emit('emote', b, '♥')
        } else {
          a.mood = b.mood = 'ofendido'
          emit('emote', a, 'hmpf')
          retreat(b, a, false)
        }
      })
    },
    headbutt(act) {
      const { a, b } = act
      if (act.t < 0.9) return
      if (act.phase === 0) {
        const length = Math.hypot(b.x - a.x, b.z - a.z)
        const reach = a.kind.size * 0.5 + b.kind.size * 0.5
        if (length > reach && act.t < 2.5 && shove(a, ((b.x - a.x) / length) * 0.14, ((b.z - a.z) / length) * 0.14)) return
        act.phase = 1
        act.hit = act.t
        const dx = (b.x - a.x) / (length || 1)
        const dz = (b.z - a.z) / (length || 1)
        act.push = b.species === 'cow' ? { pet: a, dx: -dx, dz: -dz } : { pet: b, dx, dz }
        b.doing = 'levando cabeçada'
        emit('emote', b, '!')
        say(a)
        return
      }
      const { pet, dx, dz } = act.push
      const since = act.t - act.hit
      if (since < 0.35) {
        shove(pet, dx * 0.12, dz * 0.12)
        pet.lift = Math.sin((since / 0.35) * Math.PI) * 0.45
        return
      }
      pet.lift = 0
      if (since > 1) finish(act, () => chance(0.35) && begin(pick(['play', 'scuffle']), a, b))
    },
    moo(act) {
      if (act.phase === 0 && act.t > 0.7) {
        act.phase = 1
        const other = act.a.species === 'cow' ? act.b : act.a
        if (other.species === 'dog') say(other)
        else emit('emote', other, '!')
      }
      if (act.t < 2.4) return
      const cow = act.a.species === 'cow' ? act.a : act.b
      const other = cow === act.a ? act.b : act.a
      finish(act, () => (chance(0.3) ? retreat(other, cow) : chance(0.5) && begin('sniff', cow, other)))
    },
    cuddle(act) {
      if (act.t > 9) finish(act)
    },
  }

  function react(a, b) {
    const kinds = [a.species, b.species]
    const has = kind => kinds.includes(kind)
    if (has('goat')) return [a.species === 'goat' ? [a, b] : [b, a], pick(['headbutt', 'headbutt', 'play', 'sniff'])]
    if (has('cow')) return [[a, b], pick(['moo', 'moo', 'sniff', 'cuddle'])]
    if (a.species === 'cat' && b.species === 'cat') return [[a, b], pick(['sniff', 'hiss', 'scuffle', 'play', 'cuddle'])]
    if (a.species === 'dog' && b.species === 'dog') return [[a, b], pick(['sniff', 'play', 'play', 'scuffle', 'bark'])]
    const dog = a.species === 'dog' ? a : b
    const cat = dog === a ? b : a
    const kind = pick(['hiss', 'hiss', 'bark', 'scuffle', 'sniff', 'cuddle'])
    return [kind === 'bark' ? [dog, cat] : [cat, dog], kind]
  }

  function meet() {
    for (let i = 0; i < pets.length; i++) {
      const a = pets[i]
      if (a.cool > 0 || a.act || !floored(a)) continue
      for (let j = i + 1; j < pets.length; j++) {
        const b = pets[j]
        if (b.cool > 0 || b.act || !floored(b)) continue
        const gap = Math.hypot(a.x - b.x, a.z - b.z)
        if (gap > a.kind.size + b.kind.size + 0.55 || !grids.small.clear(a.x, a.z, b.x, b.z)) continue
        const key = i * 16 + j
        if ((pairs.get(key) ?? 0) > clock) continue
        pairs.set(key, clock + between(20, 45))
        if (a.species === 'bird' && b.species === 'bird') continue
        if (a.species === 'bird' || b.species === 'bird') {
          const bird = a.species === 'bird' ? a : b
          const other = bird === a ? b : a
          if (other.species === 'cat') {
            other.doing = `caçando ${bird.name}`
            other.last = `tentou pegar ${bird.name}`
            bird.last = `escapou de ${other.name}`
            other.pose = 'crouch'
            other.mode = 'rest'
            other.t = 1.5
            say(other)
          } else {
            bird.last = `provocou ${other.name}`
            say(other)
          }
          emit('encounter', bird, 'stalk')
          fly(bird)
          return
        }
        const [[first, second], kind] = react(a, b)
        begin(kind, first, second)
        return
      }
    }
  }

  function advance(pet, delta) {
    if (pet.step >= pet.count) return true
    let left = pet.pace * delta
    while (left > 0 && pet.step < pet.count) {
      const x = pet.route[pet.step * 2]
      const z = pet.route[pet.step * 2 + 1]
      const dx = x - pet.x
      const dz = z - pet.z
      const length = Math.hypot(dx, dz)
      if (length > 0.02) {
        const gap = Math.atan2(Math.sin(Math.atan2(dx, dz) - pet.yaw), Math.cos(Math.atan2(dx, dz) - pet.yaw))
        pet.yaw += gap * Math.min(1, delta * 12)
      }
      if (length <= left) {
        pet.x = x
        pet.z = z
        pet.step++
        left -= length
      } else {
        pet.x += (dx / length) * left
        pet.z += (dz / length) * left
        left = 0
      }
    }
    pet.y = floorHeight(pet.x, pet.z)
    pet.moving = pet.pace
    return pet.step >= pet.count
  }

  function dodge(pet, delta) {
    for (const p of people()) {
      if (!seen(p) || !p.walking) continue
      const dx = pet.x - px(p)
      const dz = pet.z - pz(p)
      const gap = Math.hypot(dx, dz)
      if (gap > 1 || gap < 0.01) continue
      const speed = (pet.species === 'cow' ? 0.8 : 3) * delta
      shove(pet, (dx / gap) * speed, (dz / gap) * speed)
    }
  }

  function ride(pet, delta) {
    const { p, pet: mount, spot } = pet.host
    pet.t -= delta
    if (mount) {
      pet.x = mount.x
      pet.z = mount.z
      pet.y = mount.y + mount.lift + (mount.species === 'cow' ? 1.5 : 1.15)
      pet.yaw = mount.yaw
      if (pet.t <= 0 || mount.act || mount.mode === 'hop') fly(pet)
      return
    }
    const staying = seen(p) && settled(p) && (spot !== 'lap' || p.sit > 0.8)
    if (!staying || pet.t <= 0) {
      pet.mood = staying ? pet.mood : 'surpreso'
      if (pet.species === 'bird') return fly(pet)
      return down(pet)
    }
    const facing = p.body.rotation.y
    const forward = spot === 'lap' ? 0.42 : spot === 'shoulder' ? -0.05 : 0
    const side = spot === 'shoulder' ? 0.55 * p.scale : 0
    pet.x = px(p) + Math.sin(facing) * forward + Math.cos(facing) * side
    pet.z = pz(p) + Math.cos(facing) * forward - Math.sin(facing) * side
    const sat = p.sit
    pet.y = (p.group.position.y || 0) + (spot === 'lap' ? 0.92 : spot === 'head' ? 2.78 - sat * 0.3 : 2.05 - sat * 0.3) * p.scale
    pet.yaw = facing
  }

  function step(pet, delta) {
    pet.cool -= delta
    pet.moving = 0
    if (pet.mode === 'hop' || pet.mode === 'fly') {
      const arc = pet.arc
      arc.t = Math.min(1, arc.t + delta / arc.duration)
      pet.x = arc.x0 + (arc.x1 - arc.x0) * arc.t
      pet.z = arc.z0 + (arc.z1 - arc.z0) * arc.t
      pet.y = arc.y0 + (arc.y1 - arc.y0) * arc.t + Math.sin(arc.t * Math.PI) * arc.height
      if (arc.t < 1) return
      pet.mode = 'rest'
      pet.pose = 'stand'
      pet.t = 1
      const then = pet.then
      pet.then = null
      then?.()
      return
    }
    if (pet.mode === 'ride') return ride(pet, delta)
    if (pet.mode === 'perch') {
      pet.t -= delta
      const spot = pet.spot
      if (spot.kind === 'desk') {
        const mug = mugs.find(item => item.desk === spot && item.fallen < 0)
        if (mug && pet.species !== 'bird' && pet.t < 6) {
          mug.fallen = 0
          pet.pose = 'play'
          pet.doing = 'derrubando uma caneca'
          pet.last = 'derrubou uma caneca'
          pet.mood = 'sem arrependimento'
          emit('sound', pet, 'crash')
          emit('emote', pet, 'ops')
          pet.t = 2
        }
      }
      if (pet.t > 0) return
      return pet.species === 'bird' ? fly(pet) : down(pet)
    }
    if (pet.mode === 'follow') {
      const p = pet.person
      pet.t -= delta
      pet.wait = (pet.wait ?? 0) - delta
      if (!seen(p) || pet.t <= 0) return rest(pet, 'sit', 3)
      const gap = Math.hypot(px(p) - pet.x, pz(p) - pet.z)
      if (settled(p) && gap < 2.2) {
        pet.yaw = Math.atan2(px(p) - pet.x, pz(p) - pet.z)
        return petting(pet, p)
      }
      if (pet.wait <= 0 && budget > 0 && gap > 1.3) {
        budget--
        pet.wait = 0.7
        pet.count = pet.grid.path(pet.x, pet.z, px(p), pz(p), pet.route)
        pet.step = 0
        pet.pace = gap > 4 ? pet.kind.run : pet.kind.speed * 1.2
      }
      if (gap > 1.1) advance(pet, delta)
      return
    }
    if (pet.mode === 'heel') {
      const p = pet.owner
      pet.t -= delta
      pet.wait -= delta
      if (pet.t <= 0) return void (pet.mode = 'rest')
      const gap = Math.hypot(px(p) - pet.x, pz(p) - pet.z)
      if (pet.wait <= 0 && budget > 0 && gap > 1.4) {
        budget--
        pet.wait = 0.5
        pet.count = pet.grid.path(pet.x, pet.z, px(p), pz(p), pet.route)
        pet.step = 0
        pet.pace = gap > 4 ? pet.kind.run : pet.kind.speed * 0.8
      }
      if (gap > 1.2) {
        pet.pose = 'stand'
        advance(pet, delta)
        return
      }
      pet.yaw = Math.atan2(px(p) - pet.x, pz(p) - pet.z)
      pet.pose = p.walking ? 'stand' : 'sit'
      return
    }
    if (pet.mode === 'act') {
      if (pet.step < pet.count) advance(pet, delta)
      return
    }
    dodge(pet, delta)
    if (pet.mode === 'walk') {
      if (!advance(pet, delta)) return
      pet.count = 0
      const then = pet.then
      pet.then = null
      pet.mode = 'rest'
      pet.t = 1
      then?.()
      return
    }
    pet.t -= delta
    if (pet.person && (!seen(pet.person) || Math.hypot(px(pet.person) - pet.x, pz(pet.person) - pet.z) > 3)) pet.t = Math.min(pet.t, 0)
    if (pet.t <= 0) {
      pet.person = null
      choose(pet)
    }
  }

  function separate(delta) {
    for (let i = 0; i < pets.length; i++) {
      const a = pets[i]
      if (!floored(a)) continue
      for (let j = i + 1; j < pets.length; j++) {
        const b = pets[j]
        if (!floored(b)) continue
        const dx = a.x - b.x
        const dz = a.z - b.z
        const gap = Math.hypot(dx, dz)
        const reach = (a.kind.size + b.kind.size) * 0.75
        if (gap >= reach || gap < 0.001) continue
        const push = Math.min(reach - gap, delta * 1.2) / gap
        if (a.species !== 'cow') shove(a, dx * push, dz * push)
        if (b.species !== 'cow') shove(b, -dx * push, -dz * push)
      }
    }
  }

  const loose = pet => (pet.mode === 'rest' || pet.mode === 'walk' || pet.mode === 'heel') && !pet.act

  return {
    pets,
    mugs,
    adopt(entry, owner) {
      const pet = { ...spawn(entry, [owner.group.position.x + 1, owner.group.position.z]), owner }
      pets.push(pet)
      return pet
    },
    set away(value) {
      away = value
    },
    scuffle: () => !away && acts.find(act => act.kind === 'scuffle' && act.phase === 0),
    stop(act) {
      if (!acts.includes(act)) return
      for (const pet of [act.a, act.b]) {
        pet.lift = 0
        pet.mood = 'sem graça'
        pet.last = 'levou bronca no meio da briga'
      }
      finish(act, () => retreat(act.b, act.a, false))
    },
    cuddle(p) {
      if (away) return null
      const pet = pets.find(item => loose(item) && item.species !== 'bird' && !taken(p, item) && item.cool <= 0 && Math.hypot(item.x - px(p), item.z - pz(p)) < 2)
      if (!pet) return null
      pet.cool = 20
      pet.yaw = Math.atan2(px(p) - pet.x, pz(p) - pet.z)
      petting(pet, p)
      return pet
    },
    chase(p) {
      const list = pets.filter(item => loose(item) && !item.owner && (item.species === 'dog' || item.species === 'goat') && Math.hypot(item.x - px(p), item.z - pz(p)) < 14)
      if (!list.length || still() || away) return
      const pet = pick(list)
      rest(pet, 'stand', 0)
      Object.assign(pet, { mode: 'follow', person: p, t: between(6, 12), doing: `correndo atrás de ${p.agent.name}`, pace: 0 })
    },
    feed(p) {
      if (away) return null
      const pet = pets.find(item => item.person === p && item.doing.startsWith('pedindo') && item.mood !== 'de barriga cheia')
      if (!pet) return null
      pet.mood = 'de barriga cheia'
      pet.last = `ganhou petisco de ${p.agent.name}`
      emit('emote', pet, 'NHAM')
      emit('sound', pet, pick(pet.kind.call))
      return pet
    },
    gestures,
    grids,
    set raining(value) {
      if (value && !raining) {
        for (const pet of pets) if (!pet.act && pet.z > GATE_Z && (pet.mode === 'rest' || pet.mode === 'walk')) {
          pet.t = between(0, 1.5)
          pet.mode = 'rest'
          pet.pose = 'stand'
        }
      }
      raining = value
    },
    get raining() {
      return raining
    },
    flash() {
      for (const pet of pets) {
        if (pet.act || pet.mode === 'hop' || pet.mode === 'fly') continue
        pet.mood = 'assustado'
        pet.last = 'se assustou com o raio'
        if (pet.species === 'bird') {
          say(pet, '!', 'chirp')
          fly(pet)
          continue
        }
        if (pet.mode !== 'rest' && pet.mode !== 'walk') continue
        rest(pet, pet.species === 'cat' ? 'arch' : 'crouch', between(0.8, 1.8), 'assustado com o raio')
        emit('emote', pet, '!')
        if (chance(0.3)) emit('sound', pet, pick(pet.kind.call))
      }
    },
    update(delta) {
      clock += delta
      budget = 2
      for (const [person, gesture] of gestures) {
        gesture.t += delta
        if (gesture.t > gesture.duration || !seen(person)) gestures.delete(person)
      }
      for (const mug of mugs) {
        if (mug.fallen < 0) continue
        mug.fallen += delta
        if (mug.fallen > 45) mug.fallen = -1
      }
      for (const pet of pets) step(pet, delta)
      for (let i = acts.length - 1; i >= 0; i--) {
        const act = acts[i]
        if (!act) continue
        act.t += delta
        running[act.kind](act)
      }
      separate(delta)
      scan -= delta
      if (scan <= 0 && !still()) {
        scan = 0.2
        meet()
        flock()
      }
    },
  }
}
