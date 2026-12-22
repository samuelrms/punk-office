import { ROOMS, WALLS, CORRIDORS, FURNITURE, DECOR, STAGE, CRATES, YARD, GATE_Z, HALF } from './nav.js'

export const CELL = 0.3
const X0 = -21.6
const Z0 = -21
const COLS = 144
const ROWS = 188
const SIZE = COLS * ROWS
const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]

const rect = (x, z, w, d) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 })

export const YARD_AREA = { x0: -10.8, x1: 10.8, z0: GATE_Z - 0.2, z1: GATE_Z + 12.8 }

const FLOORS = [
  ...Object.values(ROOMS).map(room => rect(room.x, room.z, HALF * 2, HALF * 2)),
  ...CORRIDORS,
  { x0: -5.7, x1: 5.7, z0: 8.8, z1: 19.2 },
  { x0: -1.45, x1: 1.45, z0: GATE_Z - 1, z1: GATE_Z + 1 },
  { ...YARD_AREA, z0: GATE_Z + 0.15 },
]

export const STAGE_PROPS = [
  rect(STAGE.x - 3.5, STAGE.z - 2.4, 1.9, 1.2),
  rect(STAGE.x + 3.5, STAGE.z - 2.4, 1.9, 1.2),
  rect(STAGE.x, STAGE.z - 2, 4.2, 1.1),
  rect(STAGE.x + 2.6, STAGE.z + 0.6, 0.7, 0.5),
  rect(STAGE.x - 1.2, STAGE.z + 1, 0.3, 0.3),
]

function solids() {
  const found = WALLS.map(wall => rect(wall.x, wall.z, wall.w, wall.d))
  for (const items of Object.values(FURNITURE)) {
    for (const item of items) {
      if (item.kind === 'wallscreen' || item.kind === 'board' || item.kind === 'table') continue
      if (item.kind === 'chair') found.push(rect(item.x, item.z, 0.6, 0.6))
      else if (item.kind === 'sofa') found.push(rect(item.x, item.z, item.w, 1.2))
      else found.push(rect(item.x, item.z, item.w, item.d))
    }
  }
  for (const item of DECOR) found.push(rect(item.x, item.z, item.w, item.d))
  for (const [x, z, size] of CRATES) found.push(rect(YARD.x + x, YARD.z + z, size, size))
  found.push(...STAGE_PROPS)
  for (const side of [-1, 1]) found.push(rect(side * 12.15, GATE_Z, 21.4, 0.35))
  return found
}

const SOLIDS = solids()
const ROUND = [
  ...FURNITURE.meeting.filter(item => item.kind === 'table').map(({ x, z, r }) => ({ x, z, r })),
  { x: YARD.x, z: YARD.z, r: 0.95 },
]

const inFloor = (x, z) => FLOORS.some(f => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1)

export function clearance(x, z, radius) {
  if (!inFloor(x, z)) return false
  for (let i = 0; i < 8; i++) {
    if (!inFloor(x + Math.cos((i * Math.PI) / 4) * radius, z + Math.sin((i * Math.PI) / 4) * radius)) return false
  }
  for (const s of SOLIDS) {
    const dx = Math.max(s.x0 - x, 0, x - s.x1)
    const dz = Math.max(s.z0 - z, 0, z - s.z1)
    if (dx * dx + dz * dz < radius * radius) return false
  }
  return ROUND.every(c => Math.hypot(x - c.x, z - c.z) >= c.r + radius)
}

export function floorHeight(x, z) {
  if (z > GATE_Z) return -0.06
  return Math.abs(x - STAGE.x) < STAGE.w / 2 && Math.abs(z - STAGE.z) < STAGE.d / 2 ? STAGE.top : 0
}

