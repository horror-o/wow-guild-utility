import { Link } from 'react-router-dom'
import { classKey } from '../lib/icons'
import type { Character, SignupAnswer, SignupWithCharacter } from '../lib/types'
import { Token } from './Token'

const ANSWERS: { value: SignupAnswer; label: string }[] = [
  { value: 'coming', label: 'Coming' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'absent', label: "Can't make it" },
]

interface Props {
  signedIn: boolean
  /** Raiders are signed up for every raid and say when they can't make it, so they don't withdraw. */
  raider: boolean
  onSignIn: () => void
  characters: Character[]
  mine: SignupWithCharacter | undefined
  reservePosition: number
  busy: boolean
  onAnswer: (answer: SignupAnswer, characterId: string) => void
  onCharacter: (characterId: string) => void
  onWithdraw: () => void
  selectedCharacter: string
  onSelectCharacter: (id: string) => void
}

/** Where a member says if they are coming, and on which character. */
export function SignupBox(props: Props) {
  const { signedIn, characters, mine, busy } = props

  if (!signedIn) {
    return (
      <button type="button" className="button quiet" onClick={props.onSignIn}>
        Sign in to sign up
      </button>
    )
  }
  if (characters.length === 0) {
    return (
      <p>
        <Link to="/me">Add a character</Link> to sign up.
      </p>
    )
  }

  const characterId = mine?.character_id ?? props.selectedCharacter
  const status = !mine
    ? null
    : mine.answer === 'absent'
      ? "You can't make it"
      : mine.placement === 'team'
        ? 'You are in the team'
        : `Reserve ${props.reservePosition}`

  return (
    <section className="signup" aria-label="Your signup">
      {mine ? (
        <div className="signup-who" data-class={classKey(mine.character.class)}>
          <Token className={mine.character.class} size="medium" />
          <div>
            <strong>{mine.character.name}</strong>
            <div className="signup-status">{status}</div>
          </div>
        </div>
      ) : null}
      {characters.length > 1 && (
        <label>
          <span className="visually-hidden">Character</span>
          <select
            value={characterId}
            disabled={busy}
            onChange={(e) => (mine ? props.onCharacter(e.target.value) : props.onSelectCharacter(e.target.value))}
          >
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}, {c.class}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="segmented" role="group" aria-label="Are you coming?">
        {ANSWERS.map((a) => (
          <button
            key={a.value}
            type="button"
            aria-pressed={mine?.answer === a.value}
            disabled={busy}
            onClick={() => props.onAnswer(a.value, characterId)}
          >
            {a.label}
          </button>
        ))}
      </div>
      {mine && !props.raider && (
        <button type="button" className="link-button" style={{ alignSelf: 'flex-start' }} onClick={props.onWithdraw}>
          Withdraw
        </button>
      )}
    </section>
  )
}
