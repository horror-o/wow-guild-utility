/**
 * When characters last raided. A character drops off the roster 6 weeks
 * after its last raid signup, or 16 weeks for raiders and up, and is deleted
 * 6 months after that. For members, saving their availability counts too. The database works out the dates.
 */
export interface Activity {
  lastActive: Date
  hiddenFrom: Date
  deleteFrom: Date
}

export interface ActivityRow {
  character_id: string
  last_active: string
  hidden_from: string
  delete_from: string
}

export function activityById(rows: ActivityRow[]): Map<string, Activity> {
  return new Map(
    rows.map((r) => [
      r.character_id,
      { lastActive: new Date(r.last_active), hiddenFrom: new Date(r.hidden_from), deleteFrom: new Date(r.delete_from) },
    ]),
  )
}

/** Characters off the roster at `now`. One with no record yet counts as active. */
export function hiddenIds(activity: Map<string, Activity>, now: Date): Set<string> {
  return new Set([...activity].filter(([, a]) => a.hiddenFrom.getTime() <= now.getTime()).map(([id]) => id))
}
