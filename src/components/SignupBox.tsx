import { Link } from 'react-router-dom'
import { classKey } from '../lib/icons'
import { ANSWERS } from '../lib/raids'
import type { Character, SignupAnswer, SignupWithCharacter } from '../lib/types'
import { Segmented } from './Segmented'
import { Token } from './Token'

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
            {c.name}
          </option>
        ))}
      </select>
    </label>
  )

  if (!mine) {
    return (
      <section className="signup" aria-label="Sign up">
        <div className="signup-start">
          {picker}
          <button
            type="button"
            className="button signup-button"
            disabled={busy}
            onClick={() => props.onAnswer('coming', characterId)}
          >
            Sign up
          </button>
        </div>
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
          {picker || <strong>{mine.character.name}</strong>}
          <div className="signup-status">
            {status}
            <button type="button" className="link-button" disabled={busy} onClick={props.onWithdraw}>
              Withdraw
            </button>
          </div>
        </div>
      </div>
      <Segmented
        className="signup-answers"
        label="Are you coming?"
        options={ANSWERS}
        value={mine.answer}
        busy={busy}
        onChange={(answer) => props.onAnswer(answer, characterId)}
      />
    </section>
  )
}
