import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { openMemory } from '../lib/memory.js'
import { openPosts } from '../lib/posts.js'
import { createDuty } from '../lib/duty.js'
import { history } from '../lib/chat.js'
import { HttpError } from '../lib/http.js'

let dir
let memory
let posts
let duty
let names
let calls
let online
let living
let clock
let answer
let sessions

const task = extra => ({ persona: 'Ana', machine: 'm1', folder: 'app', task: 'revise o projeto', model: '', ...extra })
const launched = () => calls.filter(([kind]) => kind === 'launch').map(([, body]) => body)
const sent = () => calls.filter(([kind]) => kind === 'send').map(([, , command]) => command)
const done = extra => ({ id: 's1', status: 'done', output: 'feito <memoria>x</memoria>', ...extra })
const idle = async () => {
  await duty.dispatch(task())
  await duty.finished(done({ output: 'feito' }))
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'duty-'))
  memory = await openMemory(path.join(dir, 'memory.json'))
  posts = await openPosts(path.join(dir, 'posts.json'))
  names = ['Ana', 'Bia']
  calls = []
  online = true
  living = true
  clock = 1000
  sessions = 0
  answer = async command => ({ id: command.id })
  duty = createDuty({
    memory,
    posts,
    personas: async () => names,
    folders: () => ['app', 'site'],
    launch: async body => {
      calls.push(['launch', body])
      return `s${++sessions}`
    },
    send: async (machine, command) => {
      calls.push(['send', machine, command])
      return answer(command)
    },
    reopen: (...args) => calls.push(['reopen', ...args]),
    alive: () => living,
    connected: () => online,
    now: () => clock,
  })
})

afterEach(() => fs.rm(dir, { recursive: true, force: true }))

test('primeira tarefa abre sessão com envelope', async () => {
  assert.deepEqual(await duty.dispatch(task()), { id: 's1', restarted: false })
  const [body] = launched()
  assert.equal(body.name, 'Ana')
  assert.equal(body.role, '')
  assert.ok(body.task.startsWith('<office-memory>'))
  assert.ok(body.task.endsWith('revise o projeto'))
  assert.equal(posts.bySession('s1').status, 'running')
})

test('segunda tarefa retoma a mesma sessão', async () => {
  await idle()
  assert.deepEqual(await duty.dispatch(task({ task: 'mais uma' })), { id: 's1', restarted: false })
  assert.deepEqual(sent(), [{ type: 'chat', id: 's1', text: 'mais uma', name: 'Ana', model: '' }])
  assert.equal(launched().length, 1)
})

test('memória nova é reenviada', async () => {
  await idle()
  await memory.add('Ana', { text: 'usa tabs', by: 'user' })
  await duty.dispatch(task())
  assert.ok(sent()[0].text.startsWith('<office-memory>'))
  assert.ok(sent()[0].text.includes('usa tabs'))
})

test('nota apagada não vai', async () => {
  const note = await memory.add('Ana', { text: 'segredo antigo', by: 'user' })
  await memory.remove('Ana', note.id)
  await duty.dispatch(task())
  assert.ok(!launched()[0].task.includes('segredo antigo'))
})

test('transcript sumido abre outra', async () => {
  await idle()
  answer = async () => {
    throw new HttpError(404, 'Conversa não encontrada nesta máquina')
  }
  assert.deepEqual(await duty.dispatch(task()), { id: 's2', restarted: true })
  assert.ok(launched()[1].task.startsWith('<office-memory>'))
  assert.equal(posts.get('Ana', 'm1', 'app').session, 's2')
})

test('falha ao abrir a nova sessão preserva a conversa', async () => {
  await idle()
  const before = { ...posts.get('Ana', 'm1', 'app') }
  answer = async () => {
    throw new HttpError(409, 'Esse agente ainda está respondendo')
  }
  await assert.rejects(duty.dispatch(task()), { status: 409 })
  assert.deepEqual(posts.get('Ana', 'm1', 'app'), before)
})

test('fork faz o post apontar para a nova sessão', async () => {
  await idle()
  answer = async () => ({ id: 'f1', name: 'Ana (chat)', folder: '/abs/app' })
  assert.equal((await duty.dispatch(task())).id, 'f1')
  const post = posts.get('Ana', 'm1', 'app')
  assert.equal(post.session, 'f1')
  assert.equal(post.folder, 'app')
  assert.deepEqual(calls.at(-1), ['reopen', 'f1', 'm1', { name: 'Ana', folder: '/abs/app' }, 1000])
})

