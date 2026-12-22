import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { createHash } from 'node:crypto'

export const MAX_IMAGE = 5 * 1024 * 1024
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
const MAX_REFS = 5000
const MAX_PATHS = 24
const EXTENSION = /\.(?:png|jpe?g|gif|webp)$/i
const LINKED = /\]\(\s*<?([^)<>\n]+?)>?(?:\s+"[^"\n]*")?\s*\)/g
const QUOTED = /[`"']([^`"'\n]{1,512}?\.(?:png|jpe?g|gif|webp))[`"']/gi
const BARE = /(?:^|[\s(=:])((?:~\/|\.{1,2}\/|\/)?[\p{L}\p{N}_@.\-/+]+\.(?:png|jpe?g|gif|webp))(?=$|[\s)\]"'`,.:;!?*])/gimu

export function sniff(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg'
  if (['GIF87a', 'GIF89a'].includes(buffer.toString('latin1', 0, 6))) return 'image/gif'
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

export function pathsIn(text) {
  const found = new Set()
  for (const pattern of [LINKED, QUOTED, BARE]) {
    for (const [, target] of text.matchAll(pattern)) {
      if (target.includes('://') && !target.startsWith('file://')) continue
      if (/^(?:data:|\/\/)/i.test(target) || !EXTENSION.test(target)) continue
      found.add(target)
      if (found.size >= MAX_PATHS) return [...found]
    }
  }
  return [...found]
}

export function imageBlocks(entry) {
  const content = Array.isArray(entry.message?.content) ? entry.message.content : []
  const usable = block => block?.type === 'image' && block.source?.type === 'base64' && typeof block.source.data === 'string'
  return content.flatMap(block => {
    if (usable(block)) return [{ data: block.source.data, tool: false }]
    if (block?.type !== 'tool_result' || !Array.isArray(block.content)) return []
    return block.content.filter(usable).map(item => ({ data: item.source.data, tool: true }))
  })
}

const inside = (file, folder) => file.startsWith(folder.endsWith(path.sep) ? folder : folder + path.sep)
const real = target => fs.realpath(target).catch(() => null)

export async function resolveImage(raw, cwd, root) {
  let target = raw
  try {
    if (target.startsWith('file://')) target = decodeURIComponent(new URL(target).pathname)
    else if (target.includes('%20')) target = decodeURIComponent(target)
  } catch {
    return null
  }
  if (target.includes('\0')) return null
  if (target.startsWith('~/')) target = path.join(os.homedir(), target.slice(2))
  if (!path.isAbsolute(target) && !cwd) return null
  const file = await real(path.resolve(cwd || path.sep, target))
  if (!file || !EXTENSION.test(file)) return null
  const home = await real(os.homedir())
  const folders = []
  for (const folder of [root, cwd]) {
    const resolved = folder && (await real(folder))
    if (resolved && resolved !== path.parse(resolved).root && resolved !== home) folders.push(resolved)
  }
  return folders.some(folder => inside(file, folder)) ? file : null
}

export async function readImage(file) {
  const handle = await fs.open(file, 'r')
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size > MAX_IMAGE) return null
    const buffer = Buffer.alloc(stat.size)
    await handle.read(buffer, 0, stat.size, 0)
    return buffer
  } finally {
    await handle.close()
  }
}

export function createRegistry() {
  const refs = new Map()
  return {
    register(agent, source) {
      const key = source.file ?? `${source.entry}:${source.index}`
      const ref = createHash('sha256').update(`${agent}\n${key}`).digest('hex').slice(0, 32)
      refs.delete(ref)
      refs.set(ref, { agent, source })
      while (refs.size > MAX_REFS) refs.delete(refs.keys().next().value)
      return ref
    },
    lookup(agent, ref) {
      const found = refs.get(ref)
      return found?.agent === agent ? found.source : null
    },
  }
}
