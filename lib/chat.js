import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { findTranscripts, readTail } from './transcripts.js'
import { imageBlocks } from './images.js'

const STORE = path.join(os.homedir(), '.agent-office', 'sessions.json')
const HISTORY_BYTES = 12 * 1024 * 1024
const MAX_CACHED = 8
const HEAD_BYTES = 256 * 1024
const MAX_MESSAGES = 50
export const MAX_MESSAGE = 20000
const MAX_HISTORY = 200 * 1000
const MAX_SESSIONS = 1000
const INJECTED = /<(office-voice|office-memory|system-reminder|ide_opened_file|ide_selection|task-notification|command-name|command-message|command-args|local-command-stdout|local-command-stderr|local-command-caveat|bash-input|bash-stdout|bash-stderr)\b[^>]*>[\s\S]*?<\/\1>/g

let sessions = null
let queue = Promise.resolve()

async function load() {
  if (sessions) return sessions
  const stored = await fs.readFile(STORE, 'utf8').then(JSON.parse).catch(() => [])
  sessions ??= new Set(Array.isArray(stored) ? stored : [])
  return sessions
}

export async function remember(id) {
  const known = await load()
  known.add(id)
  queue = queue.then(async () => {
    await fs.mkdir(path.dirname(STORE), { recursive: true, mode: 0o700 })
    await fs.writeFile(STORE, JSON.stringify([...known].slice(-MAX_SESSIONS)), { mode: 0o600 })
  }).catch(error => console.error(error.message))
  return queue
}

export const launchedHere = async id => (await load()).has(id)

export async function findSession(id) {
  return (await findTranscripts()).find(item => item.id === id) || null
}

export async function originalCwd(file) {
  const handle = await fs.open(file, 'r')
  try {
    const buffer = Buffer.alloc(HEAD_BYTES)
    const { bytesRead } = await handle.read(buffer, 0, HEAD_BYTES, 0)
    for (const line of buffer.toString('utf8', 0, bytesRead).split('\n')) {
      try {
        const { cwd } = JSON.parse(line)
        if (typeof cwd === 'string') return cwd
      } catch {}
    }
    return null
  } finally {
    await handle.close()
  }
}

function spoken(entry) {
  if (entry.type !== 'user' && entry.type !== 'assistant') return ''
  if (entry.isMeta || entry.isCompactSummary || entry.isVisibleInTranscriptOnly) return ''
  const content = entry.message?.content
  const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : Array.isArray(content) ? content : []
  const text = blocks.filter(block => block.type === 'text' && typeof block.text === 'string').map(block => block.text).join('\n')
  const visible = text.replace(INJECTED, '').trim()
  return visible.startsWith('[Request interrupted') ? '' : visible
}

export async function lastTurn(file) {
  const stat = await fs.stat(file)
  const entries = await readTail(file, stat.size)
  return entries.findLast(entry => (entry.type === 'user' || entry.type === 'assistant') && entry.uuid)?.uuid ?? null
}

const cache = new Map()

const pictures = entry => {
  if (entry.type !== 'user' && entry.type !== 'assistant') return []
  if (!entry.uuid || entry.isMeta || entry.isCompactSummary || entry.isVisibleInTranscriptOnly) return []
  return imageBlocks(entry)
}

export async function historyEntry(file, uuid) {
  const stat = await fs.stat(file)
  return (await readTail(file, stat.size, HISTORY_BYTES)).find(entry => entry.uuid === uuid) || null
}

async function read(file, size) {
  const messages = []
  for (const entry of await readTail(file, size, HISTORY_BYTES)) {
    const text = spoken(entry)
    const found = pictures(entry)
    if (!text && !found.length) continue
    const images = found.map((block, index) => ({ entry: entry.uuid, index, name: block.tool ? 'captura' : 'imagem anexada' }))
    const role = entry.type === 'user' && !text && found.every(block => block.tool) ? 'assistant' : entry.type
    const previous = messages.at(-1)
    if (role === 'assistant' && previous?.role === 'assistant') {
      previous.text = [previous.text, text].filter(Boolean).join('\n\n')
      previous.images.push(...images)
    } else messages.push({ role, text, at: entry.timestamp || '', images })
  }
  let budget = MAX_HISTORY
  return messages
    .slice(-MAX_MESSAGES)
    .map(message => ({ ...message, text: message.text.slice(0, MAX_MESSAGE) }))
    .reverse()
    .filter(message => (budget -= message.text.length) >= 0)
    .reverse()
}

export async function history(file) {
  const stat = await fs.stat(file)
  const stamp = `${stat.size}:${stat.mtimeMs}`
  let cached = cache.get(file)
  if (cached?.stamp !== stamp) {
    cached = { stamp, messages: await read(file, stat.size) }
    cache.delete(file)
    cache.set(file, cached)
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value)
  }
  return cached.messages
}
