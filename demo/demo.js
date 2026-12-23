(() => {
  const MINUTE = 60e3
  const ALL_MODELS = ['opus', 'sonnet', 'haiku', 'fable']
  const MODEL_NAMES = { opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', fable: 'Fable' }

  const machines = [
    { name: 'estudio-linux', folders: ['~/demo/loja-exemplo', '~/demo/app-receitas'], canRun: true, models: ALL_MODELS },
    { name: 'notebook-azul', folders: ['~/demo/painel-do-tempo', '~/demo/jogo-de-cartas'], canRun: true, models: ALL_MODELS },
    { name: 'torre-gpu', folders: ['~/demo/robo-jardineiro'], canRun: true, models: ALL_MODELS },
    { name: 'mini-servidor', folders: [], canRun: false, models: ALL_MODELS },
  ]

  const DETAILS = {
    reading: ['README.md', 'src/carrinho.ts', 'docs/regras-de-frete.md', 'testes antigos'],
    coding: ['src/checkout.ts', 'telas/receita.tsx', 'estilos/tema.css', 'lib/baralho.js'],
    running: ['npm test', 'npm run build', 'docker compose up', 'npm run lint'],
    thinking: ['planejando a próxima etapa', 'comparando duas abordagens', 'revisando o plano'],
    meeting: ['revisar os testes', 'mapear as telas', 'conferir a documentação'],
    external: ['consultando a documentação', 'lendo os avisos do repositório', 'buscando exemplos'],
    waiting: ['posso apagar a pasta de cache?', 'qual layout você prefere?', 'sigo com a migração?'],
    idle: ['', 'tarefa concluída', 'aguardando o próximo pedido'],
    smoking: ['', 'tarefa concluída'],
  }

  const NEXT = ['reading', 'reading', 'coding', 'coding', 'coding', 'running', 'running', 'thinking', 'thinking', 'meeting', 'external', 'waiting', 'idle', 'idle', 'smoking']

  const pick = list => list[Math.floor(Math.random() * list.length)]
  const between = (low, high) => low + Math.random() * (high - low)
  const copy = value => JSON.parse(JSON.stringify(value))
  const iso = (ago = 0) => new Date(Date.now() - ago).toISOString()
  const newId = () => `demo-${Math.random().toString(36).slice(2, 10)}`

  const agents = new Map()
  const chats = new Map()
  const runs = new Map()
  const streams = new Map()
  const sources = new Set()

  function setActivity(agent, state, detail = pick(DETAILS[state])) {
    const activity = state === 'smoking' ? 'idle' : state
    agent.activity = activity
    agent.detail = detail
    agent.updatedAt = state === 'smoking' ? Date.now() - 12 * MINUTE : Date.now()
    agent.recent = [...agent.recent, { at: iso(), activity, detail }].slice(-10)
    agent.until = Date.now() + (state === 'waiting' || state === 'smoking' ? between(25e3, 50e3) : between(7e3, 24e3))
  }

  function addAgent(id, name, role, project, model, machine, state, parent = null) {
    const agent = { id, parent, name, role, project, model, machine, chosenModel: '', canPickModel: true, activity: 'idle', detail: '', updatedAt: Date.now(), recent: [], original: { name, role }, until: 0 }
    setActivity(agent, state)
    agent.until = Date.now() + between(4e3, state === 'waiting' || state === 'smoking' ? 45e3 : 18e3)
    agents.set(id, agent)
    return agent
  }

  addAgent('demo-faisca', 'Faísca', 'arquiteta', 'loja-exemplo', 'Opus', 'estudio-linux', 'meeting')
  addAgent('demo-faisca-testes', 'Faísca · testes', 'subagente', 'loja-exemplo', 'Sonnet', 'estudio-linux', 'running', 'demo-faisca')
  addAgent('demo-faisca-docs', 'Faísca · docs', 'subagente', 'loja-exemplo', 'Haiku', 'estudio-linux', 'reading', 'demo-faisca')
  addAgent('demo-parafuso', 'Parafuso', 'backend', 'app-receitas', 'Sonnet', 'estudio-linux', 'coding')
  addAgent('demo-neblina', 'Neblina', 'revisora de código', 'painel-do-tempo', 'Opus', 'notebook-azul', 'reading')
  addAgent('demo-pixel', 'Pixel', 'interface', 'jogo-de-cartas', 'Sonnet', 'notebook-azul', 'waiting')
  addAgent('demo-cometa', 'Cometa', 'sessão', 'painel-do-tempo', 'Haiku', 'notebook-azul', 'smoking')
  addAgent('demo-ferrugem', 'Ferrugem', 'infraestrutura', 'robo-jardineiro', 'Fable', 'torre-gpu', 'running')
  addAgent('demo-trovao', 'Trovão', 'dados', 'robo-jardineiro', 'Opus', 'torre-gpu', 'thinking')
  addAgent('demo-vinil', 'Vinil', 'sessão', 'robo-jardineiro', 'Sonnet', 'torre-gpu', 'idle')
  addAgent('demo-bussola', 'Bússola', 'integrações', 'loja-exemplo', 'Sonnet', 'mini-servidor', 'external')
  addAgent('demo-sucata', 'Sucata', 'sessão', 'app-receitas', 'Haiku', 'mini-servidor', 'smoking')

  const snapshot = () => [...agents.values()].map(({ original, until, ...agent }) => agent).sort((a, b) => a.id.localeCompare(b.id))

  function publish() {
    const data = JSON.stringify(snapshot())
    for (const source of sources) source.onmessage?.({ data })
  }

  const publishSoon = () => setTimeout(publish)

  const busy = id => chats.get(id)?.pending || runs.get(id)?.status === 'running'

  setInterval(() => {
    const now = Date.now()
    const due = [...agents.values()].filter(agent => agent.until <= now && !busy(agent.id)).slice(0, 2)
    for (const agent of due) {
      const others = [...agents.values()].filter(other => other !== agent)
      let state = pick(NEXT)
      if (!others.some(other => other.activity === 'waiting') && agent.activity !== 'waiting') state = 'waiting'
      else if (state === 'waiting' && others.filter(other => other.activity === 'waiting').length > 1) state = 'coding'
      setActivity(agent, state)
    }
    publish()
  }, 2500)

  const TABLE_REPLY = [
    'Aqui está o resumo (tudo inventado, é uma demonstração):',
    '',
    '| Etapa | Situação | Testes |',
    '| --- | --- | ---: |',
    '| Carrinho | pronto | 18 |',
    '| Frete | em revisão | 7 |',
    '| Pagamento | começando | 0 |',
    '',
    'O próximo passo é fechar a **revisão do frete**.',
  ].join('\n')

  const DIAGRAM_REPLY = [
    'Este é o fluxo que estou seguindo:',
    '',
    '```mermaid',
    'flowchart TD',
    '  A[Pedido novo] --> B{Tem estoque?}',
    '  B -- sim --> C[Calcular frete]',
    '  B -- não --> D[Avisar o cliente]',
    '  C --> E[Cobrar]',
    '  E --> F[Enviar]',
    '```',
    '',
    'Clique no diagrama para ampliar.',
  ].join('\n')

  const TEXT_REPLY = [
    'Feito. O que mudou:',
    '',
    '- ajustei o componente principal',
    '- rodei os testes e passaram',
    '- deixei uma nota no `README.md`',
    '',
    'Nesta demonstração nada é executado de verdade.',
  ].join('\n')

  const SPOKEN = [
    'Entendi. Vou ajustar isso agora e aviso quando os testes passarem.',
    'Tudo certo por aqui. Falta só revisar o cálculo do frete.',
    'Boa ideia. Esta é uma demonstração, então nada é executado de verdade.',
  ]

  const WRITTEN = [TABLE_REPLY, DIAGRAM_REPLY, TEXT_REPLY]

  function chatFor(id) {
    if (!chats.has(id)) {
      const agent = agents.get(id)
      const said = (role, text, ago) => ({ role, text, at: iso(ago), images: [] })
      chats.set(id, {
        pending: false,
        turns: 0,
        messages: [
          said('user', 'Como está o andamento?', 9 * MINUTE),
          said('assistant', TABLE_REPLY, 8 * MINUTE),
          said('user', 'Desenha o fluxo para mim?', 5 * MINUTE),
          said('assistant', DIAGRAM_REPLY, 4 * MINUTE),
          ...(agent.activity === 'waiting' ? [said('assistant', `Preciso de uma resposta: ${agent.detail}`, MINUTE)] : []),
        ],
      })
    }
    return chats.get(id)
  }

  const encoder = new TextEncoder()
  const frame = state => encoder.encode(`data: ${JSON.stringify(state)}\n\n`)

  function channel(id) {
    if (!streams.has(id)) streams.set(id, { state: null, listeners: new Set() })
    return streams.get(id)
  }

  function emit(id, state) {
    const entry = channel(id)
    entry.state = state
    for (const listener of entry.listeners) listener.enqueue(frame(state))
  }

  function follow(id, signal) {
    const entry = channel(id)
    let listener = null
    const body = new ReadableStream({
      start(controller) {
        listener = controller
        entry.listeners.add(controller)
        if (entry.state && !entry.state.done) controller.enqueue(frame(entry.state))
        signal?.addEventListener('abort', () => {
          if (!entry.listeners.delete(controller)) return
          controller.error(new DOMException('Aborted', 'AbortError'))
        })
      },
      cancel: () => void entry.listeners.delete(listener),
    })
    return new Response(body, { headers: { 'content-type': 'text/event-stream' } })
  }

  function answer(id, text, spoken) {
    const agent = agents.get(id)
    const chat = chatFor(id)
    const turn = newId()
    const reply = spoken
      ? SPOKEN[chat.turns % SPOKEN.length]
      : /diagrama|fluxo|mermaid|desenh/i.test(text) ? DIAGRAM_REPLY : /tabela|status|andamento|resumo/i.test(text) ? TABLE_REPLY : WRITTEN[chat.turns % WRITTEN.length]
    chat.turns++
    chat.pending = true
    chat.messages = [...chat.messages, { role: 'user', text, at: iso(), images: [] }].slice(-50)
    setActivity(agent, 'thinking', 'respondendo no chat')
    publishSoon()
    const pieces = reply.match(/\S+\s*/g)
    let sent = 0
    const step = () => {
      if (!agents.has(id)) return
      sent += 2
      if (sent < pieces.length) {
        emit(id, { turn, text: pieces.slice(0, sent).join(''), done: false })
        return void setTimeout(step, 110)
      }
      chat.pending = false
      chat.messages = [...chat.messages, { role: 'assistant', text: reply, at: iso(), images: [] }].slice(-50)
      setActivity(agent, 'coding')
      publish()
      emit(id, { turn, text: reply, done: true })
    }
    setTimeout(step, 1200)
  }

  const fail = (status, message) => Object.assign(new Error(message), { status })
  const clean = value => (typeof value === 'string' ? value.trim().slice(0, 60) : '')

  function find(id) {
    const agent = agents.get(id)
    if (!agent) throw fail(404, 'Agente desconhecido')
    return agent
  }

  function launch({ name, role, folder, task, model = '', machine }) {
    const target = machines.find(item => item.name === machine)
    if (!clean(name)) throw fail(400, 'Dê um nome ao agente')
    if (!target?.canRun) throw fail(403, 'Essa máquina não permite rodar agentes')
    if (!target.folders.includes(folder)) throw fail(400, 'Escolha uma pasta')
    if (typeof task !== 'string' || !task.trim()) throw fail(400, 'Descreva a tarefa')
    const id = newId()
    const agent = addAgent(id, clean(name), clean(role) || 'sessão', folder.split('/').pop(), MODEL_NAMES[model] ?? 'Sonnet', machine, 'thinking')
    agent.chosenModel = model
    const run = { status: 'running', output: 'Demonstração: nada é executado de verdade.\n' }
    runs.set(id, run)
    chats.set(id, { pending: false, turns: 0, messages: [{ role: 'user', text: task.trim(), at: iso(), images: [] }] })
    const steps = [['reading', 'entendendo o projeto'], ['thinking', 'montando um plano'], ['coding', 'aplicando a mudança'], ['running', 'npm test'], ['coding', 'ajustando detalhes'], ['running', 'npm run build']]
    const advance = () => {
      if (!agents.has(id) || run.status !== 'running') return
      const next = steps.shift()
      if (next) {
        setActivity(agent, ...next)
        run.output += `> ${next[1]}\n`
        setTimeout(advance, 5000)
      } else {
        run.status = 'done'
        run.output += 'Tarefa concluída.\n'
        chatFor(id).messages.push({ role: 'assistant', text: TEXT_REPLY, at: iso(), images: [] })
        setActivity(agent, 'idle', 'tarefa concluída')
      }
      publish()
    }
    setTimeout(advance, 2500)
    return { id }
  }

  const routes = {
    'GET /api/residents': () => ({
      residents: [
        { name: 'Duda', partner: 'Otto', instrument: 'vocal', about: 'Canta alto e desafina com estilo.', skin: 'tan', hairStyle: 'long', hairColor: '#ff2bd6', outfit: '#3a2030' },
        { name: 'Otto', partner: 'Duda', instrument: 'guitar', about: 'Três acordes e nenhuma paciência.', skin: 'tan', hairStyle: 'crop', hairColor: '#17131a', outfit: '#1f2a44', beard: 'goatee', accent: '#39ff14' },
        { name: 'Lia', partner: 'Bento', instrument: 'bass', about: 'Segura o grave e o café.', skin: 'light', hairStyle: 'twin', hairColor: '#00e5ff', outfit: '#302d3b' },
        { name: 'Bento', partner: 'Lia', instrument: 'drums', about: 'Bate em tudo que faz barulho.', skin: 'tan', hairStyle: 'coils', hairColor: '#17131a', outfit: '#3a1620', beard: 'full', accent: '#f5f500' },
      ],
      wanderer: { name: 'Tuco', about: 'Alto, ruivo e sem pressa nenhuma.', skin: 'light', hairStyle: 'curly', hairColor: '#7a3418', outfit: '#4a5c5a', tee: true, beard: 'goatee' },
      guests: [
        { name: 'Caio', role: 'helper', about: 'Gente boa, sempre pronto pra ajudar qualquer um.', skin: 'tan', hairStyle: 'short', hairColor: '#1d1a24', outfit: '#eef0f3', glasses: true, tee: true },
        { name: 'Rafa', role: 'rebel', about: 'Meio rebelde, de boa, mas não perde uma treta.', skin: 'light', hairStyle: 'wavy', hairColor: '#221a18', outfit: '#1c1c22', beard: 'full', accent: '#ff1f3d' },
      ],
      pets: { golden: { name: 'Biscoito' }, malinois: { name: 'Faísca Loba' }, cow: { name: 'Mimosa' }, goat: { name: 'Pistache' }, companion: { name: 'Farofa' } },
    }),
    'GET /api/session': () => ({ token: 'demo', maxRunning: 8, machines: copy(machines) }),
    'GET /api/run': (body, query) => ({ run: runs.get(query.get('id')) ?? null }),
    'GET /api/chat': (body, query) => {
      find(query.get('id'))
      const { messages, pending } = chatFor(query.get('id'))
      return { messages, pending, canSend: true, mode: 'resume' }
    },
    'POST /api/chat': ({ id, text, spoken }) => {
      find(id)
      if (typeof text !== 'string' || !text.trim()) throw fail(400, 'Escreva a mensagem')
      if (chatFor(id).pending) throw fail(409, 'Aguarde a resposta anterior')
      answer(id, text.trim(), spoken === true)
      return { id }
    },
    'POST /api/rename': ({ id, name, role }) => {
      const agent = find(id)
      if (name !== undefined) agent.name = clean(name) || agent.original.name
      if (role !== undefined) agent.role = clean(role) || agent.original.role
      publishSoon()
      return { ok: true }
    },
    'POST /api/model': ({ id, model }) => {
      find(id).chosenModel = ALL_MODELS.includes(model) ? model : ''
      publishSoon()
      return { ok: true }
    },
    'POST /api/remove': ({ ids, idleOnly }) => {
      const wanted = new Set(ids)
      const targets = [...agents.values()].filter(agent => wanted.has(agent.id) && (!idleOnly || agent.activity === 'idle')).map(agent => agent.id)
      const gone = [...agents.values()].filter(agent => targets.includes(agent.id) || targets.includes(agent.parent)).map(agent => agent.id)
      for (const id of gone) {
        agents.delete(id)
        runs.delete(id)
        chats.delete(id)
      }
      publishSoon()
      return { ids: gone }
    },
    'POST /api/agents': launch,
    'POST /api/stop': ({ id }) => {
      const run = runs.get(id)
      if (run?.status !== 'running') throw fail(404, 'Esse agente não está rodando por aqui')
      run.status = 'stopped'
      setActivity(find(id), 'idle', 'Interrompido')
      publishSoon()
      return { ok: true }
    },
  }

  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })
  const native = window.fetch.bind(window)

  window.fetch = async (input, options = {}) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href)
    if (url.protocol === 'data:' || url.protocol === 'blob:') return native(input, options)
    if (url.origin !== location.origin) throw new TypeError('A demonstração não faz chamadas externas')
    if (url.pathname === '/auth') return new Response(null, { status: 204 })
    if (!url.pathname.startsWith('/api/')) return native(input, options)
    if (url.pathname === '/api/stream') return follow(url.searchParams.get('id'), options.signal)
    const route = routes[`${options.method ?? 'GET'} ${url.pathname}`]
    if (!route) return json({ error: 'Indisponível na demonstração' }, 404)
    try {
      const status = url.pathname === '/api/agents' ? 201 : 200
      return json(route(options.body ? JSON.parse(options.body) : {}, url.searchParams), status)
    } catch (error) {
      return json({ error: error.message }, error.status ?? 500)
    }
  }

  window.EventSource = class {
    constructor() {
      sources.add(this)
      publishSoon()
    }

    close() {
      sources.delete(this)
    }
  }

  const STORE = 'demo-hub-address'
  const make = (tag, props = {}, ...children) => {
    const element = Object.assign(document.createElement(tag), props)
    element.append(...children)
    return element
  }

  function address(value) {
    if (!/^https?:\/\//i.test(value) || !URL.canParse(value)) return null
    const url = new URL(value)
    return url.username || url.password ? null : url.href
  }

  function liveDialog() {
    const opener = document.querySelector('.demo-live')
    const input = make('input', { type: 'text', inputMode: 'url', autocomplete: 'off', spellcheck: false, placeholder: 'https://endereco-do-seu-hub' })
    input.setAttribute('aria-label', 'Endereço do seu hub')
    const problem = make('p', { className: 'demo-error' })
    problem.setAttribute('role', 'alert')
    const forget = make('button', { type: 'button', textContent: 'Esquecer endereço' })
    const cancel = make('button', { type: 'button', textContent: 'Cancelar' })
    const enter = make('button', { className: 'demo-enter', textContent: 'Entrar' })
    const form = make(
      'form',
      { noValidate: true },
      make('strong', { textContent: 'Sala ao vivo' }),
      make('p', { textContent: 'Digite o endereço do seu hub. Ele fica guardado só neste navegador.' }),
      input,
      problem,
      make('div', {}, forget, cancel, enter),
    )
    const dialog = make('dialog', { className: 'demo-dialog' }, form)
    document.body.append(dialog)

    opener.addEventListener('click', () => {
      input.value = localStorage.getItem(STORE) ?? ''
      forget.hidden = !input.value
      problem.textContent = ''
      dialog.showModal()
      input.focus()
    })
    cancel.addEventListener('click', () => dialog.close())
    forget.addEventListener('click', () => {
      localStorage.removeItem(STORE)
      input.value = ''
      forget.hidden = true
      input.focus()
    })
    form.addEventListener('submit', event => {
      event.preventDefault()
      const url = address(input.value.trim())
      if (!url) return void (problem.textContent = 'Use um endereço completo, começando com http:// ou https://.')
      localStorage.setItem(STORE, url)
      make('a', { href: url, rel: 'noreferrer', referrerPolicy: 'no-referrer' }).click()
    })
  }

  addEventListener('DOMContentLoaded', liveDialog)
})()
