// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { User } from 'auth'
import { describe, expect, it } from 'vitest'
import { UserMenu } from '../../components/user-menu'

const user = { email: 'me@example.com', name: null, is_verified: true } as User

/** Renders the menu button, and clicks it with `detail` as the click count. */
async function press(detail: number): Promise<HTMLElement> {
	render(<UserMenu user={user} onAdd={() => {}} onAddTrip={() => {}} />)

	fireEvent.click(screen.getByRole('button', { name: 'User menu' }), { detail })

	// jsdom has no layout, so the panel stays hidden until it is placed.
	return screen.findByRole('menu', { hidden: true })
}

/**
 * The menu mounts open after the press on its button, so it cannot see the
 * press. A key press opens it on its first row, and a pointer press opens it
 * with the focus on the panel, as the menu does for its own trigger.
 */
describe('UserMenu', () => {
	it('opens on the first row after a key press', async () => {
		await press(0)

		// The first row is Add place.
		const [add] = await screen.findAllByRole('menuitem', { hidden: true })

		expect(add).toHaveTextContent('Add place')

		await waitFor(() => expect(add).toHaveFocus())
	})

	it('opens with the focus on the panel after a pointer press', async () => {
		const menu = await press(1)

		await waitFor(() => expect(menu).toHaveFocus())
	})
})
