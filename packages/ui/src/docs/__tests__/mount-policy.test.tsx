import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderUI } from '../../__tests__/helpers/render-ui.tsx'
import { setupUser } from '../../__tests__/helpers/setup-user.ts'
import MountPolicy from '../pages/primitives/mount-hold/mount-policy.tsx'

// The MountHold page shows that a policy keeps or resets the state of a
// panel that is not active. The page smoke test renders only the start
// policy, so each policy must show its result here.
describe('MountPolicy', () => {
	it.each([
		['always', 'Leave at the door'],
		['lazy', 'Leave at the door'],
		['active', ''],
	] as const)('under %s, gives the field %j after a return to the step', async (mount, value) => {
		const user = setupUser()

		renderUI(<MountPolicy mount={mount} />)

		await user.type(screen.getByLabelText('Delivery instructions'), 'Leave at the door')

		await user.click(screen.getByRole('tab', { name: 'Billing' }))

		await user.click(screen.getByRole('tab', { name: 'Shipping' }))

		expect(screen.getByLabelText('Delivery instructions')).toHaveValue(value)
	})

	it('under lazy, does not mount a step that the arrow keys pass', async () => {
		const user = setupUser()

		renderUI(<MountPolicy mount="lazy" />)

		// The text finds the step under each activation, so the test fails on
		// the mount and not on the role.
		await user.click(screen.getByText('Shipping'))

		await user.keyboard('{ArrowRight}{ArrowRight}{Enter}')

		expect(screen.getByLabelText('Gift message')).toBeInTheDocument()

		expect(screen.queryByLabelText('Company name')).toBeNull()
	})
})
