import * as THREE from 'three'
import { YARD, GATE_Z } from './nav.js'
import { random } from './kit.js'

const STORE = 'office-weather'
const FALL = 9
const SLANT = 0.14
const RAMP = 7
const FLASH = 0.7
const FORCED = new URLSearchParams(location.search).get('clima')
const FLASH_SKY = new THREE.Color(0x2b3357)
const FLASH_LIGHT = new THREE.Color(0xd5e2ff)
const FOG = new THREE.Color(0x05060f)

const hour = (at, sky, tint, office, yard) => ({ at, sky: new THREE.Color(sky), tint: new THREE.Color(tint), office, yard })
const DAY = [
  hour(0, 0x040406, 0x5a6cb0, 0, 0.3),
  hour(5, 0x040406, 0x5a6cb0, 0, 0.3),
  hour(6.5, 0x130b18, 0xc487b4, 0.14, 0.45),
  hour(9, 0x0d131f, 0xa9bbd8, 0.16, 0.6),
  hour(16.5, 0x0d131f, 0xa9bbd8, 0.16, 0.6),
  hour(18.3, 0x170d0d, 0xe08a58, 0.16, 0.48),
  hour(20, 0x040406, 0x5a6cb0, 0, 0.3),
  hour(24, 0x040406, 0x5a6cb0, 0, 0.3),
]

const between = (low, high) => low + Math.random() * (high - low)
const indoors = `(abs(ground.x) < 22.4 && ground.y > -22.9 && ground.y < ${GATE_Z.toFixed(2)})`

const rainVertex = `
  attribute float tip;
  attribute float rank;
  uniform float time;
  uniform float amount;
  uniform vec3 fire;
  varying vec2 ground;
  varying float vAlpha;
  varying float vWarm;
  void main() {
    float height = mod(position.y - time * (13.0 + fract(rank * 7.31) * 6.0), ${FALL.toFixed(1)});
    float length = 0.45 + fract(rank * 3.17) * 0.4;
    float top = height + tip * length;
    vec3 point = vec3(position.x + top * ${SLANT}, top, position.z);
    vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    ground = point.xz - back.xz * (point.y / back.y);
    vAlpha = step(rank, amount) * (1.0 - tip * 0.75) * smoothstep(0.0, 1.5, ${FALL.toFixed(1)} - height);
    vWarm = clamp(1.0 - distance(point, fire) / 6.0, 0.0, 1.0);
    gl_Position = projectionMatrix * viewMatrix * vec4(point, 1.0);
  }
`

const rainFragment = `
  uniform float flash;
  varying vec2 ground;
  varying float vAlpha;
  varying float vWarm;
  void main() {
    if (vAlpha <= 0.0 || ${indoors}) discard;
    vec3 color = mix(vec3(0.5, 0.6, 0.85), vec3(1.0, 0.55, 0.2), vWarm);
    gl_FragColor = vec4(mix(color, vec3(1.0), flash), vAlpha * (0.5 + flash * 0.4));
    #include <colorspace_fragment>
  }
`