test('par ocupado recusa', async () => {
  const [first, second] = await Promise.allSettled([duty.dispatch(task()), duty.dispatch(task())])
  assert.equal(first.status, 'fulfilled')
  assert.equal(second.reason.status, 409)
  assert.equal(launched().length, 1)
})

test('término guarda nota e marca não lido', async () => {
  await duty.dispatch(task())
  const run = done()
  await duty.finished(run)
  assert.deepEqual(memory.list('Ana').map(note => [note.text, note.by, note.machine, note.folder]), [['x', 'agent', 'm1', 'app']])
  assert.equal(posts.bySession('s1').status, 'done')
  assert.equal(posts.bySession('s1').unread, true)
  assert.equal(run.output, 'feito <memoria>x</memoria>')
})

test('interrompido vira falha', async () => {
  await duty.dispatch(task())
  await duty.finished(done({ status: 'stopped', output: '' }))
  assert.equal(posts.bySession('s1').status, 'failed')
})

test('figurante sem sessão real deixa a troca de modelo liberada', async () => {
  await duty.dispatch(task())
  assert.equal('canPickModel' in duty.compose([])[0], false)
})

test('compose mostra Recepção até ler', async () => {
  await duty.dispatch(task())
  await duty.finished(done())
  const [agent, ...rest] = duty.compose([])
  assert.equal(rest.length, 0)
  assert.deepEqual([agent.id, agent.resident, agent.name, agent.activity, agent.detail], ['s1', 'Ana', 'Ana', 'waiting', 'terminei'])
  assert.equal(await duty.read('s1'), true)
  assert.deepEqual(duty.compose([]), [])
})

test('compose mostra um por morador, o que está rodando', async () => {
  await duty.dispatch(task())
  await duty.finished(done())
  clock = 2000
  await duty.dispatch(task({ folder: 'site' }))
  const real = id => ({ id, parent: null, name: 'Ana (chat)', activity: 'editing', detail: 'a.js' })
  const list = duty.compose([real('s1'), real('s2'), { id: 'z', name: 'outra' }])
  assert.deepEqual(list.map(agent => [agent.id, agent.name, agent.resident, agent.activity]), [['s2', 'Ana', 'Ana', 'editing'], ['z', 'outra', undefined, undefined]])
})

test('morador que saiu do arquivo vira agente comum', async () => {
  await duty.dispatch(task())
  names = []
  await duty.reap()
  assert.deepEqual(duty.compose([{ id: 's1', name: 'Ana' }]), [{ id: 's1', name: 'Ana' }])
})

test('término repetido não duplica', async () => {
  await duty.dispatch(task())
  await duty.finished(done())
  await duty.finished(done())
  await duty.read('s1')
  await duty.finished(done())
  assert.equal(memory.list('Ana').length, 1)
  assert.equal(posts.bySession('s1').unread, false)
})

test('memória cheia não derruba', async () => {
  for (const letter of 'abcdefgh') await memory.add('Ana', { text: letter.repeat(1000), by: 'user' })
  await duty.dispatch(task())
  await duty.finished(done())
  assert.equal(posts.bySession('s1').notice, 'Memória cheia: apague uma anotação')
  assert.equal((await duty.view('Ana')).conversations[0].notice, 'Memória cheia: apague uma anotação')
})

test('pasta fora da lista recusa', async () => {
  await assert.rejects(duty.dispatch(task({ folder: 'app/' })), { status: 400 })
  assert.equal(calls.length, 0)
})

test('tarefa vazia, longa demais ou morador desconhecido recusa', async () => {
  await assert.rejects(duty.dispatch(task({ task: ' ' })), { status: 400 })
  await assert.rejects(duty.dispatch(task({ task: 'a'.repeat(11001) })), { status: 400 })
  await assert.rejects(duty.dispatch(task({ persona: 'Zé' })), { status: 404 })
  await assert.rejects(duty.view('Zé'), { status: 404 })
  await duty.dispatch(task({ task: 'a'.repeat(11000) }))
})

test('máquina desconectada preserva a conversa', async () => {
  await idle()
  const before = { ...posts.get('Ana', 'm1', 'app') }
  online = false
  calls = []
  await assert.rejects(duty.dispatch(task()), { status: 404 })
  assert.equal(calls.length, 0)
  assert.deepEqual(posts.get('Ana', 'm1', 'app'), before)
})

test('reap encerra conversa perdida', async () => {
  await duty.dispatch(task())
  living = false
  assert.equal(await duty.reap(), false)
  clock += 59e3
  await duty.reap()
  assert.equal(posts.bySession('s1').status, 'running')
  clock += 2e3
  assert.equal(await duty.reap(), true)
  assert.equal(posts.bySession('s1').status, 'failed')
  assert.equal(posts.bySession('s1').unread, true)
})

