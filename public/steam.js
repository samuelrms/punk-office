import * as THREE from 'three'
import { ROOMS } from './nav.js'
import { createSmoke } from './smoke.js'
import { still } from './life.js'

const source = new THREE.Vector3()

export function createSteam(scene) {
  const puffs = createSmoke(new THREE.Vector3(0, -1000, 0))
  puffs.mesh.material.uniforms.cold.value.set(0xf2eefc)
  scene.add(puffs.mesh)

  const machine = { smoking: true, wisp: 0 }
  const spout = new THREE.Vector3(ROOMS.idle.x - 1.4, 2.12, ROOMS.idle.z - 4.55)

  function rise(owner, point, delta, size) {
    if (still.matches) {
      for (let i = 0; i < 2; i++) puffs.mark(point.x + i * 0.05, point.y + 0.16 + i * 0.2, point.z, (0.18 + i * 0.1) * size, 0.5 - i * 0.2)
      return
    }
    owner.wisp += delta * 5
    if (owner.wisp < 1) return
    owner.wisp %= 1
    puffs.emit(owner, point, (Math.random() - 0.5) * 0.06, 0.42 + Math.random() * 0.16, (Math.random() - 0.5) * 0.06, 1.7, 0.13 * size, 0.42 * size, 0.55)
  }

  return {
    cup(person, delta) {
      const { steam, mug, group, scale } = person
      steam.smoking = mug.visible && group.visible
      if (!steam.smoking) return
      mug.getWorldPosition(source)
      source.y += 0.12 * scale
      rise(steam, source, delta, scale)
    },
    update(delta) {
      rise(machine, spout, delta, 1.3)
      puffs.update(delta, 1)
    },
  }
}
