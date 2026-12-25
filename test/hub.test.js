import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createHub } from '../lib/hub.js'
import { createDuty } from '../lib/duty.js'
import { openMemory } from '../lib/memory.js'
import { openPosts } from '../lib/posts.js'

function setup() {
  const finished = []
  const hub = createHub({ overrides: { get: () => undefined, has: () => false }, removed: { hides: () => false }, windowMs: 3600e3, onFinish: run => finished.push([run.id, run.status, run.output]) })
  const report = runs => hub.ingest({ machine: 'm1', runs }, true)
  return { hub, report, finished }
}

test('onFinish é chamado a cada término', () => {
  const { report, finished } = setup()
  report([{ id: 's1', status: 'done', output: 'a' }])
  report([{ id: 's1', status: 'done', output: 'a' }])
  assert.deepEqual(finished, [['s1', 'done', 'a']])
})

test('reopen volta a rodar um run encerrado antes do envio', () => {
  const { hub, report, finished } = setup()
  report([{ id: 's1', status: 'done', output: 'a' }])
  hub.reopen('s1', 'm1', { name: 'Ana' }, Date.now() + 1)
  assert.deepEqual(hub.run('s1'), { status: 'running', output: '' })
  report([{ id: 's1', status: 'done', output: 'a' }])
  assert.equal(finished.length, 2)
})

test('reopen mantém o término posterior ao envio e avisa de novo', () => {
  const { hub, report, finished } = setup()
  const since = Date.now()
  report([{ id: 's1', status: 'done', output: 'b' }])
  hub.reopen('s1', 'm1', { name: 'Ana' }, since)
  assert.equal(hub.run('s1').status, 'done')
  assert.deepEqual(finished, [['s1', 'done', 'b'], ['s1', 'done', 'b']])
})

test('um silêncio curto da máquina não encerra a conversa do morador', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'hub-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const posts = await openPosts(path.join(dir, 'posts.json'))
  const settled = []
  let duty
  const hub = createHub({ overrides: { get: () => undefined, has: () => false }, removed: { hides: () => false }, windowMs: 3600e3, onFinish: run => settled.push(duty.finished(run)) })
  duty = createDuty({ memory: await openMemory(path.join(dir, 'memory.json')), posts, personas: async () => ['Ana'], connected: name => hub.machines().some(machine => machine.name === name) })
  await posts.set({ persona: 'Ana', machine: 'm2', folder: 'app', session: 's1', status: 'running', unread: false, updatedAt: 1000, seen: '' })
  hub.ingest({ machine: 'm2', runs: [{ id: 's1', status: 'running', output: '' }] })
  t.mock.timers.tick(16e3)
  hub.machines()
  await Promise.all(settled)
  assert.equal(hub.run('s1').status, 'failed')
  assert.equal(posts.bySession('s1').status, 'running')
  hub.ingest({ machine: 'm2', runs: [{ id: 's1', status: 'done', output: 'ok' }] })
  await Promise.all(settled)
  assert.equal(posts.bySession('s1').status, 'done')
})
