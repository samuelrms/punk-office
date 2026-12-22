export const MODEL_CHOICES = [['', 'Manter o atual'], ['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku'], ['fable', 'Fable']]

export function modelSelect() {
  const select = document.createElement('select')
  select.append(...MODEL_CHOICES.map(([value, textContent]) => Object.assign(document.createElement('option'), { value, textContent })))
  return select
}
