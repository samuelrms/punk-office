import * as THREE from 'three'
import { canvasTexture } from './kit.js'
import { low } from './light.js'

const W = 256
const H = 160
const INK = { key: '#ff5fe0', name: '#00e5ff', text: '#d8d8f0', str: '#7dff5c', dim: '#5d6486', warn: '#f5f500', bad: '#ff4d5e' }

const CODE = [
  [['key', 'const '], ['name', 'fila'], ['text', ' = []']],
  [['key', 'async function '], ['name', 'rodar'], ['text', '(item) {']],
  [['text', '  '], ['key', 'if '], ['text', '(!item.ok) '], ['key', 'return']],
  [['text', '  '], ['key', 'await '], ['name', 'salvar'], ['text', '(item)']],
  [['dim', '  // TODO: dormir']],
  [['text', '  log('], ['str', "'feito'"], ['text', ')']],
  [['text', '}']],
  [['key', 'export '], ['name', 'const '], ['text', 'porta = '], ['warn', '8080']],
  [['key', 'for '], ['text', '(const x '], ['key', 'of '], ['text', 'fila) {']],
  [['text', '  total += x.peso']],
  [['text', '}']],
  [['key', 'import '], ['text', 'caos '], ['key', 'from '], ['str', "'./caos'"]],
  [['name', 'testar'], ['text', '('], ['str', "'sem bug'"], ['text', ', () => {']],
  [['text', '  expect(bugs).toBe('], ['warn', '0'], ['text', ')']],
  [['text', '})']],
]

const TERMINAL = [
  [['name', '$ '], ['text', 'npm test']],
  [['str', ' ok '], ['text', 'fila vazia']],
  [['str', ' ok '], ['text', 'porta aberta']],
  [['str', ' 128 passando']],
  [['name', '$ '], ['text', 'git status']],
  [['warn', ' M src/caos.js']],
  [['name', '$ '], ['text', 'make build']],
  [['dim', ' compilando...']],
  [['text', ' [######....] 64%']],
  [['text', ' [##########] 100%']],
  [['name', '$ '], ['text', './deploy.sh']],
  [['bad', ' eita. de novo']],
  [['name', '$ '], ['text', 'tail -f app.log']],
  [['dim', ' 200 GET /saude']],
]

const REQUESTS = [
  [['key', 'GET  '], ['text', '/api/docs'], ['str', '  200']],
  [['key', 'POST '], ['text', '/api/busca'], ['str', '  201']],
  [['dim', '  { "itens": 12 }']],
  [['key', 'GET  '], ['text', '/api/avisos'], ['str', '  200']],
  [['key', 'GET  '], ['text', '/v2/manual'], ['warn', '  304']],
  [['dim', '  aguardando resposta...']],
  [['key', 'PUT  '], ['text', '/api/cache'], ['bad', '  503']],
  [['dim', '  tentando outra vez']],
]

const PEERS = [[30, 38], [86, 34], [210, 40], [232, 92], [196, 138], [70, 140], [28, 96], [160, 36]]

const STEPS = ['ler o problema', 'mapear o fluxo', 'comparar ideias', 'escolher o plano', 'revisar riscos', 'partir pra ação']

function window_(ctx, title, back, accent) {
  ctx.fillStyle = back
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff14'
  ctx.fillRect(0, 0, W, 18)
  ctx.fillStyle = accent
  ctx.fillRect(0, 18, W, 2)
  for (const [i, dot] of [INK.bad, INK.warn, INK.str].entries()) {
    ctx.fillStyle = dot
    ctx.fillRect(7 + i * 10, 6, 6, 6)
  }
  ctx.font = 'bold 11px Menlo, monospace'
  ctx.fillStyle = '#b8b8d0'
  ctx.fillText(title, 44, 13)
  ctx.font = 'bold 13px Menlo, monospace'
}

function write(ctx, parts, x, y, limit = Infinity) {
  for (const [ink, text] of parts) {
    const piece = text.slice(0, Math.max(0, limit))
    limit -= text.length
    ctx.fillStyle = INK[ink]
    ctx.fillText(piece, x, y)
    x += ctx.measureText(piece).width
  }
  return x
}

function typed(ctx, source, frame, x, top, rows, gutter) {
  const per = 4
  const head = Math.floor(frame / per) + rows - 1
  for (let row = 0; row < rows; row++) {
    const line = head - rows + 1 + row
    const parts = source[line % source.length]
    const y = top + row * 16
    if (gutter) write(ctx, [['dim', String((line % 90) + 1).padStart(2, ' ')]], 4, y)
    const length = parts.reduce((sum, [, text]) => sum + text.length, 0)
    const last = row === rows - 1
    const end = write(ctx, parts, x, y, last ? Math.ceil((length * ((frame % per) + 1)) / per) : Infinity)
    if (last && frame % 2) {
      ctx.fillStyle = INK.text
      ctx.fillRect(end + 2, y - 10, 7, 12)
    }
  }
}

