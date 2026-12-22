const form = document.getElementById('login')
const input = document.getElementById('key')
const message = document.getElementById('message')

fetch('/auth', { cache: 'no-store' }).then(response => response.status === 204 && location.replace('/'))

form.addEventListener('submit', async event => {
  event.preventDefault()
  message.textContent = ''
  try {
    const response = await fetch('/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: input.value }) })
    if (response.ok) return location.replace('/')
    const data = await response.json().catch(() => ({}))
    message.textContent = data.error || `Erro ${response.status}`
  } catch {
    message.textContent = 'Sem conexão com o hub'
  }
})
