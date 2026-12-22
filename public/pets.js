import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { GATE_Z } from './nav.js'
import { glow, solid, geo, put, css, canvasTexture, FONT } from './kit.js'
import { still } from './life.js'
import { createBrain, SPECIES, YARD_SHELTER } from './petbrain.js'
import { floorHeight } from './petnav.js'
import { createBody, petMaterials } from './petbody.js'

const STORE = 'office-pets'
const BUBBLES = 8
const PUFFS = 22
const STARS = 7
const HEIGHT = { bird: 0.85, cat: 1.25, dog: 1.75, goat: 1.6, cow: 2 }
const SHADOW = { bird: 0.3, cat: 0.55, dog: 0.85, goat: 0.75, cow: 1.35 }
const TINT = { '♥': 0xff5a9a, '!': 0xffd000, 'Zz': 0x86a5f7, '♪': 0x39ff14, 'FSSSS!': 0xff6f6f, 'MUUU': 0xffffff }

const zero = () => ({ pitch: 0, drop: 0, roll: 0, head: 0, turn: 0, front: 0, hind: 0, frontDrop: 0, hindDrop: 0, frontLength: 1, tail: 0, puff: 1 })

function toggleButton(onToggle) {
  const button = Object.assign(document.createElement('button'), { type: 'button', id: 'office-pets' })
  const phone = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)')
  const style = document.createElement('style')
  style.textContent = 'html body #office-pets { min-height: 28px; padding: 4px 10px; font-size: 10px; } html body #office-dock > #office-pets { display: block; width: 100%; min-height: 44px; margin-top: 10px; }'
  document.head.append(style)
  const place = () => document.getElementById(phone.matches ? 'office-dock' : 'office-foot')?.append(button)
  phone.addEventListener('change', place)
  button.addEventListener('click', onToggle)
  place()
  return button
}

function pose(pet, want) {
  Object.assign(want, { pitch: 0, drop: 0, roll: 0, head: 0, turn: 0, front: 0, hind: 0, frontDrop: 0, hindDrop: 0, frontLength: 1, tail: 0, puff: 1 })
  const hip = pet.hip
  switch (pet.pet.pose) {
    case 'sit':
    case 'groom':
      Object.assign(want, { pitch: -0.55, drop: -hip * 0.34, hind: -1.45, hindDrop: hip * 0.72, frontLength: 1.14, frontDrop: -hip * 0.12, head: 0.5, tail: -0.35 })
      if (pet.pet.pose === 'groom') want.head = 1.15
      break
    case 'lie':
    case 'sleep':
      Object.assign(want, { drop: -hip * 0.68, front: -1.5, hind: -1.5, frontDrop: hip * 0.78, hindDrop: hip * 0.78, tail: -0.4 })
      if (pet.pet.pose === 'sleep') Object.assign(want, { head: 0.55, roll: 0.12, turn: 0.5 })
      break
    case 'arch':
      Object.assign(want, { drop: 0.07, head: 0.5, tail: 0.9, puff: 1.3, frontLength: 1.08 })
      break
    case 'crouch':
      Object.assign(want, { drop: -hip * 0.35, front: -0.5, hind: 0.5, frontDrop: hip * 0.2, hindDrop: hip * 0.2, head: 0.25 })
      break
    case 'graze':
      Object.assign(want, { pitch: 0.12, head: 0.85, tail: 0.3 })
      break
    case 'sniff':
      Object.assign(want, { head: 0.5, tail: 0.45 })
      break
    case 'play':
      Object.assign(want, { pitch: 0.22, drop: -0.04, head: -0.25, tail: 0.7 })
      break
    case 'butt':
      Object.assign(want, { pitch: 0.14, head: 1.05, tail: 0.6 })
      break
  }
}

