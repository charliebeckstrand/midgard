import { describe, expect, it } from 'vitest'
import { BarChart } from '../../../modules/chart'
import { fireEvent, getSlot, renderUI, screen, within } from '../../helpers'
import { gone } from '../helpers/exit'

/**
 * A chart keeps its dialogs mounted while they are closed, so the panel plays
 * its exit after the close. A dialog that mounts only while it is open goes from
 * the page at once. jsdom runs no animation, so this runs in the browser. The
 * check comes in the same task as the click, so it runs inside the exit.
 */
describe('the dialogs of a chart, on the close (real browser)', () => {
	it.for(['Fullscreen', 'View data'])('plays the exit of the %s dialog', async (action) => {
		const { container } = renderUI(
			<div style={{ width: 480 }}>
				<BarChart
					aria-label="Revenue by quarter"
					data={[{ quarter: 'Q1', revenue: 10 }]}
					series={[{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }]}
				/>
			</div>,
		)

		fireEvent.contextMenu(getSlot(container, 'chart'))

		fireEvent.click(await screen.findByRole('menuitem', { name: action }))

		const dialog = await screen.findByRole('dialog', { name: 'Revenue by quarter' })

		fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))

		expect(dialog).toBeInTheDocument()

		await gone(dialog)
	})
})
