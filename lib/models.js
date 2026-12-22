export const MODELS = ['opus', 'sonnet', 'haiku', 'fable']

export const isModel = value => value === '' || MODELS.includes(value)
