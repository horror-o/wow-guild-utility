import { useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { dayKey, localParts, localTimeToDate, parseDayKey, zoneLabel, type Day } from '../lib/time'
import { leaderChoices, raidName, teamName } from '../lib/raids'
import type { Raid, RaidInstance } from '../lib/types'
import { useConfirm } from '../lib/useConfirm'
import type { CharacterName, PlayerName } from '../lib/useRaidWeek'
import { DateField } from './DateField'

interface Props {
  /** The raid to edit, or null for a new one. */
  raid: Raid | null
  /** The leaders' note on it, or empty. */
  note: string
  instances: RaidInstance[]
  /** Every character on the site. Any of them can lead. */
  characters: CharacterName[]
  players: PlayerName[]
  defaultDay: Day
  onClose: () => void
  /** The saved raid, its day and the note to keep with it, or null when it was cancelled. */
  onSaved: (saved: { id: string; day: Day; note: string } | null) => void
}

interface Values {
  instance: string
  team: string
  date: string
  time: string
  leader: string
  notes: string
  note: string
}

function initialValues(raid: Raid | null, note: string, instances: RaidInstance[], day: Day): Values {
  if (!raid) {
    return { instance: instances[0]?.name ?? '', team: 'Team A', date: dayKey(day), time: '20:00', leader: '', notes: '', note }
  }
  const p = localParts(new Date(raid.starts_at))
  return {
    instance: raid.instance,
    team: teamName(raid),
    date: dayKey(p),
    time: `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`,
    leader: raid.leader_character_id ?? '',
    notes: raid.notes,
    note,
  }
}

/** The zone for the date and time being picked, so daylight saving shows right. */
function zoneShown(date: string, time: string): string {
  const day = parseDayKey(date)
  const clock = /^(\d{1,2}):(\d{2})/.exec(time)
  return zoneLabel(day ? localTimeToDate(day, clock ? Number(clock[1]) : 20, clock ? Number(clock[2]) : 0) : new Date())
}

/** New raid and edit raid, in a dialog. Times are entered in the viewer's time. */
export function RaidEditor({ raid, note, instances, characters, players, defaultDay, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [confirmElement, confirm] = useConfirm()
  const [values, setValues] = useState(() => initialValues(raid, note, instances, defaultDay))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const set = (key: keyof Values) => (e: { target: { value: string } }) =>
    setValues((v) => ({ ...v, [key]: e.target.value }))

  async function save(event: FormEvent) {
    event.preventDefault()
    const day = parseDayKey(values.date)
    const time = /^(\d{1,2}):(\d{2})/.exec(values.time)
    const instance = instances.find((i) => i.name === values.instance)
    if (!day || !time) return setError('Pick a date and time.')
    if (!instance) return setError('Pick a raid.')
    const row = {
      instance: instance.name,
      size: instance.size,
      // Every raid needs a title, so one with no team gets the raid's name.
      title: values.team.trim() || instance.name,
      starts_at: localTimeToDate(day, Number(time[1]), Number(time[2])).toISOString(),
      leader_character_id: values.leader || null,
      notes: values.notes.trim(),
      // A raid of another size goes back to the usual mix of roles.
      ...(raid && raid.size !== instance.size ? { tanks: null, healers: null } : {}),
    }
    setSaving(true)
    const result = raid
      ? await supabase.from('raids').update(row).eq('id', raid.id).select('id').single()
      : await supabase.from('raids').insert(row).select('id').single()
    setSaving(false)
    if (result.error) return setError(result.error.message)
    const id = (result.data as { id: string } | null)?.id
    onSaved(id ? { id, day, note: values.note.trim() } : null)
  }

  async function remove() {
    if (!raid || !(await confirm(`Cancel ${raidName(raid)} and remove its signups?`, { confirm: 'Cancel raid', keep: 'Keep raid' })))
      return
    const { error: deleteError } = await supabase.from('raids').delete().eq('id', raid.id)
    if (deleteError) return setError(deleteError.message)
    onSaved(null)
  }

  return (
    <dialog ref={dialog} className="editor" onClose={onClose} aria-labelledby="raid-editor-title">
      {confirmElement}
      <form onSubmit={(e) => void save(e)}>
        <h2 id="raid-editor-title">{raid ? 'Edit raid' : 'New raid'}</h2>
        <label>
          Raid
          <select value={values.instance} onChange={set('instance')}>
            {instances.map((i) => (
              <option key={i.name} value={i.name}>
                {i.name} ({i.size})
              </option>
            ))}
          </select>
        </label>
        <label>
          Team
          <input value={values.team} onChange={set('team')} placeholder="Optional" list="team-names" maxLength={40} />
          <datalist id="team-names">
            <option value="Team A" />
            <option value="Team B" />
            <option value="Guild run" />
          </datalist>
        </label>
        <div className="row">
          <DateField label="Date" value={values.date} onChange={(date) => setValues((v) => ({ ...v, date }))} />
          <label>
            Local time, {zoneShown(values.date, values.time)}
            <input type="time" value={values.time} onChange={set('time')} step={900} required />
          </label>
        </div>
        <label>
          Raid leader
          <select value={values.leader} onChange={set('leader')}>
            <option value="">None yet</option>
            {leaderChoices(characters, players).map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}, {c.class}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label>
          Notes for everyone
          <textarea rows={2} value={values.notes} onChange={set('notes')} placeholder="Optional" maxLength={500} />
        </label>
        <label>
          Leader notes
          <input value={values.note} onChange={set('note')} placeholder="Optional" maxLength={200} />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <button type="submit" className="button" disabled={saving}>
            {raid ? 'Save' : 'Add raid'}
          </button>
          <button type="button" className="button quiet" onClick={() => dialog.current?.close()}>
            Close
          </button>
          {raid && (
            <button type="button" className="link-button" style={{ marginLeft: 'auto' }} onClick={() => void remove()}>
              Cancel raid
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