test('follow envolve o texto, atualiza o post e recusa o ocupado', async () => {
  await idle()
  await memory.add('Ana', { text: 'usa tabs', by: 'user' })
  let delivered
  const reply = await duty.follow('s1', 'oi', async text => {
    delivered = text
    return { id: 'f1' }
  })
  assert.equal(reply.id, 'f1')
  assert.ok(delivered.startsWith('<office-memory>') && delivered.endsWith('oi'))
  assert.equal(posts.bySession('f1').status, 'running')
  assert.equal(posts.bySession('f1').seen, memory.stamp('Ana'))
  await assert.rejects(duty.follow('f1', 'de novo', async () => ({ id: 'f1' })), { status: 409 })
  assert.deepEqual(duty.wrap('nada', 'oi'), { text: 'oi', seen: '' })
})

test('conversa nova esquece a sessão, mas não a que está rodando', async () => {
  await duty.dispatch(task())
  await assert.rejects(duty.reset('Ana', 'm1', 'app'), { status: 409 })
  await duty.finished(done())
  assert.equal((await duty.reset('Ana', 'm1', 'app')).session, 's1')
  assert.equal(posts.get('Ana', 'm1', 'app'), undefined)
})

test('anotações à mão', async () => {
  const [note] = await duty.amend({ persona: 'Ana', action: 'add', text: 'um' })
  assert.equal(note.by, 'user')
  assert.equal((await duty.amend({ persona: 'Ana', action: 'edit', noteId: note.id, text: 'dois' }))[0].text, 'dois')
  assert.deepEqual(await duty.amend({ persona: 'Ana', action: 'remove', noteId: note.id }), [])
  await assert.rejects(duty.amend({ persona: 'Ana', action: 'x' }), { status: 400 })
  await assert.rejects(duty.amend({ persona: 'Zé', action: 'add', text: 'um' }), { status: 404 })
})

test('o histórico esconde o envelope e mantém o texto <memoria> das conversas', async () => {
  const file = path.join(dir, 't.jsonl')
  const line = (type, text) => JSON.stringify({ type, uuid: type, message: { content: text } })
  await fs.writeFile(file, `${line('user', '<office-memory>\n<memoria>a</memoria>\n</office-memory>\n\noi')}\n${line('assistant', 'feito <memoria>x</memoria>')}\n`)
  assert.deepEqual((await history(file)).map(message => message.text), ['oi', 'feito <memoria>x</memoria>'])
})

const forkTo = id => {
  answer = async () => ({ id })
}
const deferred = () => {
  let resolve
  const promise = new Promise(done => (resolve = done))
  return { promise, resolve }
}
const rebuild = extra =>
  createDuty({
    memory,
    posts,
    personas: async () => names,
    folders: () => ['app', 'site'],
    launch: async () => `s${++sessions}`,
    send: async (machine, command) => answer(command),
    reopen: () => {},
    alive: () => living,
    connected: () => online,
    now: () => clock,
    ...extra,
  })

test('fork não deixa a sessão antiga aparecer como outro personagem', async () => {
  await idle()
  forkTo('f1')
  await duty.dispatch(task())
  assert.deepEqual(duty.compose([{ id: 's1' }, { id: 'f1' }]).map(agent => agent.id), ['f1'])
  await duty.finished(done({ id: 'f1', output: 'ok' }))
  forkTo('f2')
  await duty.follow('f1', 'oi', async () => ({ id: 'f2' }))
  await duty.finished(done({ id: 'f2', output: 'ok' }))
  await duty.read('f2')
  assert.deepEqual(duty.compose([{ id: 's1' }, { id: 'f1' }, { id: 'f2' }]), [])
  assert.deepEqual((await duty.reset('Ana', 'm1', 'app')).past, ['s1', 'f1'])
})

test('a lista de sessões antigas tem limite', async () => {
  await idle()
  for (let turn = 1; turn <= 25; turn++) {
    forkTo(`f${turn}`)
    await duty.dispatch(task())
    await duty.finished(done({ id: `f${turn}`, output: 'ok' }))
  }
  const { past } = posts.get('Ana', 'm1', 'app')
  assert.equal(past.length, 20)
  assert.equal(past.at(-1), 'f24')
})

test('término com a máquina desconectada não encerra a conversa', async () => {
  await duty.dispatch(task())
  online = false
  await duty.finished(done({ status: 'failed', output: 'Máquina desconectada' }))
  assert.equal(posts.bySession('s1').status, 'running')
  online = true
  await duty.finished(done())
  assert.equal(posts.bySession('s1').status, 'done')
})