const groundVertex = `
  varying vec2 at;
  varying vec2 ground;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    at = world.xz;
    ground = at;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const groundFragment = `
  uniform float time;
  uniform float wet;
  uniform float rain;
  uniform float flash;
  uniform float glow;
  uniform vec3 sky;
  uniform vec3 fire;
  varying vec2 at;
  varying vec2 ground;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
  }

  float ripple(vec2 p, float scale) {
    vec2 cell = floor(p * scale);
    float seed = hash(cell);
    float cycle = time * (1.3 + seed) + seed * 9.0;
    float age = fract(cycle);
    vec2 middle = 0.3 + 0.4 * vec2(hash(cell + floor(cycle)), hash(cell - floor(cycle)));
    float gap = abs(length(fract(p * scale) - middle) - age * 0.2);
    return (1.0 - smoothstep(0.0, 0.035, gap)) * (1.0 - age);
  }

  void main() {
    float field = noise(at * 0.42) * 0.65 + noise(at * 1.15 + 7.0) * 0.35;
    float edge = mix(0.78, 0.52, wet);
    float pool = smoothstep(edge, edge + 0.035, field) * smoothstep(0.02, 0.2, wet);
    float rim = pool * (1.0 - smoothstep(edge + 0.035, edge + 0.1, field));
    float rings = max(ripple(at, 1.6), ripple(at + 3.7, 1.1)) * rain;

    vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    vec2 toward = normalize(back.xz);
    vec2 side = vec2(-toward.y, toward.x);
    float wobble = (noise(at * 3.0 + vec2(0.0, time * 1.4)) - 0.5) * (0.25 + rain * 0.5);
    vec2 offset = at - fire.xz - toward * 2.1;
    float along = dot(offset, toward);
    float across = dot(offset, side) + wobble;
    float mirror = exp(-along * along * 0.22 - across * across * 1.3) * glow;
    float near = exp(-length(at - fire.xz) * 0.35) * glow;

    vec3 color = vec3(0.004, 0.006, 0.014) + sky * 1.6;
    color += vec3(0.95, 0.36, 0.06) * (mirror * 0.85 + near * 0.12);
    color += vec3(0.07, 0.11, 0.28) * rim * 0.4;
    color += vec3(0.3, 0.4, 0.7) * rings * (0.12 + pool * 0.22);
    color = mix(color, vec3(0.55, 0.64, 0.9), flash * 0.7);

    float alpha = max(pool * 0.82, rings * (0.12 + pool * 0.35));
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`

function drops(count) {
  const next = random(77)
  const position = new Float32Array(count * 6)
  const tip = new Float32Array(count * 2)
  const rank = new Float32Array(count * 2)
  for (let i = 0; i < count; i++) {
    let x
    let z
    do {
      const yard = next() < 0.55
      x = yard ? -13 + next() * 26 : -34 + next() * 68
      z = yard ? GATE_Z + next() * 20 : -34 + next() * 80
    } while (Math.abs(x) < 22.4 && z > -22.9 && z < GATE_Z)
    const phase = next() * FALL
    const order = next()
    position.set([x, phase, z, x, phase, z], i * 6)
    tip.set([0, 1], i * 2)
    rank.set([order, order], i * 2)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('tip', new THREE.BufferAttribute(tip, 1))
  geometry.setAttribute('rank', new THREE.BufferAttribute(rank, 1))
  return geometry
}

function toggleButton(onToggle) {
  const button = Object.assign(document.createElement('button'), { type: 'button', id: 'office-weather' })
  const phone = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)')
  const style = document.createElement('style')
  style.textContent = 'html body #office-weather { min-height: 28px; padding: 4px 10px; font-size: 10px; } html body #office-dock > #office-weather { display: block; width: 100%; min-height: 44px; margin-top: 10px; }'
  document.head.append(style)
  const place = () => document.getElementById(phone.matches ? 'office-dock' : 'office-foot')?.append(button)
  phone.addEventListener('change', place)
  button.addEventListener('click', onToggle)
  place()
  return button
}

export function createWeather({ yard, office }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const phone = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 500px)')
  const fire = new THREE.Vector3(YARD.x, 1.6, YARD.z)
  const uniforms = {
    time: { value: 0 },
    amount: { value: 0 },
    rain: { value: 0 },
    wet: { value: 0 },
    flash: { value: 0 },
    glow: { value: 1 },
    sky: { value: new THREE.Color() },
    fire: { value: fire },
  }

  const rain = new THREE.LineSegments(drops(phone.matches ? 650 : 2200), new THREE.ShaderMaterial({ uniforms, vertexShader: rainVertex, fragmentShader: rainFragment, transparent: true, depthWrite: false }))
  rain.frustumCulled = false
  rain.renderOrder = 3

  const puddles = new THREE.Mesh(new THREE.PlaneGeometry(22, 13), new THREE.ShaderMaterial({ uniforms, vertexShader: groundVertex, fragmentShader: groundFragment, transparent: true, depthWrite: false }))
  puddles.rotation.x = -Math.PI / 2
  puddles.position.set(YARD.x, -0.05, GATE_Z + 6.6)
  puddles.renderOrder = -1
  yard.add(puddles, rain)

  const ambient = new THREE.HemisphereLight(0x5a6cb0, 0x140c10, 0.3)
  const bolt = new THREE.DirectionalLight(0xd5e2ff, 0)
  bolt.position.set(-14, 30, 34)
  yard.add(ambient, bolt)
  const tone = new THREE.DirectionalLight(0x5a6cb0, 0)
  tone.position.set(-20, 30, -8)
  office.add(tone)

  const sky = new THREE.Color()
  const tint = new THREE.Color()
  let officeTone = 0
  let yardTone = 0.3
  let clockWait = 0

  function daylight() {
    const now = new Date()
    const at = now.getHours() + now.getMinutes() / 60
    const i = DAY.findIndex(step => step.at > at)
    const from = DAY[i - 1]
    const to = DAY[i]
    const t = (at - from.at) / (to.at - from.at)
    sky.lerpColors(from.sky, to.sky, t)
    tint.lerpColors(from.tint, to.tint, t)
    officeTone = THREE.MathUtils.lerp(from.office, to.office, t)
    yardTone = THREE.MathUtils.lerp(from.yard, to.yard, t)
  }

  let enabled = localStorage.getItem(STORE) !== 'off'
  const soaked = FORCED === 'chuva' || FORCED === 'temporal'
  let raining = soaked
  let level = soaked ? 1 : 0
  let wet = soaked ? 1 : 0.4
  let timer = between(12, 30)
  let strike = between(8, 20)
  let since = FLASH

  const announce = () => dispatchEvent(new CustomEvent('office:weather', { detail: { raining: enabled && raining } }))

  const button = toggleButton(() => {
    enabled = !enabled
    localStorage.setItem(STORE, enabled ? 'on' : 'off')
    label()
    announce()
  })

  function label() {
    button.textContent = `Chuva: ${enabled ? 'ligada' : 'desligada'}`
    button.setAttribute('aria-pressed', String(enabled))
  }
  label()

  const pulse = (t, start, width) => (t < start ? 0 : Math.exp(-(t - start) / width))

  function update(delta, time, glow) {
    clockWait -= delta
    if (clockWait <= 0) {
      clockWait = 30
      daylight()
    }

    if (!FORCED) {
      timer -= delta
      if (timer <= 0) {
        raining = !raining
        timer = raining ? between(50, 120) : between(70, 200)
        announce()
      }
    }

    const target = enabled && raining ? 1 : 0
    level = enabled ? level + THREE.MathUtils.clamp(target - level, -delta / RAMP, delta / RAMP) : 0
    wet = THREE.MathUtils.clamp(wet + delta * (level > 0.2 ? level / 22 : -1 / 110), 0, 1)

    since += delta
    let flash = 0
    if (level > 0.75 && !still.matches) {
      strike -= delta
      if (strike <= 0) {
        strike = FORCED === 'temporal' ? between(3, 6) : between(14, 45)
        since = 0
        dispatchEvent(new CustomEvent('office:lightning'))
      }
    }
    if (since < FLASH && enabled && !still.matches) flash = Math.min(1, pulse(since, 0, 0.06) * 0.8 + pulse(since, 0.18, 0.14)) * (1 - since / FLASH)

    office.background.copy(sky).lerp(FLASH_SKY, flash)
    office.fog.color.copy(office.background).lerp(FOG, 0.5)
    tone.color.copy(tint).lerp(FLASH_LIGHT, flash)
    tone.intensity = officeTone + flash * 0.9
    ambient.color.copy(tint)
    ambient.intensity = yardTone
    bolt.intensity = flash * 3.2

    uniforms.time.value = time % 600
    uniforms.amount.value = level
    uniforms.rain.value = level
    uniforms.wet.value = enabled ? wet : 0
    uniforms.flash.value = flash
    uniforms.glow.value = glow
    uniforms.sky.value.copy(sky)
    rain.visible = level > 0
    puddles.visible = enabled && wet > 0.02

    state.rain = level
    state.wet = enabled ? wet : 0
    state.flash = flash
    return state
  }

  const state = { rain: level, wet, flash: 0 }
  return { update }
}
