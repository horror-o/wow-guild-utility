import { useState, type FormEvent } from 'react'
import {
  MAX_LEVEL,
  RAID_ROLES,
  normaliseName,
  validateCharacter,
  type CharacterErrors,
  type CharacterInput,
} from '../lib/characters'
import type { Character, WowClass } from '../lib/types'

interface Props {
  classes: WowClass[]
  existing: Character[]
  initial?: Character
  onSave: (input: CharacterInput) => Promise<string | null>
  onCancel?: () => void
}

const blank: CharacterInput = { name: '', class: '', spec: '', role: 'damage', level: MAX_LEVEL, ready_for_raids: false }

export function CharacterForm({ classes, existing, initial, onSave, onCancel }: Props) {
  const [values, setValues] = useState<CharacterInput>(
    initial
      ? {
          name: initial.name,
          class: initial.class,
          spec: initial.spec ?? '',
          role: initial.role,
          level: initial.level,
          ready_for_raids: initial.ready_for_raids,
        }
      : blank,
  )
  const [errors, setErrors] = useState<CharacterErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof CharacterInput>(key: K, value: CharacterInput[K]) =>
    setValues((v) => ({ ...v, [key]: value }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    const input = { ...values, name: normaliseName(values.name), spec: values.spec.trim() }
    const found = validateCharacter(input, existing, initial?.id)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSaving(true)
    const error = await onSave(input)
    setSaving(false)
    setSaveError(error)
    if (!error && !initial) setValues(blank)
  }

  return (
    <form className="character-form" onSubmit={(e) => void submit(e)} noValidate>
      <label>
        Name
        <input value={values.name} onChange={(e) => set('name', e.target.value)} autoComplete="off" />
        {errors.name && <span className="error">{errors.name}</span>}
      </label>
      <label>
        Class
        <select value={values.class} onChange={(e) => set('class', e.target.value)}>
          <option value="">Choose a class</option>
          {classes.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
        {errors.class && <span className="error">{errors.class}</span>}
      </label>
      <label>
        Spec <span className="hint">optional</span>
        <input value={values.spec} onChange={(e) => set('spec', e.target.value)} placeholder="e.g. Holy" />
        {errors.spec && <span className="error">{errors.spec}</span>}
      </label>
      <fieldset>
        <legend>Raid role</legend>
        <div className="segmented">
          {RAID_ROLES.map((r) => (
            <label key={r.value}>
              <input
                type="radio"
                name="role"
                value={r.value}
                checked={values.role === r.value}
                onChange={() => set('role', r.value)}
              />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        Level
        <input
          type="number"
          min={1}
          max={MAX_LEVEL}
          value={values.level}
          onChange={(e) => set('level', Number(e.target.value))}
        />
        {errors.level && <span className="error">{errors.level}</span>}
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={values.ready_for_raids}
          onChange={(e) => set('ready_for_raids', e.target.checked)}
        />
        Geared and ready to raid
      </label>
      {saveError && <p className="error">{saveError}</p>}
      <div className="actions">
        <button type="submit" className="button" disabled={saving}>
          {initial ? 'Save' : 'Add character'}
        </button>
        {onCancel && (
          <button type="button" className="button quiet" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
