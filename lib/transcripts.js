import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

const PROJECTS = path.join(os.homedir(), '.claude', 'projects')
const SUB_LINGER_MS = 15 * 60e3
const STUCK_MS = 30 * 60e3
const TAIL_BYTES = 512 * 1024

const cache = new Map()

const list = async dir => fs.readdir(dir, { withFileTypes: true }).catch(() => [])

export async function findTranscripts() {
  const found = []
  for (const project of await list(PROJECTS)) {
    if (!project.isDirectory()) continue
    const base = path.join(PROJECTS, project.name)
    for (const entry of await list(base)) {
      if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        found.push({ file: path.join(base, entry.name), id: entry.name.slice(0, -6), parent: null })
      } else if (entry.isDirectory()) {
        const subs = path.join(base, entry.name, 'subagents')
        for (const sub of await list(subs)) {
          if (!sub.name.endsWith('.jsonl')) continue
          found.push({ file: path.join(subs, sub.name), id: sub.name.slice(0, -6), parent: entry.name })
        }
      }
    }
  }
  return found
}

export async function readTail(file, size, max = TAIL_BYTES) {
  const handle = await fs.open(file, 'r')
  try {
    const length = Math.min(size, max)
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, size - length)
    const lines = buffer.toString('utf8').split('\n')
    if (size > length) lines.shift()
    return lines.flatMap(line => {
      try {
        return [JSON.parse(line)]
      } catch {
        return []
      }
    })
  } finally {
    await handle.close()
  }
}

function describe(tool) {
  const input = tool.input || {}
  const target = input.file_path || input.notebook_path || input.path
  if (target) return path.basename(String(target))
  if (input.description) return String(input.description).slice(0, 80)
  return tool.name.startsWith('mcp__') ? tool.name.split('__').slice(1).join(' · ') : tool.name
}

function activityFor(name) {
  if (name === 'AskUserQuestion' || name === 'ExitPlanMode') return 'waiting'
  if (/^(Edit|Write|NotebookEdit)$/.test(name)) return 'coding'
  if (/^(Read|Grep|Glob|WebSearch|WebFetch|ToolSearch)$/.test(name)) return 'reading'
  if (/^(Bash|Monitor)$/.test(name)) return 'running'
  if (/^(Agent|Task|SendMessage|Workflow)$/.test(name)) return 'meeting'
  if (name.startsWith('mcp__')) return 'external'
  return 'thinking'
}

function parse(entries, previous) {
  const info = { ...previous, activity: 'idle', detail: '', recent: [] }
  const pending = new Map()
  for (const entry of entries) {
    if (entry.type === 'ai-title' && !info.custom) info.title = entry.aiTitle
    if (entry.type === 'custom-title') {
      info.title = entry.customTitle
      info.custom = true
    }
    if (entry.cwd) info.cwd = entry.cwd
    if (entry.type !== 'user' && entry.type !== 'assistant') continue
    const message = entry.message || {}
    const content = Array.isArray(message.content) ? message.content : []
    if (entry.type === 'user') {
      const results = content.filter(block => block.type === 'tool_result')
      for (const block of results) pending.delete(block.tool_use_id)
      if (!results.length) {
        pending.clear()
        info.finished = false
      }
      info.activity = 'thinking'
      info.detail = ''
      continue
    }
    if (message.model && message.model !== '<synthetic>') info.model = message.model
    for (const block of content) {
      if (block.type !== 'tool_use') continue
      pending.set(block.id, block)
      if (block.name !== 'SubagentHandback') info.recent.push({ at: entry.timestamp, activity: activityFor(block.name), detail: describe(block) })
      if (block.name === 'SubagentHandback') info.finished = true
    }
    info.activity = message.stop_reason === 'end_turn' ? 'idle' : 'thinking'
    info.detail = ''
  }
  info.recent = info.recent.slice(-10)
  const tool = [...pending.values()].pop()
  if (tool && tool.name !== 'SubagentHandback') {
    info.activity = activityFor(tool.name)
    info.detail = describe(tool)
  }
  if (info.finished) info.activity = 'idle'
  return info
}

async function readMeta(file) {
  try {
    return JSON.parse(await fs.readFile(file.replace(/\.jsonl$/, '.meta.json'), 'utf8'))
  } catch {
    return {}
  }
}

export async function snapshot(windowMs) {
  const now = Date.now()
  const agents = []
  for (const { file, id, parent } of await findTranscripts()) {
    const stat = await fs.stat(file).catch(() => null)
    if (!stat || now - stat.mtimeMs > windowMs) continue
    let item = cache.get(file)
    if (!item || item.mtime !== stat.mtimeMs) {
      const info = parse(await readTail(file, stat.size), item?.info)
      if (parent && !info.label) {
        const meta = await readMeta(file)
        info.label = meta.description
        info.role = meta.agentType
      }
      item = { mtime: stat.mtimeMs, info }
      cache.set(file, item)
    }
    const { info } = item
    const age = now - stat.mtimeMs
    const activity = age > STUCK_MS ? 'idle' : info.activity
    if (parent && activity === 'idle' && age > SUB_LINGER_MS) continue
    agents.push({
      id,
      parent,
      name: (parent ? info.label : info.title) || id.slice(0, 8),
      role: parent ? info.role || 'subagente' : 'sessão',
      project: info.cwd ? path.basename(info.cwd) : '—',
      model: info.model || '—',
      activity,
      detail: activity === 'idle' ? '' : info.detail,
      updatedAt: stat.mtimeMs,
      recent: info.recent,
    })
  }
  return agents
}
