import { useState, type FormEvent } from 'react'
import {
  RAID_ROLES,
  classRoles,
  normaliseName,
  joinSpecs,
  rolesFor,
  rolesOf,
  specList,
  specsFor,
  tidyRoles,
  validateCharacter,
  type CharacterErrors,
  type CharacterInput,
} from '../lib/characters'
import type { Character, RaidRole, WowClass } from '../lib/types'

interface Props {
  classes: WowClass[]
  existing: Character[]
  initial?: Character
  onSave: (input: CharacterInput) => Promise<string | null>
  onCancel?: () => void
  submitLabel?: string
}

const blank: CharacterInput = { name: '', class: '', spec: '', role: 'damage', roles: ['damage'], ready_for_raids: false }

export function CharacterForm({ classes, existing, initial, onSave, onCancel, submitLabel }: Props) {
  const [values, setValues] = useState<CharacterInput>(
    initial
      ? {
          name: initial.name,
          class: initial.class,
          spec: initial.spec ?? '',
          role: initial.role,
          roles: rolesOf(initial),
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
  const picked = specList(values.spec)
  // Keep a spec typed in before the list existed, so editing doesn't lose it.
  const specNames = specs.map((s) => s.name)
  if (specs.length > 0) specNames.push(...picked.filter((n) => !specNames.includes(n)))

  const allowedRoles = rolesFor(values.class, values.spec)
  const otherRoles = values.class ? RAID_ROLES.filter((r) => r.value !== values.role && classRoles(values.class).includes(r.value)) : []

  /** Keeps the main role one the class and spec can fill, and the others ones the class can. */
  function fitRole(v: CharacterInput): CharacterInput {
    const allowed = rolesFor(v.class, v.spec)
    const role = allowed.includes(v.role) ? v.role : allowed[0]
    return { ...v, role, roles: tidyRoles(v.class, role, v.roles) }
  }

  /** A new main role keeps the old one as another role they play. */
  function chooseMain(role: RaidRole) {
    setValues((v) => fitRole({ ...v, role, roles: [...v.roles, v.role] }))
  }

  function toggleRole(role: RaidRole, on: boolean) {
    setValues((v) => fitRole({ ...v, roles: on ? [...v.roles, role] : v.roles.filter((r) => r !== role) }))
  }

  function chooseClass(name: string) {
    setValues((v) => {
      const kept = specList(v.spec).filter((n) => specsFor(name).some((s) => s.name === n))
      return fitRole({ ...v, class: name, spec: joinSpecs(name, kept) })
    })
  }

  function toggleSpec(name: string, on: boolean) {
    setValues((v) => {
      const current = specList(v.spec)
      return fitRole({ ...v, spec: joinSpecs(v.class, on ? [...current, name] : current.filter((n) => n !== name)) })
    })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const input = {
      ...values,
      name: normaliseName(values.name),
      spec: values.spec.trim(),
      roles: tidyRoles(values.class, values.role, values.roles),
    }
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
      {values.class && specs.length === 0 ? (
        <label>
          Spec
          <input value={values.spec} onChange={(e) => set('spec', e.target.value)} />
          {errors.spec && <span className="error">{errors.spec}</span>}
        </label>
      ) : (
        <fieldset disabled={!values.class}>
          <legend>Specs</legend>
          <div className="segmented spec-picker">
            <label>
              <input type="checkbox" checked={picked.length === 0} onChange={() => set('spec', '')} />
              Any spec
            </label>
            {specNames.map((name) => (
              <label key={name}>
                <input
                  type="checkbox"
                  value={name}
                  checked={picked.includes(name)}
                  onChange={(e) => toggleSpec(name, e.target.checked)}
                />
                {name}
              </label>
            ))}
          </div>
          {errors.spec && <span className="error">{errors.spec}</span>}
        </fieldset>
      )}
      <fieldset>
        <legend>Main role</legend>
        <div className="segmented">
          {RAID_ROLES.map((r) => (
            <label key={r.value}>
              <input
                type="radio"
                name="role"
                value={r.value}
                checked={values.role === r.value}
                disabled={!allowedRoles.includes(r.value)}
                onChange={() => chooseMain(r.value)}
              />
              {r.label}
            </label>
          ))}
        </div>
        {errors.role && <span className="error">{errors.role}</span>}
      </fieldset>
      {otherRoles.length > 0 && (
        <fieldset>
          <legend>Also plays</legend>
          <div className="segmented">
            {otherRoles.map((r) => (
              <label key={r.value}>
                <input
                  type="checkbox"
                  name="roles"
                  value={r.value}
                  checked={values.roles.includes(r.value)}
                  onChange={(e) => toggleRole(r.value, e.target.checked)}
                />
                {r.label}
              </label>
            ))}
          </div>
          {errors.roles && <span className="error">{errors.roles}</span>}
        </fieldset>
      )}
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
          {submitLabel ?? (initial ? 'Save' : 'Add character')}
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
