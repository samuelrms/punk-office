import fs from 'node:fs/promises'

const MAX_FILE = 64 * 1024
const MAX_RESIDENTS = 4
const MAX_GUESTS = 4
const MAX_NAME = 24
const MAX_ABOUT = 160
const INSTRUMENTS = ['vocal', 'guitar', 'bass', 'drums']
const SKINS = ['light', 'tan', 'brown', 'dark']
const HAIRSTYLES = ['mohawk', 'spikes', 'twin', 'side', 'long', 'short', 'curly', 'wavy', 'coils', 'crop']
const BEARDS = ['goatee', 'full']
const ROLES = ['helper', 'rebel']
const PETS = ['companion', 'cockatiel1', 'cockatiel2', 'tricolor', 'black', 'orange', 'blacktan', 'golden', 'malinois', 'cow', 'goat']
const COLOR = /^#[0-9a-f]{6}$/i

const EMPTY = { residents: [], pets: {} }

const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const text = (value, limit) => (typeof value === 'string' ? Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, limit).join('') : '')
const oneOf = (value, list) => (list.includes(value) ? value : undefined)
const color = value => (typeof value === 'string' && COLOR.test(value) ? value.toLowerCase() : undefined)

const looks = entry => ({
  about: text(entry.about, MAX_ABOUT),
  skin: oneOf(entry.skin, SKINS),
  hairStyle: oneOf(entry.hairStyle, HAIRSTYLES),
  hairColor: color(entry.hairColor),
  outfit: color(entry.outfit),
  ...(BEARDS.includes(entry.beard) && { beard: entry.beard }),
  ...(color(entry.accent) && { accent: color(entry.accent) }),
  ...(entry.glasses === true && { glasses: true }),
  ...(entry.tee === true && { tee: true }),
})

export function sanitize(data) {
  if (!isObject(data)) return EMPTY
  const residents = []
  let wanderer = null
  const guests = []
  for (const entry of Array.isArray(data.residents) ? data.residents : []) {
    if (!isObject(entry)) continue
    const name = text(entry.name, MAX_NAME)
    if (!name || name === wanderer?.name || [...residents, ...guests].some(other => other.name === name)) continue
    if (entry.role === 'wanderer') wanderer ??= { name, ...looks(entry) }
    else if (ROLES.includes(entry.role)) {
      if (guests.length < MAX_GUESTS) guests.push({ name, role: entry.role, ...looks(entry) })
    } else if (residents.length < MAX_RESIDENTS) {
      residents.push({
        name,
        partner: text(entry.partner, MAX_NAME),
        instrument: oneOf(entry.instrument, INSTRUMENTS) ?? INSTRUMENTS[residents.length],
        ...looks(entry),
      })
    }
  }
  const pets = {}
  for (const id of PETS) {
    const entry = isObject(data.pets) ? data.pets[id] : null
    if (!isObject(entry)) continue
    const name = text(entry.name, MAX_NAME)
    const about = text(entry.about, MAX_ABOUT)
    if (name || about) pets[id] = { name, about }
  }
  return { residents, pets, ...(wanderer && { wanderer }), ...(guests.length && { guests }) }
}

const warned = new Map()

export async function readResidents(file) {
  try {
    const { size } = await fs.stat(file)
    if (size > MAX_FILE) throw new Error('arquivo grande demais')
    const data = sanitize(JSON.parse(await fs.readFile(file, 'utf8')))
    warned.delete(file)
    return data
  } catch (error) {
    if (error.code === 'ENOENT') {
      warned.delete(file)
      return EMPTY
    }
    const message = `${file} ignorado: ${error instanceof SyntaxError ? 'JSON inválido' : error.message}`
    if (warned.get(file) !== message) console.error(message)
    warned.set(file, message)
    return EMPTY
  }
}