const PAINT = {
  code(ctx, frame) {
    window_(ctx, 'editor · caos.js', '#08101c', '#00e5ff')
    typed(ctx, CODE, frame, 28, 34, 8, true)
  },
  terminal(ctx, frame) {
    window_(ctx, 'terminal', '#031206', '#39ff14')
    typed(ctx, TERMINAL, frame, 6, 34, 8, false)
  },
  external(ctx, frame) {
    window_(ctx, 'rede · requisições', '#07102a', '#2d7dff')
    typed(ctx, REQUESTS, frame, 8, 34, 7, false)
    ctx.fillStyle = '#2d7dff'
    ctx.fillRect(0, H - 6, (frame * 23) % W, 4)
  },
  thinking(ctx, frame) {
    window_(ctx, 'plano', '#171204', '#f5f500')
    const done = Math.floor(frame / 8) % (STEPS.length + 1)
    STEPS.forEach((step, i) => {
      const mark = i < done ? [['str', '[x] '], ['dim', step]] : i === done ? [['warn', `[${'|/-\\'[frame % 4]}] ${step}`]] : [['text', `[ ] ${step}`]]
      write(ctx, mark, 10, 38 + i * 17)
    })
    write(ctx, [['dim', `pensando${'.'.repeat(frame % 4)}`]], 10, H - 8)
  },
  network(ctx, frame) {
    window_(ctx, 'uplink · integrações', '#040a20', '#2d7dff')
    ctx.strokeStyle = '#2d7dff66'
    ctx.lineWidth = 1
    const hub = [W / 2, 90]
    PEERS.forEach(([x, y], i) => {
      ctx.beginPath()
      ctx.moveTo(...hub)
      ctx.lineTo(x, y)
      ctx.stroke()
      const along = ((frame + i * 3) % 12) / 12
      ctx.fillStyle = i % 3 ? '#00e5ff' : '#ff2bd6'
      ctx.fillRect(hub[0] + (x - hub[0]) * along - 3, hub[1] + (y - hub[1]) * along - 3, 6, 6)
      ctx.fillStyle = (frame + i) % 17 ? '#7dff5c' : '#ff4d5e'
      ctx.fillRect(x - 5, y - 5, 10, 10)
    })
    ctx.fillStyle = '#d8d8f0'
    ctx.fillRect(hub[0] - 9, hub[1] - 9, 18, 18)
  },
  arcade(ctx, frame) {
    ctx.fillStyle = '#12031f'
    ctx.fillRect(0, 0, W, H)
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 7; col++) {
        if ((col + row * 3 + Math.floor(frame / 9)) % 11 === 0) continue
        ctx.fillStyle = ['#ff2bd6', '#39ff14', '#00e5ff'][row]
        ctx.fillRect(22 + col * 30 + Math.sin(frame * 0.25) * 14, 24 + row * 24, 18, 12)
      }
    }
    const ship = W / 2 + Math.sin(frame * 0.2) * 90
    ctx.fillStyle = '#f5f500'
    ctx.fillRect(ship - 14, H - 22, 28, 10)
    ctx.fillRect(ship - 3, H - 30, 6, 8)
    ctx.fillRect(ship - 2, H - 34 - ((frame * 17) % 90), 4, 10)
  },
  ticket(ctx, frame) {
    ctx.fillStyle = '#180306'
    ctx.fillRect(0, 0, W, H)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#ff4d5e'
    ctx.font = 'bold 30px Menlo, monospace'
    ctx.fillText('SENHA', W / 2, 42)
    ctx.font = 'bold 76px Menlo, monospace'
    ctx.fillStyle = frame % 6 < 4 ? '#ffd0d4' : '#ff4d5e'
    ctx.fillText(String(40 + (Math.floor(frame / 40) % 60)).padStart(3, '0'), W / 2, 112)
    ctx.font = 'bold 18px Menlo, monospace'
    ctx.fillStyle = '#ff9aa4'
    ctx.fillText('aguarde sua vez', W / 2, 145)
    ctx.textAlign = 'left'
  },
}

export const SCREEN_GLOW = { code: 0x00e5ff, terminal: 0x39ff14, external: 0x2d7dff, thinking: 0xf5f500, network: 0x2d7dff, arcade: 0xb026ff, ticket: 0xff2e4d }

export function createScreens() {
  const made = new Map()
  let clock = 0
  function get(kind, variant = 0) {
    const key = `${kind}:${low ? 0 : variant}`
    if (made.has(key)) return made.get(key)
    let frame = variant * 37
    const texture = canvasTexture(W, H, ctx => PAINT[kind](ctx, frame))
    const screen = {
      material: new THREE.MeshBasicMaterial({ map: texture, fog: false, toneMapped: false }),
      used: false,
      tick() {
        PAINT[kind](texture.image.getContext('2d'), ++frame)
        texture.needsUpdate = true
      },
    }
    made.set(key, screen)
    return screen
  }
  return {
    get,
    tick(delta) {
      clock += delta
      if (clock < (low ? 0.33 : 0.16)) return false
      clock = 0
      for (const screen of made.values()) {
        if (screen.used) screen.tick()
        screen.used = false
      }
      return true
    },
  }
}
