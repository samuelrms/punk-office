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

export function askConfirm(question, label, action) {
  pending = action
  text.textContent = question
  confirm.textContent = label
  problem.textContent = ''
  confirm.disabled = false
  dialog.showModal()
  cancel.focus()
}

export const askRemove = (question, body) => askConfirm(question, 'Remover', async () => {
  const { ids } = await request('/api/remove', body)
  dispatchEvent(new CustomEvent('office:removed', { detail: ids }))
})

cancel.addEventListener('click', () => dialog.close())
confirm.addEventListener('click', async () => {
  const action = pending
  confirm.disabled = true
  try {
    await action()
    if (pending === action) dialog.close()
  } catch (error) {
    if (pending !== action) return
    problem.textContent = error.message
    confirm.disabled = false
  }
})