export function createGrid(radius) {
  const free = new Uint8Array(SIZE)
  const cellX = i => X0 + (i % COLS) * CELL
  const cellZ = i => Z0 + Math.floor(i / COLS) * CELL
  for (let i = 0; i < SIZE; i++) free[i] = clearance(cellX(i), cellZ(i), radius) ? 1 : 0

  const region = new Int32Array(SIZE)
  const queue = new Int32Array(SIZE)
  let best = 0
  let largest = 0
  let regions = 0
  for (let start = 0; start < SIZE; start++) {
    if (!free[start] || region[start]) continue
    region[start] = ++regions
    queue[0] = start
    let tail = 1
    for (let head = 0; head < tail; head++) {
      const at = queue[head]
      for (const [dx, dz] of STEPS.slice(0, 4)) {
        const next = at + dx + dz * COLS
        if (next < 0 || next >= SIZE || !free[next] || region[next]) continue
        region[next] = regions
        queue[tail++] = next
      }
    }
    if (tail > largest) [largest, best] = [tail, regions]
  }
  const cells = []
  for (let i = 0; i < SIZE; i++) {
    if (region[i] !== best) free[i] = 0
    else cells.push(i)
  }

  const index = (x, z) => {
    const column = Math.round((x - X0) / CELL)
    const row = Math.round((z - Z0) / CELL)
    return column < 0 || row < 0 || column >= COLS || row >= ROWS ? -1 : row * COLS + column
  }
  const open = (x, z) => {
    const at = index(x, z)
    return at >= 0 && free[at] === 1
  }

  function nearest(x, z) {
    const column = Math.max(0, Math.min(COLS - 1, Math.round((x - X0) / CELL)))
    const row = Math.max(0, Math.min(ROWS - 1, Math.round((z - Z0) / CELL)))
    let found = -1
    let gap = Infinity
    for (let ring = 0; ring < 40 && found < 0; ring++) {
      for (let dz = -ring; dz <= ring; dz++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue
          const c = column + dx
          const r = row + dz
          if (c < 0 || r < 0 || c >= COLS || r >= ROWS || !free[r * COLS + c]) continue
          const distance = Math.hypot(X0 + c * CELL - x, Z0 + r * CELL - z)
          if (distance < gap) [found, gap] = [r * COLS + c, distance]
        }
      }
    }
    return found
  }

  function clear(x0, z0, x1, z1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CELL / 3))
    for (let i = 1; i <= steps; i++) {
      if (!open(x0 + ((x1 - x0) * i) / steps, z0 + ((z1 - z0) * i) / steps)) return false
    }
    return true
  }

  const cost = new Float32Array(SIZE)
  const from = new Int32Array(SIZE)
  const stamp = new Uint32Array(SIZE)
  const done = new Uint32Array(SIZE)
  const heap = new Int32Array(SIZE * 4)
  const rank = new Float32Array(SIZE * 4)
  const trail = new Int32Array(SIZE)
  let visit = 0
  let size = 0

  function push(node, value) {
    let at = size++
    while (at > 0) {
      const up = (at - 1) >> 1
      if (rank[up] <= value) break
      heap[at] = heap[up]
      rank[at] = rank[up]
      at = up
    }
    heap[at] = node
    rank[at] = value
  }

  function pop() {
    const top = heap[0]
    const node = heap[--size]
    const value = rank[size]
    let at = 0
    while (at * 2 + 1 < size) {
      let child = at * 2 + 1
      if (child + 1 < size && rank[child + 1] < rank[child]) child++
      if (rank[child] >= value) break
      heap[at] = heap[child]
      rank[at] = rank[child]
      at = child
    }
    heap[at] = node
    rank[at] = value
    return top
  }

  function path(x0, z0, x1, z1, out) {
    const start = nearest(x0, z0)
    const goal = nearest(x1, z1)
    if (start < 0 || goal < 0) return 0
    const goalColumn = goal % COLS
    const goalRow = Math.floor(goal / COLS)
    visit++
    size = 0
    stamp[start] = visit
    cost[start] = 0
    from[start] = -1
    push(start, 0)
    while (size) {
      const at = pop()
      if (at === goal) break
      if (done[at] === visit) continue
      done[at] = visit
      const column = at % COLS
      const row = Math.floor(at / COLS)
      for (let k = 0; k < 8; k++) {
        const [dx, dz, step] = STEPS[k]
        const c = column + dx
        const r = row + dz
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue
        const next = r * COLS + c
        if (!free[next] || (k > 3 && (!free[row * COLS + c] || !free[r * COLS + column]))) continue
        const total = cost[at] + step
        if (stamp[next] === visit && total >= cost[next]) continue
        stamp[next] = visit
        cost[next] = total
        from[next] = at
        const ax = Math.abs(c - goalColumn)
        const az = Math.abs(r - goalRow)
        push(next, total + Math.max(ax, az) + (Math.SQRT2 - 1) * Math.min(ax, az))
      }
    }
    if (stamp[goal] !== visit) return 0
    let length = 0
    for (let at = goal; at >= 0; at = from[at]) trail[length++] = at
    let count = 0
    let x = x0
    let z = z0
    let i = length - 1
    const room = out.length / 2
    while (i > 0 && count < room) {
      let next = i - 1
      while (next > 0 && clear(x, z, cellX(trail[next - 1]), cellZ(trail[next - 1]))) next--
      x = cellX(trail[next])
      z = cellZ(trail[next])
      out[count * 2] = x
      out[count * 2 + 1] = z
      count++
      i = next
    }
    if (!count) {
      out[0] = cellX(goal)
      out[1] = cellZ(goal)
      count = 1
    }
    return count
  }

  const random = () => cells[Math.floor(Math.random() * cells.length)]

  return { open, nearest, clear, path, random, cellX, cellZ, cells }
}
