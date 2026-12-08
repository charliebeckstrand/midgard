import { describe, expect, it, vi } from 'vitest'
import type { DashboardLayoutItem } from '../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../modules/dashboard'
import { renderUI, screen } from '../helpers'

const layout: DashboardLayoutItem[] = [
	{ id: 'fine', x: 0, y: 0, w: 12, h: 20 },
	{ id: 'failed', x: 12, y: 0, w: 12, h: 20 },
]

/** A widget that throws, so the tile shows its error state. */
function Broken(): never {
	throw new Error('broken')
}

/**
 * A widget that fails never gives its controls their state, so the card hides
 * the controls of the widget in the header row with a rule of CSS. jsdom applies no Tailwind CSS, so this suite rides the real
 * browser.
 */
describe('dashboard widget actions (real browser)', () => {
	it('hides the widget actions of a tile whose widget fails', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: layout }}>
				<DashboardTile
					id="fine"
					title="Fine"
					widgetActions={<button type="button">Fine menu</button>}
				>
					<p>Chart</p>
				</DashboardTile>

				<DashboardTile
					id="failed"
					title="Failed"
					widgetActions={<button type="button">Failed menu</button>}
				>
					<Broken />
				</DashboardTile>
			</Dashboard>,
		)

		// The controls of a widget that mounts stay.
		expect(screen.getByRole('button', { name: 'Fine menu' })).toBeVisible()

		expect(screen.getByRole('alert')).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Failed menu', hidden: true })).not.toBeVisible()
	})
})
