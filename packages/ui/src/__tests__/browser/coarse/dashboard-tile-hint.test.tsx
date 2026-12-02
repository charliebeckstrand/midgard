import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import { renderUI, screen } from '../../helpers'

/**
 * A touch screen has no hover, so a tap on the hint button of a dashboard tile
 * opens its tooltip, and a second tap closes it. The page has a touch screen.
 * `floating-ui/dashboard-tile-hint.test.tsx` holds the hover of a fine pointer.
 */
describe('dashboard tile hint on a coarse pointer (real browser)', () => {
	const HINT = 'Tap a bar to filter the other tiles'

	it('opens the hint on a tap, and closes it on a second tap', async () => {
		renderUI(
			<div style={{ width: 390 }}>
				<Dashboard aria-label="Board">
					<DashboardTile id="revenue" title="Revenue" hint={HINT}>
						<p>Chart</p>
					</DashboardTile>
				</Dashboard>
			</div>,
		)

		const button = screen.getByRole('button', { name: 'About Revenue' })

		await userEvent.click(button)

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(HINT)

		await userEvent.click(button)

		await expect.poll(() => screen.queryByRole('tooltip')).toBeNull()
	})
})
