import * as THREE from 'three'
import { PINK, GREEN, CYAN, PURPLE, FONT, css, random, canvasTexture } from './kit.js'

export function splatter(ctx, next, x, y, color, radius) {
  ctx.fillStyle = color
  for (let i = 0; i < 90; i++) {
    const angle = next() * Math.PI * 2
    const reach = Math.pow(next(), 2) * radius
    ctx.beginPath()
    ctx.arc(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, next() * 4 + 0.5, 0, Math.PI * 2)
    ctx.fill()
  }
}

function grime(ctx, next, w, h, amount) {
  for (let i = 0; i < amount; i++) {
    ctx.fillStyle = next() > 0.55 ? '#ffffff0b' : '#00000059'
    ctx.fillRect(next() * w, next() * h, next() * 5 + 1, next() * 3 + 1)
  }
}

const PATTERNS = {
  reading(ctx, next, w, h) {
    for (let y = 0; y < h; y += 32) {
      for (let x = -next() * 120; x < w; x += 150) {
        ctx.fillStyle = ['#1b1416', '#221719', '#17131a'][Math.floor(next() * 3)]
        ctx.fillRect(x, y, 147, 30)
      }
    }
  },
  coding(ctx, next, w, h) {
    ctx.strokeStyle = '#00e5ff1f'
    ctx.lineWidth = 2
    for (let i = 0; i < 36; i++) {
      let x = Math.floor(next() * 16) * 32
      let y = Math.floor(next() * 16) * 32
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let step = 0; step < 3; step++) {
        if (step % 2) y += (next() - 0.5) * 160
        else x += (next() - 0.5) * 160
        ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.strokeRect(x - 4, y - 4, 8, 8)
    }
  },
  running(ctx, next, w, h) {
    ctx.fillStyle = '#050506'
    for (let y = 8; y < h; y += 24) for (let x = 8 + (y % 48 ? 12 : 0); x < w; x += 28) ctx.fillRect(x, y, 16, 6)
    ctx.strokeStyle = '#ffffff14'
    for (let i = 0; i <= w; i += 128) ctx.strokeRect(i, -2, 0, h + 4)
  },
  thinking(ctx, next, w, h) {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#1d1c22' : '#0e0d12'
        ctx.fillRect(x * 64, y * 64, 64, 64)
      }
    }
  },
  meeting(ctx, next, w, h) {
    ctx.strokeStyle = '#b026ff66'
    ctx.lineWidth = 14
    ctx.beginPath()
    ctx.arc(w / 2, h / 2 - 12, 190, 0.1, Math.PI * 1.94)
    ctx.stroke()
    ctx.lineWidth = 3
    ctx.setLineDash([22, 14])
    ctx.beginPath()
    ctx.arc(w / 2, h / 2 - 12, 215, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
  },
  external(ctx, next, w, h) {
    ctx.strokeStyle = '#2d7dff33'
    ctx.lineWidth = 2
    for (let r = 50; r < 420; r += 56) {
      ctx.beginPath()
      ctx.arc(w / 2, 0, r, 0, Math.PI)
      ctx.stroke()
    }
  },
  waiting(ctx, next, w, h) {
    ctx.fillStyle = '#f5f50026'
    for (let x = -h; x < w; x += 70) {
      for (const top of [28, h - 62]) {
        ctx.beginPath()
        ctx.moveTo(x, top + 34)
        ctx.lineTo(x + 34, top)
        ctx.lineTo(x + 68, top)
        ctx.lineTo(x + 34, top + 34)
        ctx.fill()
      }
    }
  },
  idle(ctx, next, w, h) {
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        ctx.fillStyle = (x + y) % 2 ? '#2a0f24' : '#0d0b10'
        ctx.fillRect(x * 43, y * 43, 43, 43)
      }
    }
  },
}

export function floorTexture(key, color, seed) {
  return canvasTexture(512, 512, (ctx, w, h) => {
    const next = random(seed)
    ctx.fillStyle = '#141318'
    ctx.fillRect(0, 0, w, h)
    PATTERNS[key]?.(ctx, next, w, h)
    grime(ctx, next, w, h, 2400)
    ctx.globalAlpha = 0.13
    splatter(ctx, next, next() * w, h * 0.3 + next() * h * 0.6, css(color), 100)
    ctx.globalAlpha = 0.5
    ctx.strokeStyle = css(color)
    ctx.lineWidth = 5
    ctx.strokeRect(14, 14, w - 28, h - 28)
  })
}

