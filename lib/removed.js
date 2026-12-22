import fs from 'node:fs/promises'

const SETTLE_MS = 5000
const SETTLE_LIMIT_MS = 30e3
const KEEP_MS = 30 * 24 * 3600e3
const MAX_ENTRIES = 5000

export async function openRemoved(file) {
  const entries = new Map()
  const raw = await fs.readFile(file, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '{}'
    throw error
  })
  try {
    for (const [id, value] of Object.entries(JSON.parse(raw))) {
      if (Number.isFinite(value?.at) && Number.isFinite(value?.seen)) entries.set(id, { at: value.at, seen: value.seen })
    }
  } catch {
    await fs.rename(file, `${file}.bak`)
    console.error(`${file} inválido: movido para ${file}.bak`)
  }

  let queue = Promise.resolve()

  function save() {
    const limit = Date.now() - KEEP_MS
    for (const [id, entry] of entries) if (entry.at < limit) entries.delete(id)
    while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value)
    const write = queue.then(async () => {
      const temporary = `${file}.${process.pid}.tmp`
      await fs.writeFile(temporary, JSON.stringify(Object.fromEntries([...entries].map(([id, { at, seen }]) => [id, { at, seen }]))), { mode: 0o600 })
      await fs.rename(temporary, file)
    })
    queue = write.catch(error => console.error(error.message))
    return write
  }

  const persist = () => save().catch(() => {})

  return {
    save,
    add(id, activity, settling) {
      const at = Date.now()
      entries.delete(id)
      entries.set(id, { at, seen: activity ?? at, pristine: activity === undefined, until: settling ? at + SETTLE_MS : 0 })
    },
    hides(id, activity, running) {
      const entry = entries.get(id)
      if (!entry) return false
      const now = Date.now()
      if (entry.until) {
        if (running) entry.until = now + SETTLE_MS
        if (now < Math.min(entry.until, entry.at + SETTLE_LIMIT_MS)) {
          if (activity !== undefined && (entry.pristine || activity > entry.seen)) {
            entry.seen = activity
            entry.pristine = false
          }
          return true
        }
        entry.until = 0
        persist()
      }
      if (activity === undefined || activity <= entry.seen) return true
      entries.delete(id)
      persist()
      return false
    },
  }
}