export function createPets({ scene, yard, people, info }) {
  const materials = petMaterials()
  const events = []
  const brain = createBrain({
    people: () => people.values(),
    still: () => still.matches,
    emit: (type, who, detail) => events.push([type, who, detail]),
  })

  const bodies = brain.pets.map(pet => {
    const body = createBody(pet, materials)
    scene.add(body.mesh)
    return { ...body, pet, hip: body.home.body.y, now: zero(), want: zero(), phase: Math.random() * 7, mouth: 0, blink: Math.random() * 4, outside: false }
  })

  const card = solid(0x7a5c38, 0.95)
  const shelter = new THREE.Group()
  const { x: boxX, z: boxZ } = YARD_SHELTER
  put(shelter, geo.box(1.7, 0.07, 1.5), card, boxX, 1.08, boxZ - 0.1, 0.06)
  put(shelter, geo.box(1.6, 1.1, 0.07), card, boxX, 0.5, boxZ - 0.8)
  put(shelter, geo.box(0.07, 1.1, 1.35), card, boxX - 0.8, 0.5, boxZ - 0.12)
  put(shelter, geo.box(0.07, 1.1, 1.35), card, boxX + 0.8, 0.5, boxZ - 0.12)
  yard.add(shelter)

  const flat = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2)
  const shadow = new THREE.MeshBasicMaterial({ color: 0x000000, map: glow(0xffffff, 1).map, transparent: true, opacity: 0.8, depthWrite: false })
  const shadows = [scene, yard].map(parent => {
    const mesh = new THREE.InstancedMesh(flat, shadow, brain.pets.length)
    mesh.frustumCulled = false
    parent.add(mesh)
    return mesh
  })

  const handle = new THREE.TorusGeometry(0.075, 0.022, 5, 10).translate(0.11, 0, 0)
  const cup = new THREE.CylinderGeometry(0.095, 0.085, 0.23, 9)
  const mugs = new THREE.InstancedMesh(mergeGeometries([cup, handle]), new THREE.MeshStandardMaterial({ color: 0xf2ece2, emissive: 0x4a4450, roughness: 0.4 }), Math.max(1, brain.mugs.length))
  mugs.frustumCulled = false
  scene.add(mugs)

  const cloud = new THREE.IcosahedronGeometry(1, 0)
  const spark = new THREE.OctahedronGeometry(1, 0)
  const dusts = [0, 1].map(() => {
    const puffs = new THREE.InstancedMesh(cloud, new THREE.MeshBasicMaterial({ color: 0xbdb6ce, transparent: true, opacity: 0.82, depthWrite: false }), PUFFS)
    const stars = new THREE.InstancedMesh(spark, new THREE.MeshBasicMaterial({ color: 0xffd000 }), STARS)
    puffs.frustumCulled = stars.frustumCulled = false
    puffs.visible = stars.visible = false
    puffs.renderOrder = 5
    return { puffs, stars, t: 0, duration: 0, x: 0, y: 0, z: 0 }
  })

  const words = new Map()
  function word(text) {
    if (words.has(text)) return words.get(text)
    const texture = canvasTexture(192, 96, ctx => {
      ctx.font = `${text.length > 3 ? 46 : 62}px ${FONT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 12
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#0b0a10'
      ctx.strokeText(text, 96, 50)
      ctx.fillStyle = css(TINT[text] ?? 0xf4f0fb)
      ctx.fillText(text, 96, 50)
    })
    const material = new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, fog: false })
    words.set(text, material)
    return material
  }
  const bubbles = Array.from({ length: BUBBLES }, () => {
    const sprite = new THREE.Sprite()
    sprite.scale.set(1.7, 0.85, 1)
    sprite.renderOrder = 11
    sprite.visible = false
    return { sprite, who: null, t: 9, lift: 0 }
  })
  let cursor = 0

  function emote(who, text) {
    const bubble = bubbles.find(item => item.who === who) ?? bubbles[cursor++ % BUBBLES]
    bubble.who = who
    bubble.t = 0
    bubble.lift = who.kind ? HEIGHT[who.species] : 3.7
    bubble.sprite.material = word(text)
    bubble.sprite.visible = true
  }

  let enabled = localStorage.getItem(STORE) !== 'off'
  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()
  const spot = new THREE.Vector3()
  const scale = new THREE.Vector3()

  const button = toggleButton(() => {
    enabled = !enabled
    localStorage.setItem(STORE, enabled ? 'on' : 'off')
    apply()
  })

  function apply() {
    button.textContent = `Pets: ${enabled ? 'ligados' : 'desligados'}`
    button.setAttribute('aria-pressed', String(enabled))
    for (const { mesh } of bodies) mesh.visible = enabled
    for (const mesh of [...shadows, mugs, shelter]) mesh.visible = enabled
    for (const dust of dusts) dust.puffs.visible = dust.stars.visible = false
    for (const bubble of bubbles) {
      bubble.sprite.visible = false
      bubble.t = 9
    }
    if (!enabled) {
      brain.gestures.clear()
      info.hide()
    }
  }
  apply()

  addEventListener('office:lightning', () => enabled && brain.flash())

  function handleEvents() {
    for (const [type, who, detail] of events) {
      if (type === 'sound') {
        const body = bodies.find(item => item.pet === who)
        if (body && detail !== 'purr') body.mouth = 0.45
        dispatchEvent(new CustomEvent('office:pet', { detail: { sound: detail, x: who.x, z: who.z } }))
      }
      if (type === 'emote') emote(who, detail)
      if (type === 'dust' && !still.matches) {
        const dust = dusts.find(item => item.t >= item.duration) ?? dusts[0]
        Object.assign(dust, { t: 0, duration: detail, x: who.x, y: who.y, z: who.z })
        const parent = who.z > GATE_Z ? yard : scene
        parent.add(dust.puffs, dust.stars)
        dust.puffs.visible = dust.stars.visible = true
      }
    }
    events.length = 0
  }

  function animateBody(body, delta, time) {
    const { pet, bones, home, now, want, mesh } = body
    const quiet = still.matches
    const outside = pet.z > GATE_Z
    if (outside !== body.outside) {
      body.outside = outside
      ;(outside ? yard : scene).add(mesh)
      mesh.material = outside ? materials.outdoor : materials.indoor
    }
    pose(body, want)
    const ease = quiet ? 1 : Math.min(1, delta * 8)
    for (const key in now) now[key] += (want[key] - now[key]) * ease

    const moving = pet.moving > 0 && !quiet
    if (moving) body.phase += delta * (4 + pet.moving * (pet.species === 'cow' ? 3 : 3.6))
    const stride = moving ? Math.sin(body.phase) * (pet.moving > pet.kind.speed * 1.5 ? 0.85 : 0.55) : 0
    const idle = quiet ? 0 : time + body.blink

    const root = bones.root
    root.position.set(pet.x, pet.y + pet.lift + (moving ? Math.abs(Math.cos(body.phase)) * 0.05 : 0), pet.z)
    if (pet.pose === 'play' && !quiet) root.position.y += Math.abs(Math.sin(time * 9 + body.blink)) * 0.14
    if (pet.species === 'goat' && pet.pose === 'stand' && !quiet && !moving) root.position.y += Math.max(0, Math.sin(idle * 2.2) - 0.82) * 1.8
    root.rotation.y = pet.yaw

    const trunk = bones.body
    trunk.position.y = home.body.y + now.drop + (quiet ? 0 : Math.sin(idle * 2.4) * 0.008)
    trunk.rotation.set(now.pitch, 0, now.roll)
    trunk.scale.set(1, now.puff, 1)

    const talking = body.mouth > 0
    body.mouth -= delta
    bones.jaw.rotation.x = talking && !quiet ? Math.abs(Math.sin(body.mouth * 20)) * 0.55 : talking ? 0.4 : 0

    const look = !moving && !quiet && (pet.pose === 'sit' || pet.pose === 'stand') ? Math.sin(idle * 0.7) * 0.5 : 0
    const groom = !quiet && pet.pose === 'groom' ? Math.sin(time * 9) * 0.18 : 0
    const sniff = !quiet && (pet.pose === 'sniff' || pet.pose === 'graze') ? Math.sin(time * 11) * 0.08 : 0
    bones.head.rotation.set(now.head + groom + sniff - (talking ? 0.2 : 0), now.turn + look, 0)

    const shut = pet.pose === 'sleep' || (!quiet && (idle % 3.7) < 0.12)
    bones.eyes.scale.y = shut ? 0.12 : 1

    const chewing = pet.species === 'goat' && pet.pose === 'graze'
    bones.item.scale.setScalar(chewing || pet.species !== 'goat' ? 1 : 0.001)
    if (chewing && !quiet) bones.jaw.rotation.x = Math.abs(Math.sin(time * 9)) * 0.3

    if (pet.species === 'bird') return animateBird(body, time, stride, quiet)

    const happy = pet.species === 'dog' && !quiet && pet.pose !== 'sleep' && pet.pose !== 'arch'
    const wag = happy ? Math.sin(time * (pet.pose === 'sit' || pet.pose === 'play' ? 13 : 5) + body.blink) * 0.55 : quiet ? 0 : Math.sin(idle * 2) * 0.3
    bones.tail.rotation.set(now.tail, wag, 0)
    bones.tip.rotation.set(now.tail * 0.4, wag * 0.6, pet.species === 'cat' && !quiet ? Math.sin(idle * 1.6) * 0.35 : 0)

    for (const [name, front, phase] of [['fl', true, 1], ['fr', true, -1], ['bl', false, -1], ['br', false, 1]]) {
      const leg = bones[name]
      leg.rotation.x = (front ? now.front : now.hind) + stride * phase
      leg.position.y = home[name].y - (front ? now.frontDrop : now.hindDrop)
      leg.scale.y = front ? now.frontLength : 1
    }
    if (pet.pose === 'groom' && !quiet) bones.fr.rotation.x = -1.7 + Math.sin(time * 9) * 0.2
    if (pet.species === 'cow' && !quiet) bones.tail.rotation.z = Math.sin(idle * 1.8) * 0.45
  }

  function animateBird(body, time, stride, quiet) {
    const { pet, bones, home } = body
    const flying = pet.mode === 'fly' && !quiet
    const flap = flying ? Math.sin(time * 26) * 1.1 + 0.5 : pet.pose === 'play' && !quiet ? Math.abs(Math.sin(time * 14)) : 0
    bones.wl.rotation.set(0, 0, -flap)
    bones.wr.rotation.set(0, 0, flap)
    bones.body.rotation.x = flying ? 0.55 : pet.pose === 'sleep' ? 0.2 : 0
    bones.body.position.y = home.body.y - (pet.pose === 'sleep' || pet.pose === 'lie' ? 0.07 : 0)
    bones.head.rotation.x += flying ? -0.45 : 0
    bones.crest.rotation.x = body.mouth > 0 || pet.pose === 'arch' ? 0.35 : flying ? -0.5 : quiet ? 0 : Math.sin(time * 1.7) * 0.12
    bones.tail.rotation.set(flying ? -0.2 : 0, 0, 0)
    bones.fl.rotation.x = flying ? 1.1 : stride
    bones.fr.rotation.x = flying ? 1.1 : -stride
  }

  const reach = new THREE.Vector3()
  function gesture(person, data, time) {
    if (!person.group.visible || person.walking || person.path.length) return
    const quiet = still.matches
    const weight = quiet ? 1 : Math.min(1, data.t * 3, (data.duration - data.t) * 3)
    if (weight <= 0) return
    const { torso, head, arms, body } = person
    const facing = body.rotation.y
    reach.set(data.pet.x - person.group.position.x - body.position.x, 0, data.pet.z - person.group.position.z - body.position.z)
    const side = reach.x * Math.cos(facing) - reach.z * Math.sin(facing)
    const ahead = reach.x * Math.sin(facing) + reach.z * Math.cos(facing)
    const blend = (object, axis, target) => (object.rotation[axis] += (target - object.rotation[axis]) * weight)
    if (data.kind === 'jolt') {
      blend(torso, 'x', -0.3)
      blend(head, 'x', -0.4)
      for (let i = 0; i < 2; i++) {
        blend(arms[i].shoulder, 'x', -1.5)
        blend(arms[i].shoulder, 'z', i ? 0.7 : -0.7)
      }
      return
    }
    let arm = side > 0 ? 1 : 0
    if (arm === 1 && (person.smoking || person.onCall || person.mug.visible)) arm = 0
    const { shoulder, elbow } = arms[arm]
    const stroke = quiet ? 0 : Math.sin(time * 8) * 0.22
    blend(shoulder, 'x', (person.sit > 0.5 ? -0.55 : -0.7) + stroke)
    blend(shoulder, 'z', arm ? 0.35 : -0.35)
    blend(elbow, 'x', -0.3 - stroke * 0.6)
    blend(torso, 'x', person.sit > 0.5 ? 0.18 : 0.34)
    blend(head, 'x', 0.35)
    blend(head, 'y', Math.max(-1, Math.min(1, Math.atan2(side, Math.abs(ahead) + 0.2))))
  }

  function placeMugs() {
    brain.mugs.forEach((mug, i) => {
      const t = mug.fallen < 0 ? 0 : Math.min(1, mug.fallen / (still.matches ? 0.001 : 0.5))
      spot.set(mug.x + t * 0.25, mug.y + 0.11 + (0.1 - mug.y - 0.11) * t * t, mug.z + t * 0.75)
      turn.setFromEuler(euler.set(t * Math.PI * 0.5, i, t * 2))
      mugs.setMatrixAt(i, matrix.compose(spot, turn, scale.setScalar(1)))
    })
    mugs.instanceMatrix.needsUpdate = true
  }

  function animateDust(dust, delta) {
    if (dust.t >= dust.duration) return
    dust.t += delta
    const { puffs, stars, t, duration, x, y, z } = dust
    if (t >= duration) return (puffs.visible = stars.visible = false)
    const swell = Math.min(1, t * 5, (duration - t) * 3)
    for (let i = 0; i < PUFFS; i++) {
      const angle = i * 2.4 + t * (i % 2 ? 5 : -4)
      const radius = 0.25 + ((i * 37) % 11) / 16
      spot.set(x + Math.cos(angle) * radius * swell, y + 0.25 + ((i * 13) % 9) / 14 + Math.sin(t * 12 + i) * 0.12, z + Math.sin(angle) * radius * swell)
      turn.setFromEuler(euler.set(i, t * 3, i * 2))
      puffs.setMatrixAt(i, matrix.compose(spot, turn, scale.setScalar((0.17 + ((i * 7) % 5) * 0.045) * swell)))
    }
    for (let i = 0; i < STARS; i++) {
      const angle = (i / STARS) * Math.PI * 2 + t * 6
      const out = 1 + Math.sin(t * 9 + i * 3) * 0.3
      spot.set(x + Math.cos(angle) * out, y + 0.7 + Math.sin(t * 7 + i * 2) * 0.5, z + Math.sin(angle) * out)
      turn.setFromEuler(euler.set(t * 8, i, t * 5))
      stars.setMatrixAt(i, matrix.compose(spot, turn, scale.setScalar(0.11 * swell)))
    }
    puffs.instanceMatrix.needsUpdate = stars.instanceMatrix.needsUpdate = true
  }

  function animateBubbles(delta) {
    for (const bubble of bubbles) {
      if (bubble.t > 1.7) continue
      bubble.t += delta
      const { sprite, who, t, lift } = bubble
      if (t > 1.7) {
        sprite.visible = false
        continue
      }
      const x = who.kind ? who.x : who.group.position.x
      const y = who.kind ? who.y : 0
      const z = who.kind ? who.z : who.group.position.z
      const parent = z > GATE_Z ? yard : scene
      if (sprite.parent !== parent) parent.add(sprite)
      sprite.position.set(x, y + lift + (still.matches ? 0 : Math.min(1, t) * 0.35), z)
    }
  }

  function describe(pet) {
    if (!enabled) return null
    return {
      title: pet.name,
      about: pet.about,
      rows: [['Espécie', SPECIES[pet.species].label], ['Humor', pet.mood], ['Agora', pet.doing], ['Última', pet.last]],
    }
  }

  return {
    brain,
    animate(delta, time, conditions) {
      if (!enabled) return
      brain.raining = conditions.rain > 0.25
      brain.update(delta)
      handleEvents()
      shadows[0].count = shadows[1].count = 0
      for (const body of bodies) {
        const { pet } = body
        animateBody(body, delta, time)
        const perched = pet.mode === 'perch' || pet.mode === 'ride'
        const mesh = shadows[body.outside ? 1 : 0]
        const size = SHADOW[pet.species]
        if (pet.mode === 'ride') continue
        matrix.makeScale(size, 1, size).setPosition(pet.x, (perched ? pet.y : floorHeight(pet.x, pet.z)) + 0.035, pet.z)
        mesh.setMatrixAt(mesh.count++, matrix)
      }
      shadows[0].instanceMatrix.needsUpdate = shadows[1].instanceMatrix.needsUpdate = true
      for (const [person, data] of brain.gestures) gesture(person, data, time)
      placeMugs()
      for (const dust of dusts) animateDust(dust, delta)
      animateBubbles(delta)
    },
    hit(x, y, camera) {
      if (!enabled) return null
      const unit = (camera.zoom * innerHeight) / (camera.top - camera.bottom)
      let best = null
      for (const pet of brain.pets) {
        spot.set(pet.x, pet.y + HEIGHT[pet.species] * 0.45, pet.z).project(camera)
        const distance = Math.hypot(((spot.x + 1) / 2) * innerWidth - x, ((1 - spot.y) / 2) * innerHeight - y)
        const around = Math.max(matchMedia('(pointer: coarse)').matches ? 20 : 12, SPECIES[pet.species].size * 1.15 * unit)
        if (distance < around && (!best || distance < best.distance)) best = { pet, distance }
      }
      return best && { distance: best.distance, open: () => info.show(() => describe(best.pet)) }
    },
  }
}
