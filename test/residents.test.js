import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { readResidents } from '../lib/residents.js'

test('arquivo inválido é avisado só quando a mensagem muda', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'residents-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const file = path.join(dir, 'residents.json')
  const log = t.mock.method(console, 'error', () => {})
  await fs.writeFile(file, '{quebrado')
  await readResidents(file)
  await readResidents(file)
  assert.equal(log.mock.callCount(), 1)
  await fs.writeFile(file, ' '.repeat(70 * 1024))
  await readResidents(file)
  assert.equal(log.mock.callCount(), 2)
  await fs.writeFile(file, '{}')
  await readResidents(file)
  await fs.writeFile(file, '{quebrado')
  await readResidents(file)
  assert.equal(log.mock.callCount(), 3)
})
