import type { Dispatch, SetStateAction } from 'react'
import type { Scene, Tour } from '../components/Walkthrough'
import type { Character, SignupAnswer, SignupWithCharacter } from './types'
import { PRACTICE_ID, find, practiceSignup, pressWord } from './walkthrough'

/** While the walkthrough plays, the player's own signup makes way for a practice one that is never saved. */
export type Practice = { signup: SignupWithCharacter | null } | null

/** The sign-up walkthrough: a white hand signs up for the raid for practice, then shows what each answer does. */
export function signupScenes({
  raidId,
  playerId,
  characters,
  picked,
  setPractice,
}: {
  raidId: string
  playerId: string
  /** The player's characters, and the one picked to sign up with. */
  characters: Character[]
  picked: Character
  setPractice: Dispatch<SetStateAction<Practice>>
}): Scene[] {
  const verb = pressWord()
  const change = (next: Partial<SignupWithCharacter>) =>
    setPractice((p) => (p?.signup ? { signup: { ...p.signup, ...next } } : p))
  const say = (value: SignupAnswer) => (t: Tour) =>
    t.click(find(`.signup-answers [data-value="${value}"]`), () =>
      // Saying no to a raid takes a place in the team back to the reserves, as it does for real.
      change(value === 'absent' ? { answer: value, placement: 'reserve' } : { answer: value }),
    )
  // Points along the practice line in the reserves, keeping clear of the name. When the
  // reserves are down past the map, as on phones, the line under the raid says it instead.
  const toReserves = async (t: Tour, part: '.roll-pos' | '.roll-status') => {
    await t.wait(600)
    const roll = find('.roll-panel').getBoundingClientRect()
    const card = find('.raid-card').getBoundingClientRect()
    if (roll.top < card.bottom) await t.move(find(`.reserve-line[data-key="${PRACTICE_ID}"] ${part}`))
    else await t.move(find('.signup-who > :first-child'), 1100, [0.35, 0.75])
  }

  const list: Scene[] = [
    {
      line: "Here's how to sign up for a raid. It's only practice, so nothing gets saved.",
      act: (t) => t.appear(find('.raid-card .raid-title')),
    },
    {
      line: `Each raid this week has a diamond below. ${verb} one to open that raid.`,
      act: (t) => t.move(find('.route-day.current .peg')),
    },
  ]
  if (characters.length > 1) {
    list.push({
      line: 'Pick the character you want to bring.',
      act: (t) => t.move(find('.signup select')),
    })
  }
  list.push({
    line: 'Sign up for each raid you want to come to. You start in the reserves.',
    act: async (t) => {
      await t.click(find('.signup-button'), () =>
        setPractice({ signup: practiceSignup(raidId, playerId, picked, new Date()) }),
      )
      await toReserves(t, '.roll-pos')
    },
  })
  list.push(
    {
      // Shown even with a full team, where the practice signup stands in as one more.
      line: 'When a leader picks the team, they move you onto the map.',
      act: async (t) => {
        change({ placement: 'team' })
        await t.wait(700)
        await t.move(find(`.table-spot[data-key="${PRACTICE_ID}"] .pin`))
      },
    },
    {
      line: 'Not sure yet? Say Maybe. You can change your answer any time.',
      act: say('maybe'),
    },
    {
      line: "Can't make it takes you off the map, and you keep your place in the reserves.",
      act: async (t) => {
        await say('absent')(t)
        await toReserves(t, '.roll-status')
      },
    },
    {
      line: 'Switch back to Coming and that place is still yours.',
      act: say('coming'),
    },
    {
      line: `${verb} ? any time to watch this again.`,
      act: (t) => t.move(find('.raid-card .help-button')),
    },
  )
  return list
}
