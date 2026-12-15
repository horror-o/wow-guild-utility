import { count } from '../lib/words'

/** "18 of 20", how many places placeholders hold, and what the team still needs. */
export function TeamCount({
  placed,
  size,
  placeholders,
  issues,
}: {
  placed: number
  size: number
  placeholders: number
  issues: string[]
}) {
  return (
    <div>
      <span className="raid-count">
        {placed} of {size}
      </span>
      {placeholders > 0 && <span className="meta">{count(placeholders, 'placeholder')}</span>}
      {issues.length > 0 && (
        <ul className="issues">
          {issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
