import * as THREE from 'three'
import { ROOMS, SMOKING, YARD, HALF, GATE_Z, STAGE } from './nav.js'

const PLACES = { ...ROOMS, smoking: SMOKING, stage: { label: 'Palco' } }
const HOME_TARGET = new THREE.Vector3(-1.6, 0, 0)
const HOME_OFFSET = new THREE.Vector3(34, 50, 52.4)
const UP = new THREE.Vector3(0, 1, 0)
const BACK = HOME_OFFSET.clone().normalize()
const RIGHT = new THREE.Vector3().crossVectors(UP, BACK).normalize()
const SCREEN_UP = new THREE.Vector3().crossVectors(BACK, RIGHT)
const DURATION = 0.7
const MARGIN = 12
const MIN_FREE = 120
const FOLLOW_PIXELS = 80
const HUD = ['office-top', 'office-counts', 'office-dock', 'office-log', 'panel', 'office-chat', 'office-duty', 'ui-dialog', 'office-info', 'demo-banner']

const at = (x, y, z) => new THREE.Vector3(x, y, z)

function box(x0, x1, y1, z0, z1) {
  return [x0, x1].flatMap(x => [0, y1].flatMap(y => [z0, z1].map(z => at(x, y, z))))
}

function billboard(centre, width, height) {
  return [-1, 1].flatMap(side => [-1, 1].map(level => centre.clone().addScaledVector(RIGHT, side * width / 2).addScaledVector(SCREEN_UP, level * height / 2)))
}

function outline(key) {
  if (key === 'smoking') return box(YARD.x - 7.5, YARD.x + 7.5, 2.6, GATE_Z, YARD.z + 6)
  if (key === 'stage') return box(STAGE.x - STAGE.w / 2, STAGE.x + STAGE.w / 2, 3, STAGE.z - STAGE.d / 2, STAGE.z + STAGE.d / 2)
  const { x, z } = ROOMS[key]
  return [...box(x - HALF, x + HALF, 2.6, z - HALF, z + HALF), ...billboard(at(x, 3.5, z - HALF), 6.4, 1.6)]
}

const flat = (x, z, width, depth) => [-1, 1].flatMap(a => [-1, 1].map(b => at(x + a * width / 2, -0.04, z + b * depth / 2)))

const style = document.createElement('style')
style.textContent = `
  #office-counts [data-room] { cursor: pointer; touch-action: manipulation; }
  #office-counts [data-room][aria-pressed="true"] { outline: 2px solid currentColor; outline-offset: 1px; }
  #office-counts [data-room]:focus-visible { outline: 2px solid #39ff14; outline-offset: 1px; }
  html body .office-focus-exit { position: fixed; z-index: 100000; margin: 0; white-space: nowrap; min-height: 34px; background: #17141f; color: #eceaf4; touch-action: manipulation; }
  @media (pointer: coarse) { html body .office-focus-exit { min-height: 44px; } }
`
document.head.append(style)