test('reap encerra após 10 minutos sem a máquina', async () => {
  await duty.dispatch(task())
  online = false
  await duty.reap()
  clock += 599e3
  await duty.reap()
  assert.equal(posts.bySession('s1').status, 'running')
  clock += 2e3
  assert.equal(await duty.reap(), true)
  assert.equal(posts.bySession('s1').status, 'failed')
})

test('conversa nova é aceita com a máquina desconectada', async () => {
  await duty.dispatch(task())
  online = false
  await duty.reset('Ana', 'm1', 'app')
  assert.equal(posts.get('Ana', 'm1', 'app'), undefined)
})

test('histórico 404 marca como lido e devolve o erro', async () => {
  await duty.dispatch(task())
  await duty.finished(done())
  let changes = 0
  const gone = () => {
    throw new HttpError(404, 'Máquina desconhecida ou desconectada')
  }
  await assert.rejects(duty.visit('s1', gone, () => changes++), { status: 404 })
  assert.equal(posts.bySession('s1').unread, false)
  assert.equal(changes, 1)
})

test('visit devolve o histórico e só marca lido no sucesso ou no 404', async () => {
  await duty.dispatch(task())
  await duty.finished(done())
  const timeout = async () => {
    throw new HttpError(504, 'A máquina do agente não respondeu')
  }
  await assert.rejects(duty.visit('s1', timeout, () => {}), { status: 504 })
  assert.equal(posts.bySession('s1').unread, true)
  assert.equal(await duty.visit('s1', async () => 'conversa', () => {}), 'conversa')
  assert.equal(posts.bySession('s1').unread, false)
})

test('404 com a máquina desconectada mantém como não lido', async () => {
  await duty.dispatch(task())
  await duty.finished(done())
  online = false
  const gone = async () => {
    throw new HttpError(404, 'Máquina desconhecida ou desconectada')
  }
  await assert.rejects(duty.visit('s1', gone, () => {}), { status: 404 })
  assert.equal(posts.bySession('s1').unread, true)
})

test('par com envio em andamento recusa mesmo já encerrado', async () => {
  const gate = deferred()
  const claimed = deferred()
  duty = rebuild({
    launch: async (body, claim) => {
      await claim('s1')
      claimed.resolve()
      await gate.promise
      return 's1'
    },
  })
  const first = duty.dispatch(task())
  await claimed.promise
  await duty.finished(done())
  await assert.rejects(duty.dispatch(task()), { status: 409 })
  await assert.rejects(duty.reset('Ana', 'm1', 'app'), { status: 409 })
  gate.resolve()
  await first
  assert.equal(posts.bySession('s1').status, 'done')
})

test('a sessão entra no post assim que é criada', async () => {
  let during
  duty = rebuild({
    launch: async (body, claim) => {
      claim('s9')
      during = duty.compose([{ id: 's9', name: 'Ana' }])
      return 's9'
    },
  })
  await duty.dispatch(task())
  assert.deepEqual(during.map(agent => [agent.id, agent.resident]), [['s9', 'Ana']])
})

test('reap não sobrescreve um post que mudou no meio', async () => {
  await duty.dispatch(task())
  await duty.dispatch(task({ folder: 'site' }))
  living = false
  await duty.reap()
  clock += 61e3
  const set = posts.set
  let raced = false
  posts.set = post => {
    const saved = set(post)
    if (!raced && post.status === 'failed') {
      raced = true
      const other = posts.list().find(item => item.status === 'running')
      set({ ...other, status: 'done' })
    }
    return saved
  }
  await duty.reap()
  assert.deepEqual(posts.list().map(post => post.status).sort(), ['done', 'failed'])
})

test('envio que estoura o tempo deixa a conversa rodando', async () => {
  await idle()
  const { seen } = posts.bySession('s1')
  await memory.add('Ana', { text: 'novo', by: 'user' })
  answer = async () => {
    throw new HttpError(504, 'A máquina do agente não respondeu')
  }
  await assert.rejects(duty.dispatch(task()), { status: 504 })
  assert.equal(posts.bySession('s1').status, 'running')
  assert.equal(posts.bySession('s1').seen, seen)
})

test('entre conversas rodando vale a atividade mais recente', async () => {
  await duty.dispatch(task())
  clock = 2000
  await duty.dispatch(task({ folder: 'site' }))
  const real = (id, updatedAt) => ({ id, updatedAt, activity: 'editing' })
  assert.deepEqual(duty.compose([real('s1', 9000), real('s2', 3000)]).map(agent => agent.id), ['s1'])
})
