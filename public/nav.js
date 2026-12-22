export const SIZE = 11
export const HALF = SIZE / 2
export const WALL = 0.2
export const DOOR = 2.6
export const CORRIDOR = 3.5
export const LANE = 7.25
export const REACH = 16.25
export const DESK_COLUMNS = [-3.4, 0, 3.4]
export const DESK_ROWS = [-3.6, -0.6, 2.4]
export const TABLE = { x: 0, z: -0.3, r: 2 }
export const EXIT_Z = 20
export const GATE_Z = 21.7
export const YARD = { x: 0, z: 28, r: 4.3 }
export const SMOKING = { label: 'Fumódromo', verb: 'Fumando', color: 0xff9a3c }
export const STAGE = { x: 0, z: 14.5, w: 9.5, d: 8.5, top: 0.25 }
export const CRATES = [[-6, -2.4, 1.3, 0.3], [-6.9, -1, 0.9, -0.5], [6.2, 2.4, 1.1, 0.8], [5.4, -3.6, 0.8, 0.2]]
const INSET = 1.25
const CHAIR_GAP = 0.85
const LANE_GAP = 1.85

export const ROOMS = {
  reading: { label: 'Biblioteca', verb: 'Lendo', x: -14.5, z: -14.5, door: 's', kind: 'work', color: 0x39ff14 },
  coding: { label: 'Código', verb: 'Editando', x: 0, z: -14.5, door: 's', kind: 'work', color: 0x00e5ff },
  running: { label: 'Terminal', verb: 'Rodando', x: 14.5, z: -14.5, door: 's', kind: 'work', color: 0xff6a00 },
  thinking: { label: 'Mesas', verb: 'Pensando', x: -14.5, z: 0, door: 's', kind: 'work', color: 0xf5f500 },
  meeting: { label: 'Reunião', verb: 'Delegando', x: 0, z: 0, door: 's', kind: 'meeting', color: 0xb026ff },
  external: { label: 'Integrações', verb: 'Consultando', x: 14.5, z: 0, door: 's', kind: 'work', color: 0x2d7dff },
  waiting: { label: 'Recepção', verb: 'Esperando você', x: -14.5, z: 14.5, door: 'e', kind: 'lounge', color: 0xff2e4d },
  idle: { label: 'Copa', verb: 'Hora do café', x: 14.5, z: 14.5, door: 'w', kind: 'lounge', color: 0xff2bd6 },
}

const horizontal = z => ({ x0: -REACH, x1: REACH, z0: z - CORRIDOR / 2, z1: z + CORRIDOR / 2 })
const vertical = x => ({ x0: x - CORRIDOR / 2, x1: x + CORRIDOR / 2, z0: -LANE - CORRIDOR / 2, z1: GATE_Z })
const exitHall = { x0: -LANE + CORRIDOR / 2, x1: LANE - CORRIDOR / 2, z0: EXIT_Z - 1.1, z1: GATE_Z }
export const CORRIDORS = [horizontal(-LANE), horizontal(LANE), vertical(-LANE), vertical(LANE), exitHall]

const SIDES = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }

export const WALLS = Object.entries(ROOMS).flatMap(([key, room]) =>
  Object.entries(SIDES).flatMap(([side, [sx, sz]]) => {
    const flat = sz !== 0
    const centre = { x: room.x + sx * (HALF - WALL / 2), z: room.z + sz * (HALF - WALL / 2) }
    const piece = (offset, length) => ({
      key,
      side,
      x: centre.x + (flat ? offset : 0),
      z: centre.z + (flat ? 0 : offset),
      w: flat ? length : WALL,
      d: flat ? WALL : length,
    })
    if (side !== room.door) return [piece(0, SIZE)]
    const length = (SIZE - DOOR) / 2
    return [-1, 1].map(direction => piece(direction * (DOOR / 2 + length / 2), length))
  }),
)

const corner = (key, x, z, w, d) => ({ x: ROOMS[key].x + x, z: ROOMS[key].z + z, w, d })
export const DECOR = [
  corner('waiting', -4.6, -4.5, 0.8, 0.8),
  corner('waiting', -4.6, 4.5, 0.8, 0.8),
  corner('idle', -4.6, -4.5, 0.8, 0.8),
  corner('idle', 4.5, -4.7, 1.3, 1),
  corner('idle', 4.6, 3.9, 1.1, 1.2),
  ...Object.keys(ROOMS).filter(key => ROOMS[key].kind !== 'lounge').map(key => corner(key, 4.85, -2.4, 0.8, 0.8)),
]