export function asphaltTexture() {
  const texture = canvasTexture(256, 256, (ctx, w, h) => {
    const next = random(99)
    ctx.fillStyle = '#0f0e13'
    ctx.fillRect(0, 0, w, h)
    grime(ctx, next, w, h, 1400)
    ctx.strokeStyle = '#00000099'
    ctx.lineWidth = 4
    ctx.strokeRect(0, 0, w, h)
    ctx.fillStyle = '#ffffff1c'
    for (const x of [10, w - 14]) for (const y of [10, h - 14]) ctx.fillRect(x, y, 4, 4)
  })
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

export function brickTexture() {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    const next = random(41)
    ctx.fillStyle = '#0b0a0f'
    ctx.fillRect(0, 0, w, h)
    for (let row = 0; row < 8; row++) {
      for (let x = row % 2 ? -36 : 0; x < w; x += 72) {
        const shade = 24 + Math.floor(next() * 14)
        ctx.fillStyle = `rgb(${shade + 6},${shade},${shade + 14})`
        ctx.fillRect(x + 2, row * 32 + 2, 68, 28)
      }
    }
    grime(ctx, next, w, h, 1500)
    ctx.globalAlpha = 0.25
    for (const color of [PINK, CYAN, GREEN]) splatter(ctx, next, next() * w, next() * h, css(color), 80)
  })
}

export function signTexture(text, color, seed) {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    const next = random(seed)
    let size = 142
    ctx.font = `${size}px ${FONT}`
    while (ctx.measureText(text).width > w - 100) ctx.font = `${(size -= 4)}px ${FONT}`
    ctx.fillStyle = '#07070ad9'
    ctx.beginPath()
    ctx.moveTo(18, 30)
    ctx.lineTo(w - 30, 12)
    ctx.lineTo(w - 12, h - 50)
    ctx.lineTo(34, h - 34)
    ctx.fill()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = css(color)
    ctx.shadowBlur = 30
    ctx.fillStyle = css(color)
    ctx.fillText(text, w / 2, h / 2 - 8)
    ctx.shadowBlur = 0
    ctx.fillStyle = '#f4f4f8'
    ctx.fillText(text, w / 2 - 4, h / 2 - 12)
    const width = ctx.measureText(text).width
    ctx.fillStyle = '#07070a'
    ctx.fillRect(w / 2 - width / 2 - 10, h / 2 - 14, width + 20, 5)
    ctx.fillStyle = css(color)
    for (let i = 0; i < 9; i++) {
      const x = w / 2 - width / 2 + next() * width
      const length = 12 + next() * 40
      ctx.fillRect(x, h / 2 + size * 0.34, 4, length)
      ctx.beginPath()
      ctx.arc(x + 2, h / 2 + size * 0.34 + length, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    splatter(ctx, next, 60, 60, css(color), 60)
    splatter(ctx, next, w - 70, h - 70, css(color), 60)
  })
}

