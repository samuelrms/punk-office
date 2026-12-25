import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const home = await fs.mkdtemp(path.join(os.tmpdir(), 'collector-'))
const root = path.join(home, 'dev')
await fs.mkdir(path.join(root, 'app'), { recursive: true })
Object.assign(process.env, { HOME: home, AGENTS_ROOT: root, CLAUDE_BIN: process.execPath })

const { createCollector } = await import('../lib/collector.js')
const { runs, stopAll } = await import('../lib/runner.js')

test('sem transcript nem execução em andamento, o chat responde 404 e o histórico mostra o erro', async t => {
  t.mock.method(console, 'error', () => {})
  t.after(async () => {
    stopAll()
    await fs.rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
  const id = '11111111-1111-4111-8111-111111111111'
  runs.set(id, { id, cwd: path.join(root, 'app'), status: 'failed', output: 'quebrou', endedAt: Date.now() })
  const collector = createCollector({ allowRun: true })
  await assert.rejects(collector.chat({ id, text: 'oi' }), { status: 404, message: 'Conversa não encontrada nesta máquina' })
  assert.equal((await collector.history(id)).error, 'quebrou')
})
