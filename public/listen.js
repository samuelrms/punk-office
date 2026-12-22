const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition

export const canListen = Boolean(Recognition)

const FATAL = {
  'not-allowed': 'Microfone ou reconhecimento de voz sem permissão. Libere o microfone para este site nas configurações do navegador. O chat por texto continua funcionando.',
  'service-not-allowed': 'Microfone ou reconhecimento de voz sem permissão. Libere o microfone para este site nas configurações do navegador. O chat por texto continua funcionando.',
  'audio-capture': 'Nenhum microfone encontrado. O chat por texto continua funcionando.',
  'language-not-supported': 'Este navegador não reconhece fala em português. O chat por texto continua funcionando.',
}

const join = (...parts) => parts.map(part => part.trim()).filter(Boolean).join(' ')

export function createListener({ onDraft, onSend, onFatal, onNotice, config }) {
  let recognizer = null
  let wanted = false
  let releasing = false
  let kept = ''
  let current = ''
  let timer = null
  let restart = null
  let retryAt = 0

  const draft = () => join(kept, current)

  function arm() {
    clearTimeout(timer)
    const { hold, silence } = config()
    if (!hold && wanted && draft()) timer = setTimeout(flush, silence * 1000)
  }

  function drop() {
    const old = recognizer
    recognizer = null
    old?.abort()
  }

  function flush() {
    clearTimeout(timer)
    const text = draft()
    kept = ''
    current = ''
    releasing = false
    drop()
    onDraft('')
    if (text) onSend(text)
    if (wanted) schedule()
  }

  function schedule() {
    clearTimeout(restart)
    restart = setTimeout(open, Math.max(80, retryAt - Date.now()))
  }

  function open() {
    if (!wanted || recognizer) return
    const next = new Recognition()
    Object.assign(next, { lang: 'pt-BR', interimResults: true, continuous: true })
    next.onresult = event => {
      if (recognizer !== next) return
      const results = [...event.results]
      current = join(...results.map(result => result[0].transcript))
      onDraft(draft())
      arm()
    }
    next.onerror = event => {
      if (recognizer !== next) return
      if (FATAL[event.error]) return onFatal(FATAL[event.error])
      if (event.error === 'network') {
        retryAt = Date.now() + 4000
        onNotice('O serviço de transcrição do navegador não respondeu. Tentando de novo…')
      }
    }
    next.onend = () => {
      if (recognizer !== next) return
      recognizer = null
      kept = draft()
      current = ''
      if (releasing) flush()
      else if (wanted) schedule()
    }
    recognizer = next
    try {
      next.start()
    } catch {
      recognizer = null
      retryAt = Date.now() + 1000
      schedule()
    }
  }

  return {
    start() {
      if (wanted) return
      wanted = true
      releasing = false
      schedule()
      arm()
    },
    pause() {
      if (releasing) return
      wanted = false
      clearTimeout(timer)
      clearTimeout(restart)
      kept = draft()
      current = ''
      drop()
    },
    release() {
      wanted = false
      clearTimeout(restart)
      if (!recognizer) return flush()
      releasing = true
      recognizer.stop()
    },
    flush,
    reset() {
      wanted = false
      releasing = false
      clearTimeout(timer)
      clearTimeout(restart)
      kept = ''
      current = ''
      drop()
    },
  }
}
