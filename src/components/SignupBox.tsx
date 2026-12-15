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

/**
 * Where a player signs up for a raid, on which character, and then says if
 * they are coming. Everyone signs up for each raid they mean to come to and
 * starts in the reserves until a leader brings them into the team.
 */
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

  const picker = characters.length > 1 && (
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
  )

  if (!mine) {
    return (
      <section className="signup" aria-label="Sign up">
        {picker}
        <button
          type="button"
          className="button signup-button"
          disabled={busy}
          onClick={() => props.onAnswer('coming', characterId)}
        >
          Sign up
        </button>
        <p className="signup-hint">You start in the reserves until a leader adds you to the team.</p>
      </section>
    )
  }

  const status =
    mine.answer === 'absent'
      ? "You can't make it"
      : mine.placement === 'team'
        ? 'You are in the team'
        : `Reserve ${props.reservePosition}`

  return (
    <section className="signup" aria-label="Your signup">
      <div className="signup-who" data-class={classKey(mine.character.class)}>
        <Token className={mine.character.class} size="medium" />
        <div>
          <strong>{mine.character.name}</strong>
          <div className="signup-status">{status}</div>
        </div>
      </div>
      {picker}
      <div className="segmented signup-answers" role="group" aria-label="Are you coming?">
        {ANSWERS.map((a) => (
          <button
            key={a.value}
            type="button"
            data-answer={a.value}
            aria-pressed={mine.answer === a.value}
            disabled={busy}
            onClick={() => props.onAnswer(a.value, characterId)}
          >
            {a.label}
          </button>
        ))}
      </div>
      <button type="button" className="link-button signup-withdraw" disabled={busy} onClick={props.onWithdraw}>
        Withdraw
      </button>
    </section>
  )
}
