import * as THREE from 'three'
import { GATE_Z } from './nav.js'
import { css, canvasTexture, FONT } from './kit.js'
import { still } from './life.js'

const BUBBLES = 12
const LIFE = 1.7
const TINT = { '♥': 0xff5a9a, '!': 0xffd000, 'Zz': 0x86a5f7, '♪': 0x39ff14, 'FSSSS!': 0xff6f6f, 'EI, PAROU!': 0xffd000, 'café?': 0xffb86b }

export function createEmotes({ scene, yard, heights }) {
  const words = new Map()
  function word(text) {
    if (words.has(text)) return words.get(text)
    const texture = canvasTexture(256, 96, ctx => {
      ctx.font = `${text.length > 7 ? 36 : text.length > 3 ? 46 : 62}px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 12
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#0b0a10'
      ctx.strokeText(text, 128, 50)
      ctx.fillStyle = css(TINT[text] ?? 0xf4f0fb)
      ctx.fillText(text, 128, 50)
    })
    const material = new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, fog: false })
    words.set(text, material)
    return material
  }

  const bubbles = Array.from({ length: BUBBLES }, () => {
    const sprite = new THREE.Sprite()
    sprite.scale.set(2.27, 0.85, 1)
    sprite.renderOrder = 11
    sprite.visible = false
    return { sprite, who: null, t: LIFE }
  })
  let cursor = 0

  return {
    say(who, text) {
      const bubble = bubbles.find(item => item.who === who) ?? bubbles[cursor++ % BUBBLES]
      bubble.who = who
      bubble.t = 0
      bubble.sprite.material = word(text)
      bubble.sprite.visible = true
    },
    clear(match) {
      for (const bubble of bubbles) {
        if (!bubble.who || !match(bubble.who)) continue
        bubble.sprite.visible = false
        bubble.t = LIFE
      }
    },
    update(delta) {
      for (const bubble of bubbles) {
        if (bubble.t >= LIFE) continue
        bubble.t += delta
        const { sprite, who, t } = bubble
        if (t >= LIFE) {
          sprite.visible = false
          continue
        }
        const x = who.kind ? who.x : who.group.position.x
        const y = who.kind ? who.y + heights[who.species] : who.group.position.y + 3.7 * Math.max(1, who.scale ?? 1)
        const z = who.kind ? who.z : who.group.position.z
        const parent = z > GATE_Z ? yard : scene
        if (sprite.parent !== parent) parent.add(sprite)
        sprite.position.set(x, y + (still.matches ? 0 : Math.min(1, t) * 0.35), z)
      }
    },
  }
}
