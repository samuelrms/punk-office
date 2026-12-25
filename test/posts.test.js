import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { openPosts } from '../lib/posts.js'

let dir
let file

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'posts-'))
  file = path.join(dir, 'posts.json')
})

afterEach(() => fs.rm(dir, { recursive: true, force: true }))

const post = extra => ({ persona: 'Ana', machine: 'm1', folder: 'app', session: 's1', status: 'done', unread: true, updatedAt: 1, seen: '', ...extra })

test('uma conversa por morador, máquina e pasta, persistida', async () => {
  const posts = await openPosts(file)
  await posts.set({ persona: 'Ana', machine: 'm1', folder: 'app', session: 's1', status: 'done', unread: true, updatedAt: 1, seen: '' })
  await posts.set({ persona: 'Ana', machine: 'm1', folder: 'app', session: 's2', status: 'running', unread: false, updatedAt: 2, seen: '' })
  const again = await openPosts(file)
  assert.equal(again.list('Ana').length, 1)
  assert.equal(again.bySession('s2').folder, 'app')
  assert.equal(await again.markRead('s2'), false)
})

test('arquivo inválido vai para .bak', async () => {
  await fs.writeFile(file, '[')
  assert.deepEqual((await openPosts(file)).list(), [])
  await fs.access(`${file}.bak`)
})

test('JSON válido com formato errado vai para .bak sem carga parcial', async () => {
  const broken = [post({ persona: 1 }), post({ machine: undefined }), post({ folder: null }), post({ session: undefined }), 'x', []]
  for (const raw of ['{}', '"texto"', JSON.stringify([post(), null]), ...broken.map(item => JSON.stringify([post(), item]))]) {
    await fs.rm(`${file}.bak`, { force: true })
    await fs.writeFile(file, raw)
    assert.deepEqual((await openPosts(file)).list(), [])
    assert.equal(await fs.readFile(`${file}.bak`, 'utf8'), raw)
  }
})

test('get, list e bySession devolvem cópias', async () => {
  const posts = await openPosts(file)
  await posts.set(post({ past: ['s0'] }))
  for (const copy of [posts.get('Ana', 'm1', 'app'), posts.list()[0], posts.bySession('s1')]) {
    copy.status = 'failed'
    copy.past.push('x')
  }
  assert.deepEqual(posts.get('Ana', 'm1', 'app'), post({ past: ['s0'] }))
})

test('list filtra por morador, mais recente primeiro', async () => {
  const posts = await openPosts(file)
  await posts.set(post())
  await posts.set(post({ folder: 'site', session: 's2', updatedAt: 3 }))
  await posts.set(post({ persona: 'Bia', session: 's3', updatedAt: 2 }))
  assert.deepEqual(posts.list().map(p => p.session), ['s2', 's3', 's1'])
  assert.deepEqual(posts.list('Ana').map(p => p.session), ['s2', 's1'])
  assert.equal(posts.get('Bia', 'm1', 'app').session, 's3')
  assert.equal(posts.get('Bia', 'm2', 'app'), undefined)
  assert.equal(posts.bySession('nada'), undefined)
})

test('markRead persiste e retorna se mudou', async () => {
  const posts = await openPosts(file)
  await posts.set(post())
  await posts.set(post({ folder: 'site', session: 's2', status: 'failed', notice: 'erro' }))
  assert.equal(await posts.markRead('s1'), true)
  assert.equal(await posts.markRead('s1'), false)
  assert.equal(await posts.markRead('s2'), true)
  assert.equal(await posts.markRead('nada'), false)
  const again = await openPosts(file)
  assert.equal(again.bySession('s1').unread, false)
  assert.equal(again.bySession('s2').notice, 'erro')
})

test('drop remove só a conversa indicada e persiste', async () => {
  const posts = await openPosts(file)
  await posts.set(post())
  await posts.set(post({ folder: 'site', session: 's2' }))
  await posts.drop('Ana', 'm1', 'app')
  const again = await openPosts(file)
  assert.deepEqual(again.list().map(p => p.session), ['s2'])
})

test('escritas concorrentes não se perdem e o arquivo é privado', async () => {
  const posts = await openPosts(file)
  await Promise.all(['a', 'b', 'c'].map(folder => posts.set(post({ folder, session: folder }))))
  assert.equal((await openPosts(file)).list().length, 3)
  assert.equal((await fs.stat(file)).mode & 0o777, 0o600)
})
