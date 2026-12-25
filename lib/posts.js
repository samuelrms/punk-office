import fs from 'node:fs/promises'

const key = (persona, machine, folder) => JSON.stringify([persona, machine, folder])

const valid = post => ['persona', 'machine', 'folder', 'session'].every(field => typeof post?.[field] === 'string')

export async function openPosts(file) {
  const posts = new Map()
  const raw = await fs.readFile(file, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '[]'
    throw error
  })
  try {
    const stored = JSON.parse(raw)
    if (!Array.isArray(stored) || !stored.every(valid)) throw new TypeError('wrong shape')
    for (const post of stored) posts.set(key(post.persona, post.machine, post.folder), post)
  } catch {
    posts.clear()
    await fs.rename(file, `${file}.bak`)
    console.error(`${file} inválido: movido para ${file}.bak`)
  }

  let queue = Promise.resolve()

  function save() {
    const write = queue.then(async () => {
      const temporary = `${file}.${process.pid}.tmp`
      await fs.writeFile(temporary, JSON.stringify([...posts.values()], null, 2), { mode: 0o600 })
      await fs.rename(temporary, file)
    })
    queue = write.catch(() => {})
    return write
  }

  const find = session => [...posts.values()].find(post => post.session === session)

  return {
    get: (persona, machine, folder) => structuredClone(posts.get(key(persona, machine, folder))),
    bySession: session => structuredClone(find(session)),
    list: persona =>
      [...posts.values()]
        .filter(post => persona === undefined || post.persona === persona)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map(post => structuredClone(post)),
    set(post) {
      posts.set(key(post.persona, post.machine, post.folder), structuredClone(post))
      return save()
    },
    drop(persona, machine, folder) {
      posts.delete(key(persona, machine, folder))
      return save()
    },
    async markRead(session) {
      const post = find(session)
      if (!post?.unread || post.status === 'running') return false
      post.unread = false
      await save()
      return true
    },
  }
}