export const NODES = []
export const EDGES = []
export const SEATS = {}
export const FURNITURE = {}

function node(x, z) {
  const found = NODES.findIndex(n => Math.abs(n.x - x) < 1e-6 && Math.abs(n.z - z) < 1e-6)
  if (found >= 0) return found
  NODES.push({ x, z })
  return NODES.length - 1
}

function edge(a, b) {
  if (a !== b && !EDGES.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) EDGES.push([a, b])
}

const chain = ids => ids.slice(1).forEach((id, i) => edge(ids[i], id))

function buildRoom(key, room) {
  const at = (x, z) => node(room.x + x, room.z + z)
  const world = item => ({ ...item, x: room.x + item.x, z: room.z + item.z })
  const seats = (SEATS[key] = [])
  const blocks = (FURNITURE[key] = [])
  const block = item => blocks.push(world(item)) - 1
  const seat = (x, z, face, pose, via, own) => {
    const id = at(x, z)
    edge(via, id)
    seats.push({ node: id, x: room.x + x, z: room.z + z, face, pose, own })
  }
  const [sx, sz] = SIDES[room.door]
  const inner = at(sx * (HALF - INSET), sz * (HALF - INSET))
  const outer = node(room.x + sx * (HALF + CORRIDOR / 2), room.z + sz * (HALF + CORRIDOR / 2))
  edge(inner, outer)

  if (room.kind === 'work') {
    const lanes = DESK_ROWS.map(z => z + LANE_GAP)
    lanes.forEach(z => chain([-4.7, -3.4, -1.7, 0, 1.7, 3.4, 4.7].map(x => at(x, z))))
    for (const x of [-1.7, 1.7]) chain(lanes.map(z => at(x, z)))
    for (const [column, row] of [[1, 1], [0, 0], [2, 2], [2, 0], [0, 2], [1, 0], [1, 2], [0, 1], [2, 1]]) {
      const x = DESK_COLUMNS[column]
      const z = DESK_ROWS[row]
      block({ kind: 'desk', x, z, w: 2.1, d: 0.9 })
      const chair = block({ kind: 'chair', x, z: z + CHAIR_GAP, w: 0.8, d: 0.8, face: Math.PI })
      const pose = key === 'reading' ? 'read' : 'type'
      seat(x, z + CHAIR_GAP, Math.PI, pose, at(x, lanes[row]), chair)
      seats.at(-1).desk = { x: room.x + x, z: room.z + z }
    }
    for (const [x, row] of [[-4.7, 2], [4.7, 2], [-4.7, 1]]) seat(x, lanes[row] + 0.3, Math.PI, 'stand', at(x, lanes[row]))
  }

  if (room.kind === 'meeting') {
    block({ kind: 'table', ...TABLE })
    const ring = []
    for (let i = 0; i < 10; i++) {
      const angle = ((18 + i * 36) * Math.PI) / 180
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const via = at(TABLE.x + cos * 3.8, TABLE.z + sin * 3.8)
      ring.push(via)
      const face = Math.atan2(-cos, -sin)
      const chair = block({ kind: 'chair', x: TABLE.x + cos * 2.65, z: TABLE.z + sin * 2.65, w: 0.7, d: 0.7, face })
      seat(TABLE.x + cos * 2.65, TABLE.z + sin * 2.65, face, 'sit', via, chair)
    }
    chain([...ring, ring[0]])
    edge(inner, ring[2])
    for (const x of [-4.4, 4.4]) seat(x, 4.3, Math.PI, 'stand', inner)
    seats.sort((a, b) => (a.pose === 'stand') - (b.pose === 'stand'))
  }

  if (room.kind === 'lounge') {
    const m = -sx
    const hub = at(-3.6 * m, 0)
    const xs = [-1.6, 0.2, 2].map(x => x * m)
    chain([inner, hub, ...xs.map(x => at(x, 0))])
    for (const [z, face] of [[-1.55, 0], [1.55, Math.PI]]) {
      const sofa = block({ kind: 'sofa', x: 0.2 * m, z: z * 1.1, w: 5.4, d: 1.1, face })
      for (const x of xs) seat(x, z, face, 'lounge', at(x, 0), sofa)
    }
    chain([hub, at(-3.6 * m, -3.4), ...[-2, 0, 2, 3.8].map(x => at(x * m, -3.4))])
    for (const x of [-2, 0, 2, 3.8]) seat(x * m, -3.7, Math.PI, 'drink', at(x * m, -3.4))
    chain([hub, at(-3.6 * m, 3.8), ...[-1.5, 1.5].map(x => at(x * m, 3.8))])
    for (const x of [-1.5, 1.5]) seat(x * m, 4.1, Math.PI, 'drink', at(x * m, 3.8))
    block({ kind: 'counter', x: 0.6 * m, z: -4.75, w: 6, d: 0.8 })
  }

  const wallItems = {
    reading: [-3.3, 0, 3.3].map(x => ({ kind: 'shelf', x, z: -4.95, w: 2.8, d: 0.5 })),
    running: [-3.9, -1.3, 1.3, 3.9].map(x => ({ kind: 'rack', x, z: -4.95, w: 1.7, d: 0.6 })),
    external: [{ kind: 'wallscreen', x: 0, z: -5.05, w: 7, d: 0.3 }],
    coding: [{ kind: 'board', x: 0, z: -5.05, w: 5, d: 0.3 }],
    thinking: [{ kind: 'board', x: 0, z: -5.05, w: 5, d: 0.3 }],
  }
  for (const item of wallItems[key] ?? []) block(item)
}

