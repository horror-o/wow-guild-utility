import { useEffect, useState, type FormEvent } from 'react'
import { raidName } from '../lib/raids'
import { supabase } from '../lib/supabase'
import { RAID_LENGTH_MS, formatShortTime, localToday, monthName, weekdayName } from '../lib/time'
import type { Raid, RaidPlan } from '../lib/types'

/** A raid in a short list: "Sat 12 Dec, Barrow Deeps (Team B), 8 pm". */
function raidOption(raid: Pick<Raid, 'instance' | 'title' | 'starts_at'>): string {
  const start = new Date(raid.starts_at)
  const day = localToday(start)
  return `${weekdayName(day).slice(0, 3)} ${day.d} ${monthName(day.m).slice(0, 3)}, ${raidName(raid)}, ${formatShortTime(start)}`
}

/** Pick an upcoming raid of the plan's size and make its team match the plan. */
export function UseForRaid({ plan, busy, onUse }: { plan: RaidPlan; busy: boolean; onUse: (raid: Raid) => void }) {
  const [open, setOpen] = useState(false)
  const [raids, setRaids] = useState<Raid[] | null>(null)
  const [picked, setPicked] = useState('')

  useEffect(() => {
    if (!open) return
    void supabase
      .from('raids')
      .select('*')
      .eq('size', plan.size)
      .gte('starts_at', new Date(Date.now() - RAID_LENGTH_MS).toISOString())
      .order('starts_at')
      .limit(20)
      .then(({ data }) => setRaids((data ?? []) as Raid[]))
  }, [open, plan.size])

  if (!open) {
    return (
      <button type="button" className="button small" style={{ alignSelf: 'flex-start' }} disabled={busy} onClick={() => setOpen(true)}>
        Use for a raid
      </button>
    )
  }
  const raid = raids?.find((r) => r.id === picked) ?? raids?.[0]
  return (
    <div className="plan-use">
      {raids === null ? null : raids.length === 0 ? (
        <p className="hint">No {plan.size} player raids coming up.</p>
      ) : (
        <>
          <label>
            Raid
            <select value={raid?.id ?? ''} onChange={(e) => setPicked(e.target.value)}>
              {raids.map((r) => (
                <option key={r.id} value={r.id}>
                  {raidOption(r)}
                </option>
              ))}
            </select>
          </label>
          <p className="hint">This plan replaces the raid's team.</p>
        </>
      )}
      <div className="plan-tools">
        {raid && (
          <button type="button" className="button small" disabled={busy} onClick={() => onUse(raid)}>
            Use plan
          </button>
        )}
        <button type="button" className="link-button" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </div>
  )
}

/** The plan's name, editable in place of its heading. */
export function RenameForm({
  name,
  busy,
  onSave,
  onCancel,
}: {
  name: string
  busy: boolean
  onSave: (name: string) => void
  onCancel: () => void
}) {
  const [value, setValue] = useState(name)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = value.trim()
    if (trimmed) onSave(trimmed)
  }
  return (
    <form className="plan-rename" onSubmit={submit}>
      <label className="visually-hidden" htmlFor="plan-name">
        Plan name
      </label>
      <input
        id="plan-name"
        value={value}
        maxLength={40}
        autoFocus
        onFocus={(e) => e.target.select()}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      />
      <div className="plan-tools">
        <button type="submit" className="button small" disabled={busy || !value.trim()}>
          Save
        </button>
        <button type="button" className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

/** Free text for the plan, saved when the box loses focus. */
export function PlanNotes({ notes, onSave }: { notes: string; onSave: (notes: string) => void }) {
  const [value, setValue] = useState(notes)
  return (
    <section aria-labelledby="plan-notes-title">
      <label id="plan-notes-title" className="section-label" htmlFor="plan-notes">
        Notes
      </label>
      <textarea
        id="plan-notes"
        className="plan-notes"
        rows={6}
        maxLength={2000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value !== notes && onSave(value)}
      />
    </section>
  )
}