export function scrawlTexture(text, color, angle = 0) {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.translate(w / 2, h / 2)
    ctx.rotate(angle)
    let size = 150
    ctx.font = `italic ${size}px ${FONT}`
    while (ctx.measureText(text).width > w - 80) ctx.font = `italic ${(size -= 4)}px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = css(color)
    ctx.shadowBlur = 18
    ctx.lineWidth = 5
    ctx.strokeStyle = css(color)
    ctx.strokeText(text, 0, 0)
    ctx.globalAlpha = 0.4
    ctx.fillStyle = css(color)
    ctx.fillText(text, 8, 6)
  })
}

export function skull(ctx, x, y, size, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, size, Math.PI * 0.8, Math.PI * 2.2)
  ctx.lineTo(x + size * 0.5, y + size * 1.25)
  ctx.lineTo(x - size * 0.5, y + size * 1.25)
  ctx.closePath()
  ctx.fill()
  ctx.globalCompositeOperation = 'destination-out'
  for (const side of [-0.42, 0.42]) {
    ctx.beginPath()
    ctx.arc(x + side * size, y + size * 0.05, size * 0.27, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const side of [-0.22, 0.04, 0.3]) ctx.fillRect(x + side * size - size * 0.06, y + size * 0.85, size * 0.07, size * 0.42)
  ctx.globalCompositeOperation = 'source-over'
}

const POSTERS = [
  ['KERNEL', 'PÂNICO', 'AO VIVO', '#ff2bd6', '#0b0a10'],
  ['SEG', 'FAULT', 'TOUR 404', '#0b0a10', '#39ff14'],
  ['SEM', 'DEPLOY', 'NA SEXTA', '#f5f500', '#0b0a10'],
  ['OS', 'BUGS', 'DEMO TAPE', '#e8e8ee', '#b026ff'],
]

export const posterTextures = () => POSTERS.map(([first, second, foot, paper, ink], i) =>
  canvasTexture(256, 352, (ctx, w, h) => {
    const next = random(i * 77 + 3)
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.font = `66px ${FONT}`
    ctx.fillText(first, w / 2, 72, w - 20)
    ctx.fillText(second, w / 2, 138, w - 20)
    skull(ctx, w / 2, 212, 46, ink)
    ctx.font = `32px ${FONT}`
    ctx.fillText(foot, w / 2, 326, w - 20)
    for (let j = 0; j < 700; j++) {
      ctx.fillStyle = '#00000030'
      ctx.fillRect(next() * w, next() * h, 2, 2)
    }
    ctx.fillStyle = '#d8d0b0aa'
    for (const x of [-10, w - 50]) ctx.fillRect(x, 4, 60, 20)
  }))

export function screenTexture(kind) {
  const next = random(kind.length * 1234)
  let frame = 0
  const paint = (ctx, w, h) => {
    frame++
    if (kind === 'code') {
      ctx.fillStyle = '#071018'
      ctx.fillRect(0, 0, w, h)
      for (let row = 0; row < 10; row++) {
        const line = random((frame + row) * 911)
        let x = 8 + Math.floor(line() * 3) * 16
        for (let word = 0; word < 4; word++) {
          const width = 12 + line() * 46
          ctx.fillStyle = [css(CYAN), css(PINK), css(GREEN), '#d8d8f0'][Math.floor(line() * 4)]
          if (x + width < w - 8) ctx.fillRect(x, 10 + row * 15, width, 7)
          x += width + 7
        }
      }
    } else if (kind === 'terminal') {
      ctx.fillStyle = '#031004'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = css(GREEN)
      ctx.font = 'bold 15px Menlo, monospace'
      const lines = ['$ npm test', 'ok 128 passando', '$ git status', 'compilando...', '> build 98%', '$ ./deploy.sh', 'eita. de novo', '$ sudo make']
      for (let row = 0; row < 9; row++) ctx.fillText(lines[(frame + row) % lines.length], 8, 18 + row * 16)
      if (frame % 2) ctx.fillRect(100, h - 16, 9, 12)
    } else if (kind === 'doc') {
      ctx.fillStyle = '#e6e2f2'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#2a2438'
      ctx.fillRect(14, 12, 120, 12)
      for (let row = 0; row < 9; row++) ctx.fillRect(14, 36 + row * 13, 150 + ((row + Math.floor(frame / 6)) * 37) % 80, 5)
      ctx.fillStyle = '#ff2bd655'
      ctx.fillRect(10, 33 + (frame % 9) * 13, w - 20, 11)
    } else {
      ctx.fillStyle = '#060a1c'
      ctx.fillRect(0, 0, w, h)
      for (let bar = 0; bar < 12; bar++) {
        const height = 20 + Math.abs(Math.sin(frame * 0.3 + bar * 0.9)) * 70
        ctx.fillStyle = bar % 4 ? '#2d7dff' : css(PINK)
        ctx.fillRect(10 + bar * 20, h - 8 - height, 14, height)
      }
      ctx.strokeStyle = css(PURPLE)
      ctx.lineWidth = 3
      ctx.beginPath()
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, 34 + Math.sin(x * 0.07 + frame * 0.5) * 20 + next() * 6)
      ctx.stroke()
    }
  }
  const texture = canvasTexture(256, 160, paint)
  return {
    texture,
    tick() {
      paint(texture.image.getContext('2d'), 256, 160)
      texture.needsUpdate = true
    },
  }
}
