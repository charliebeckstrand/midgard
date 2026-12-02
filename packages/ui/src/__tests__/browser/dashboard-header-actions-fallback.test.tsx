import { describe, expect, it, vi } from 'vitest'
import { Dashboard, type DashboardLayoutItem, DashboardTile } from '../../modules/dashboard'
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
 * The header actions fallback hides when the widget puts its controls in the
 * slot. A widget that fails never does, so the card hides the fallback with a
 * rule of CSS. jsdom applies no Tailwind CSS, so this suite rides the real
 * browser.
 */
describe('dashboard header actions fallback (real browser)', () => {
	it('hides the fallback of a tile whose widget fails', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		renderUI(
			<Dashboard aria-label="Sales" layout={{ defaultValue: layout }}>
				<DashboardTile
					id="fine"
					title="Fine"
					headerActionsFallback={<button type="button">Fine menu</button>}
				>
					<p>Chart</p>
				</DashboardTile>

				<DashboardTile
					id="failed"
					title="Failed"
					headerActionsFallback={<button type="button">Failed menu</button>}
				>
					<Broken />
				</DashboardTile>
			</Dashboard>,
		)

		// A widget that puts no controls in the slot keeps the fallback.
		expect(screen.getByRole('button', { name: 'Fine menu' })).toBeVisible()

		expect(screen.getByRole('alert')).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Failed menu', hidden: true })).not.toBeVisible()
	})
})
