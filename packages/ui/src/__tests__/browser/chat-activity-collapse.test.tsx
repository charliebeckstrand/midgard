import { describe, expect, it } from 'vitest'
import { ChatActivity } from '../../modules/chat'
import { present, renderUI, screen, setupUser } from '../helpers'

/**
 * The rail beside the names of collapsed phases.
 *
 * With each phase collapsed, the rail went from the middle of the box of the
 * first name to the middle of the box of the last name. The room above a name
 * is in its box, so the rail started and stopped above the line of each name.
 * The test collapses each phase, and checks that the rail starts and stops on
 * the middle of the line of a name.
 *
 * Rides the real browser because the claim is a layout one: jsdom has no
 * layout.
 */
describe('the rail beside collapsed phases (real browser)', () => {
	it('starts and stops on the middle of the line of a name', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<ChatActivity
				events={['Build', 'Test', 'Ship'].map((phase) => ({
					id: phase,
					actor: 'Builder',
					text: `did the ${phase} step`,
					phase,
				}))}
			/>,
		)

		for (const name of ['Build (1)', 'Test (1)', 'Ship (1)'])
			await user.click(screen.getByRole('button', { name }))

		const names = Array.from(
			container.querySelectorAll<HTMLElement>('[data-slot="chat-activity-phase"]'),
		)

		expect(names).toHaveLength(3)

		const middle = (phase: HTMLElement) => {
			const box = present(phase.querySelector('button'), 'the name').getBoundingClientRect()

			return box.top + box.height / 2
		}

		// The lane of the main rail holds two segments: above and below the line.
		const split = (phase: HTMLElement) =>
			present(
				phase.querySelector<HTMLElement>('[aria-hidden] > span > span'),
				'the segment above the line',
			).getBoundingClientRect().bottom

		for (const phase of names) expect(split(phase)).toBeCloseTo(middle(phase), 0)
	})
})
