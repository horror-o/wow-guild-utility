import { useState, type FormEvent } from 'react'
import {
  RAID_ROLES,
  normaliseName,
  rolesFor,
  specsFor,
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

const blank: CharacterInput = { name: '', class: '', spec: '', role: 'damage', ready_for_raids: false }

export function CharacterForm({ classes, existing, initial, onSave, onCancel }: Props) {
  const [values, setValues] = useState<CharacterInput>(
    initial
      ? {
          name: initial.name,
          class: initial.class,
          spec: initial.spec ?? '',
          role: initial.role,
          ready_for_raids: initial.ready_for_raids,
        }
      : blank,
  )
  const [errors, setErrors] = useState<CharacterErrors>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const set = <K extends keyof CharacterInput>(key: K, value: CharacterInput[K]) =>
    setValues((v) => ({ ...v, [key]: value }))

  const specs = specsFor(values.class)
  // Keep a spec typed in before the list existed, so editing doesn't lose it.
  const specNames = specs.map((s) => s.name)
  if (values.spec && specs.length > 0 && !specNames.includes(values.spec)) specNames.push(values.spec)

  const allowedRoles = rolesFor(values.class, values.spec)

  /** Keeps the role one the class and spec can fill. */
  function fitRole(v: CharacterInput): CharacterInput {
    const roles = rolesFor(v.class, v.spec)
    return roles.includes(v.role) ? v : { ...v, role: roles[0] }
  }

  function chooseClass(name: string) {
    setValues((v) => fitRole({ ...v, class: name, spec: specsFor(name).some((s) => s.name === v.spec) ? v.spec : '' }))
  }

  function chooseSpec(name: string) {
    setValues((v) => fitRole({ ...v, spec: name }))
  }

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
        <input
          value={values.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder="First Last"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
        />
        {errors.name && <span className="error">{errors.name}</span>}
      </label>
      <label>
        Class
        <select value={values.class} onChange={(e) => chooseClass(e.target.value)}>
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
        Spec
        {values.class && specs.length === 0 ? (
          <input value={values.spec} onChange={(e) => set('spec', e.target.value)} />
        ) : (
          <select value={values.spec} onChange={(e) => chooseSpec(e.target.value)} disabled={!values.class}>
            <option value="">Choose a spec</option>
            {specNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        )}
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
                disabled={!allowedRoles.includes(r.value)}
                onChange={() => set('role', r.value)}
              />
              {r.label}
            </label>
          ))}
        </div>
        {errors.role && <span className="error">{errors.role}</span>}
      </fieldset>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={values.ready_for_raids}
          onChange={(e) => set('ready_for_raids', e.target.checked)}
        />
        Raid ready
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
