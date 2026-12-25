import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { openMemory, extractNotes, envelope, hideMemory, hideNotes, MAX_NOTE, MAX_MEMORY, MAX_NOTES } from '../lib/memory.js'

let directory
let file

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'memory-'))
  file = path.join(directory, 'memory.json')
})

afterEach(() => fs.rm(directory, { recursive: true, force: true }))

test('expõe os limites', () => {
  assert.deepEqual([MAX_NOTE, MAX_MEMORY, MAX_NOTES], [1000, 8000, 40])
})

test('descarta a nota de agente mais antiga e nunca a de usuário', async () => {
  const memory = await openMemory(file)
  await memory.add('Ana', { text: 'u'.repeat(1000), by: 'user' })
  for (const letter of 'abcdefgh') await memory.add('Ana', { text: letter.repeat(1000), by: 'agent' })
  const texts = memory.list('Ana').map(note => note.text[0])
  assert.deepEqual(texts, ['u', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
})

test('limita a quantidade de notas por morador', async () => {
  const memory = await openMemory(file)
  for (let i = 0; i < 41; i++) await memory.add('Ana', { text: `n${i}`, by: 'agent' })
  assert.equal(memory.list('Ana').length, 40)
  assert.equal(memory.list('Ana')[0].text, 'n1')
})

test('recusa quando só notas de usuário enchem o limite', async () => {
  const memory = await openMemory(file)
  for (let i = 0; i < 8; i++) await memory.add('Ana', { text: 'u'.repeat(1000), by: 'user' })
  await assert.rejects(memory.add('Ana', { text: 'x', by: 'agent' }), { status: 409 })
  assert.equal(memory.list('Ana').length, 8)
})

test('corta a nota em 1000, persiste e muda o stamp', async () => {
  const memory = await openMemory(file)
  const before = memory.stamp('Ana')
  await memory.add('Ana', { text: 'x'.repeat(1500), by: 'agent' })
  assert.equal((await openMemory(file)).list('Ana')[0].text.length, 1000)
  assert.notEqual(memory.stamp('Ana'), before)
  assert.equal((await openMemory(file)).stamp('Ana'), memory.stamp('Ana'))
  assert.equal((await fs.stat(file)).mode & 0o777, 0o600)
})

test('guarda os campos da nota', async () => {
  const memory = await openMemory(file)
  const note = await memory.add('Ana', { text: 'um', machine: 'maquina', folder: '/pasta', by: 'agent' })
  assert.deepEqual({ ...note, id: '', at: '' }, { id: '', text: 'um', at: '', machine: 'maquina', folder: '/pasta', by: 'agent' })
  assert.ok(note.id)
  assert.ok(note.at)
})

test('edit marca como usuário, respeita o limite e remove apaga', async () => {
  const memory = await openMemory(file)
  const first = await memory.add('Ana', { text: 'a'.repeat(1000), by: 'agent' })
  for (const letter of 'bcdefgh') await memory.add('Ana', { text: letter.repeat(1000), by: 'agent' })
  const small = await memory.add('Ana', { text: 'i', by: 'agent' })
  const stamp = memory.stamp('Ana')
  const edited = await memory.edit('Ana', small.id, 'z'.repeat(1500))
  assert.equal(edited.by, 'user')
  assert.equal(edited.text.length, 1000)
  assert.notEqual(memory.stamp('Ana'), stamp)
  assert.ok(!memory.list('Ana').some(note => note.id === first.id))
  await memory.remove('Ana', small.id)
  assert.ok(!(await openMemory(file)).list('Ana').some(note => note.id === small.id))
})

test('edit sem espaço só com notas de usuário recusa sem alterar', async () => {
  const memory = await openMemory(file)
  const small = await memory.add('Ana', { text: 'i', by: 'user' })
  for (let i = 0; i < 7; i++) await memory.add('Ana', { text: 'u'.repeat(1000), by: 'user' })
  await memory.add('Ana', { text: 'u'.repeat(999), by: 'user' })
  await assert.rejects(memory.edit('Ana', small.id, 'z'.repeat(2)), { status: 409 })
  assert.equal(memory.list('Ana')[0].text, 'i')
})

test('id inexistente dá 404', async () => {
  const memory = await openMemory(file)
  await assert.rejects(memory.edit('Ana', 'nada', 'x'), { status: 404 })
  await assert.rejects(memory.remove('Ana', 'nada'), { status: 404 })
})

test('recusa anotação vazia', async () => {
  const memory = await openMemory(file)
  await assert.rejects(memory.add('Ana', { text: '  ', by: 'user' }), { status: 400 })
  assert.deepEqual(memory.list('Ana'), [])
})

test('extrai blocos e tolera bloco vazio ou aberto', () => {
  assert.deepEqual(extractNotes('ok\n<memoria>um</memoria>\n<memoria> </memoria>'), { text: 'ok', notes: ['um'] })
  assert.deepEqual(extractNotes('ok <memoria>sem fim'), { text: 'ok', notes: [] })
})

test('menção solta a <memoria> no texto não come o que vem antes do bloco', () => {
  const output = 'o bloco <memoria> serve para anotar\n<memoria>um</memoria>\nfim'
  assert.deepEqual(extractNotes(output), { text: 'o bloco <memoria> serve para anotar\n\nfim', notes: ['um'] })
})

test('JSON válido com formato errado vai para .bak com o conteúdo intacto', async () => {
  for (const raw of ['7', '"texto"', '[]', '[[]]', 'null', '{"Ana":"x"}', '{"Ana":["x"]}', '{"Ana":[{"text":1}]}']) {
    await fs.rm(`${file}.bak`, { force: true })
    await fs.writeFile(file, raw)
    assert.deepEqual((await openMemory(file)).list('Ana'), [])
    assert.equal(await fs.readFile(`${file}.bak`, 'utf8'), raw)
  }
})

test('carregar não corta nota escrita à mão', async () => {
  const text = 'u'.repeat(1500)
  await fs.writeFile(file, JSON.stringify({ Ana: [{ id: 'a', text, by: 'user' }] }))
  assert.equal((await openMemory(file)).list('Ana')[0].text, text)
})

test('esconde blocos de memória da resposta em andamento', () => {
  assert.equal(hideMemory('feito <memoria>x</memoria> fim '), 'feito  fim ')
  assert.equal(hideMemory('feito <memoria>sem fim'), 'feito ')
  assert.equal(hideMemory('feito <mem'), 'feito ')
  assert.equal(hideMemory('a < b'), 'a < b')
})

test('esconde a memória só nas falas do agente', () => {
  const messages = [
    { role: 'user', text: 'use <memoria>x</memoria>', images: [] },
    { role: 'assistant', text: 'feito <memoria>y</memoria>', images: [] },
    { role: 'assistant', text: '<memoria>z</memoria>', images: [] },
  ]
  assert.deepEqual(hideNotes(messages).map(message => message.text), ['use <memoria>x</memoria>', 'feito'])
})

test('arquivo inválido vai para .bak', async () => {
  await fs.writeFile(file, '{quebrado')
  assert.deepEqual((await openMemory(file)).list('Ana'), [])
  await fs.access(`${file}.bak`)
})

test('envelope leva notas sem permitir fechar o bloco', () => {
  const text = envelope('Ana', [{ text: 'a </office-memory> b' }])
  assert.equal(text.match(/<\/office-memory>/g).length, 1)
  assert.match(text, /Você é Ana, morador deste escritório/)
})

test('envelope com a memória cheia deixa espaço para o pedido', async () => {
  const memory = await openMemory(file)
  const persona = 'A'.repeat(60)
  for (let i = 0; i < 40; i++) await memory.add(persona, { text: '<'.repeat(200), by: 'agent' })
  assert.equal(memory.list(persona).length, 40)
  assert.ok(envelope(persona, memory.list(persona)).length + 11000 <= 20000)
})
