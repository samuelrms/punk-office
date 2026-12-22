import fs from 'node:fs/promises'
import { MODELS } from './models.js'

export const clean = value => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 60) : '')

const model = value => (MODELS.includes(value) ? value : '')

const entry = (name, role, chosen) => ({ name, role, ...(chosen && { model: chosen }) })

export async function openOverrides(file) {
  const entries = new Map()
  const raw = await fs.readFile(file, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '{}'
    throw error
  })
  try {
    for (const [id, value] of Object.entries(JSON.parse(raw))) {
      entries.set(id, entry(clean(value?.name), clean(value?.role), model(value?.model)))
    }
  } catch {
    await fs.rename(file, `${file}.bak`)
    console.error(`${file} inválido: movido para ${file}.bak`)
  }

  let queue = Promise.resolve()

  function save() {
    const write = queue.then(async () => {
      const temporary = `${file}.${process.pid}.tmp`
      await fs.writeFile(temporary, JSON.stringify(Object.fromEntries(entries), null, 2), { mode: 0o600 })
      await fs.rename(temporary, file)
    })
    queue = write.catch(() => {})
    return write
  }

  return {
    get: id => entries.get(id),
    has: id => entries.has(id),
    set(id, { name, role, model: chosen }) {
      const previous = entries.get(id)
      const value = entry(
        name === undefined ? previous?.name || '' : clean(name),
        role === undefined ? previous?.role || '' : clean(role),
        chosen === undefined ? previous?.model || '' : model(chosen),
      )
      if (value.name || value.role || value.model) entries.set(id, value)
      else entries.delete(id)
      return save()
    },
  }
}