for (const [key, room] of Object.entries(ROOMS)) buildRoom(key, room)

const junctions = [-LANE, LANE].flatMap(x => [-LANE, LANE].map(z => node(x, z)))
const outers = Object.values(ROOMS).map(room => {
  const [sx, sz] = SIDES[room.door]
  return node(room.x + sx * (HALF + CORRIDOR / 2), room.z + sz * (HALF + CORRIDOR / 2))
})
const exits = [-LANE, 0, LANE].map(x => node(x, EXIT_Z))
chain(exits)

function buildYard() {
  const seats = (SEATS.smoking = [])
  const ring = []
  const spots = []
  for (let i = 0; i < 20; i++) {
    const angle = ((-90 + i * 18) * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const via = node(YARD.x + cos * YARD.r, YARD.z + sin * YARD.r)
    ring.push(via)
    const reach = i % 2 ? 2.3 : 3.3
    spots.push({ via, inner: i % 2, x: YARD.x + cos * reach, z: YARD.z + sin * reach, face: Math.atan2(-cos, -sin) })
  }
  chain([...ring, ring[0]])
  edge(exits[1], ring[0])
  spots.sort((a, b) => b.inner - a.inner || b.z - a.z)
  for (const { via, x, z, face } of spots) {
    const id = node(x, z)
    edge(via, id)
    seats.push({ node: id, x, z, face, pose: 'smoke' })
  }
}
buildYard()

for (const line of [-LANE, LANE]) {
  const hubs = [...junctions, ...outers, ...exits]
  chain(hubs.filter(i => Math.abs(NODES[i].z - line) < 1e-6).sort((a, b) => NODES[a].x - NODES[b].x))
  chain(hubs.filter(i => Math.abs(NODES[i].x - line) < 1e-6).sort((a, b) => NODES[a].z - NODES[b].z))
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

function offEdge(point, [a, b]) {
  const from = NODES[a]
  const dx = NODES[b].x - from.x
  const dz = NODES[b].z - from.z
  const t = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.z - from.z) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(point.x - from.x - dx * t, point.z - from.z - dz * t)
}

const links = NODES.map(() => [])
for (const [a, b] of EDGES) {
  links[a].push(b)
  links[b].push(a)
}

export function route(from, goal) {
  const start = { x: from.x, z: from.z }
  let best = EDGES[0]
  let gap = Infinity
  for (const candidate of EDGES) {
    const off = offEdge(start, candidate)
    if (off < gap) [best, gap] = [candidate, off]
  }
  const cost = NODES.map(() => Infinity)
  const back = []
  const open = new Set(best)
  for (const i of best) cost[i] = distance(start, NODES[i])
  while (open.size) {
    let current
    for (const i of open) if (current === undefined || cost[i] < cost[current]) current = i
    if (current === goal) break
    open.delete(current)
    for (const i of links[current]) {
      const next = cost[current] + distance(NODES[current], NODES[i])
      if (next >= cost[i]) continue
      cost[i] = next
      back[i] = current
      open.add(i)
    }
  }
  const path = []
  for (let i = goal; i !== undefined; i = back[i]) path.unshift({ x: NODES[i].x, z: NODES[i].z })
  return path
}
