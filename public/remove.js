import { request } from './ui.js'

const text = document.createElement('p')
const problem = document.createElement('p')
problem.className = 'ui-note error'
const cancel = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Cancelar' })
const confirm = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Remover', className: 'office-danger' })
const actions = Object.assign(document.createElement('div'), { className: 'ui-row' })
actions.append(cancel, confirm)
const dialog = Object.assign(document.createElement('dialog'), { id: 'office-confirm', className: 'hud' })
dialog.append(text, actions, problem)
document.body.append(dialog)

let pending = null

export function askRemove(question, body) {
  pending = body
  text.textContent = question
  problem.textContent = ''
  confirm.disabled = false
  dialog.showModal()
  cancel.focus()
}

cancel.addEventListener('click', () => dialog.close())
confirm.addEventListener('click', async () => {
  const body = pending
  confirm.disabled = true
  try {
    const { ids } = await request('/api/remove', body)
    dispatchEvent(new CustomEvent('office:removed', { detail: ids }))
    if (pending === body) dialog.close()
  } catch (error) {
    if (pending !== body) return
    problem.textContent = error.message
    confirm.disabled = false
  }
})