export function createFocus({ camera, controls, canvas, homeZoom }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const exitButton = Object.assign(document.createElement('button'), { type: 'button', className: 'office-focus-exit', hidden: true })
  document.body.append(exitButton)

  let key = null
  let tween = null
  let settled = null
  let layout = ''
  let wait = 0
  let chased = null

  function free() {
    const area = { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
    for (const id of HUD) {
      const rect = document.getElementById(id)?.getBoundingClientRect()
      if (!rect?.width || !rect.height) continue
      const wide = rect.width >= innerWidth * 0.9
      if (wide && rect.height >= innerHeight * 0.9) continue
      const strip = wide || (rect.height < innerHeight * 0.25 && rect.width > innerWidth * 0.4)
      if (strip) {
        if (rect.top + rect.height / 2 < innerHeight / 2) area.top = Math.max(area.top, rect.bottom)
        else area.bottom = Math.min(area.bottom, rect.top)
      } else if (rect.left + rect.width / 2 < innerWidth / 2) area.left = Math.max(area.left, rect.right)
      else area.right = Math.min(area.right, rect.left)
    }
    if (area.right - area.left < MIN_FREE) Object.assign(area, { left: 0, right: innerWidth })
    if (area.bottom - area.top < MIN_FREE) Object.assign(area, { top: 0, bottom: innerHeight })
    return area
  }

  const offset = () => (camera.view?.enabled ? { x: camera.view.offsetX, y: camera.view.offsetY } : { x: 0, y: 0 })
  const signature = area => [area.left, area.top, area.right, area.bottom, innerWidth, innerHeight, offset().x, offset().y].map(Math.round).join()

  function framing(area) {
    const points = outline(key)
    const across = points.map(point => point.dot(RIGHT))
    const upward = points.map(point => point.dot(SCREEN_UP))
    const [u0, u1, v0, v1] = [Math.min(...across), Math.max(...across), Math.min(...upward), Math.max(...upward)]
    const room = exitButton.offsetHeight + MARGIN
    const width = Math.max(40, area.right - area.left - MARGIN * 2)
    const height = Math.max(40, area.bottom - area.top - MARGIN * 2 - room)
    const unit = innerHeight / (camera.top - camera.bottom)
    const zoom = THREE.MathUtils.clamp(Math.min(width / (u1 - u0), height / (v1 - v0)) / unit, controls.minZoom, controls.maxZoom)
    const scale = zoom * unit
    const shift = offset()
    const x = (area.left + area.right) / 2 - innerWidth / 2 + shift.x
    const y = (area.top + area.bottom - room) / 2 - innerHeight / 2 + shift.y
    const target = new THREE.Vector3()
      .addScaledVector(RIGHT, (u0 + u1) / 2 - x / scale)
      .addScaledVector(SCREEN_UP, (v0 + v1) / 2 + y / scale)
    target.addScaledVector(BACK, -target.y / BACK.y)
    return { target, zoom }
  }

  function apply(target, around, zoom) {
    controls.target.copy(target)
    camera.position.setFromSpherical(around).add(target)
    camera.zoom = zoom
    camera.updateProjectionMatrix()
    controls.update()
    document.body.classList.toggle('near', zoom > 1.7)
  }

  const snapshot = () => ({ position: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom })
  const untouched = () => settled && camera.position.distanceTo(settled.position) < 0.01 && controls.target.distanceTo(settled.target) < 0.01 && Math.abs(camera.zoom - settled.zoom) < 0.001

  function fly({ target, zoom }) {
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
    const to = new THREE.Spherical().setFromVector3(HOME_OFFSET)
    const turn = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta))
    settled = null
    tween = { from, to, turn, start: controls.target.clone(), target, zoomFrom: camera.zoom, zoom, elapsed: 0 }
    if (still.matches) step(DURATION)
  }

  function step(delta) {
    tween.elapsed += delta
    const t = Math.min(1, tween.elapsed / DURATION)
    const ease = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
    const { from, to, turn } = tween
    const around = new THREE.Spherical(
      THREE.MathUtils.lerp(from.radius, to.radius, ease),
      THREE.MathUtils.lerp(from.phi, to.phi, ease),
      from.theta + turn * ease,
    )
    apply(tween.start.clone().lerp(tween.target, ease), around, tween.zoomFrom * (tween.zoom / tween.zoomFrom) ** ease)
    if (t < 1) return
    tween = null
    settled = snapshot()
  }

  function mark() {
    for (const chip of document.querySelectorAll('#office-counts [data-room]')) chip.setAttribute('aria-pressed', String(chip.dataset.room === key))
    exitButton.hidden = !key && !chased
    if (key) exitButton.textContent = `✕ Ver tudo · ${PLACES[key].label}`
    if (chased) exitButton.textContent = `✕ Parar de seguir · ${chased.name}`
  }

  function place(area) {
    exitButton.style.left = `${Math.round((area.left + area.right - exitButton.offsetWidth) / 2)}px`
    exitButton.style.top = `${Math.round(area.bottom - exitButton.offsetHeight - MARGIN)}px`
  }

  function frame() {
    const area = free()
    layout = signature(area)
    place(area)
    fly(framing(area))
  }

  function drop() {
    if (!chased) return
    controls.zoomToCursor = chased.zoomToCursor
    chased = null
  }

  function release() {
    drop()
    key = null
    tween = null
    settled = null
    mark()
  }

  function exit() {
    if (!key && !chased) return
    release()
    fly({ target: HOME_TARGET.clone(), zoom: homeZoom() })
  }

  function toggle(next) {
    if (next === key) return exit()
    drop()
    key = next
    mark()
    frame()
  }

  const spot = new THREE.Vector3()
  const goal = new THREE.Vector3()
  const across = new THREE.Vector3()
  const upward = new THREE.Vector3()
  const back = new THREE.Vector3()

  function follow(subject) {
    if (!subject.at()) return
    const zoomToCursor = chased ? chased.zoomToCursor : controls.zoomToCursor
    key = null
    tween = null
    settled = null
    chased = { ...subject, zoomToCursor, held: controls.target.clone(), zooming: true, area: null, age: 0 }
    controls.zoomToCursor = false
    mark()
  }

  function unfollow(kind) {
    if (chased?.kind === kind) exit()
  }

  function chase(delta) {
    const subject = chased.at()
    if (!subject) return exit()
    if (controls.target.distanceTo(chased.held) > 0.05) {
      drop()
      return mark()
    }
    chased.age -= delta
    if (!chased.area || chased.age <= 0) {
      chased.area = free()
      chased.age = 0.2
      place(chased.area)
    }
    const unit = innerHeight / (camera.top - camera.bottom)
    const ease = still.matches ? 1 : 1 - Math.exp(-delta * 5)
    if (chased.zooming) {
      const wanted = THREE.MathUtils.clamp(FOLLOW_PIXELS / unit, controls.minZoom, controls.maxZoom)
      camera.zoom += (wanted - camera.zoom) * ease
      chased.zooming = Math.abs(wanted - camera.zoom) > 0.02
      camera.updateProjectionMatrix()
      document.body.classList.toggle('near', camera.zoom > 1.7)
    }
    const scale = camera.zoom * unit
    const shift = offset()
    const x = (chased.area.left + chased.area.right) / 2 - innerWidth / 2 + shift.x
    const y = (chased.area.top + chased.area.bottom) / 2 - innerHeight / 2 + shift.y
    across.setFromMatrixColumn(camera.matrixWorld, 0)
    upward.setFromMatrixColumn(camera.matrixWorld, 1)
    back.copy(camera.position).sub(controls.target).normalize()
    goal.copy(subject).addScaledVector(across, -x / scale).addScaledVector(upward, y / scale)
    goal.addScaledVector(back, -goal.y / back.y).sub(controls.target).multiplyScalar(ease)
    controls.target.add(goal)
    camera.position.add(goal)
    chased.held.copy(controls.target)
  }

  function within(points, x, y, reach) {
    const screen = points.map(point => {
      spot.copy(point).project(camera)
      return [((spot.x + 1) / 2) * innerWidth, ((1 - spot.y) / 2) * innerHeight]
    })
    const xs = screen.map(point => point[0])
    const ys = screen.map(point => point[1])
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    return Math.abs(x - (left + right) / 2) <= Math.max(reach, (right - left) / 2) && Math.abs(y - (top + bottom) / 2) <= Math.max(reach, (bottom - top) / 2)
  }

  function hit(x, y) {
    const reach = matchMedia('(pointer: coarse)').matches ? 22 : 8
    for (const [name, room] of Object.entries(ROOMS)) {
      if (within(billboard(at(room.x, 3.5, room.z - HALF), 6, 1.3), x, y, reach)) return name
    }
    if (within(billboard(at(0, 4.4, 11.2), 7, 1.5), x, y, reach)) return 'stage'
    const yard = [flat(YARD.x, YARD.z + 5, 5.2, 1.3), box(YARD.x - 0.65, YARD.x + 0.65, 1.3, YARD.z - 0.65, YARD.z + 0.65)]
    return yard.some(points => within(points, x, y, reach)) ? 'smoking' : null
  }

  const counts = document.getElementById('office-counts')
  counts.addEventListener('click', event => {
    const chip = event.target.closest('[data-room]')
    if (chip) toggle(chip.dataset.room)
  })
  counts.addEventListener('keydown', event => {
    const chip = event.target.closest('[data-room]')
    if (!chip || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    toggle(chip.dataset.room)
  })
  exitButton.addEventListener('click', exit)

  let drag = null
  canvas.addEventListener('pointerdown', event => (drag = { x: event.clientX, y: event.clientY }))
  canvas.addEventListener('pointermove', event => {
    if (event.buttons && drag && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 12) tween = null
  })
  canvas.addEventListener('wheel', () => {
    tween = null
    if (chased) chased.zooming = false
  }, { passive: true })

  function animate(delta) {
    if (chased) return chase(delta)
    if (tween) step(delta)
    if (!key) return
    wait += delta
    if (wait < 0.2) return
    wait = 0
    const area = free()
    place(area)
    if (signature(area) === layout) return
    layout = signature(area)
    if (tween || untouched()) fly(framing(area))
  }

  return {
    get key() {
      return key
    },
    hit,
    toggle,
    exit,
    follow,
    unfollow,
    release,
    animate,
  }
}
