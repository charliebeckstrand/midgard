import { describe, expect, it } from 'vitest'
import { DonutChart } from '../../../modules/chart/donut-chart'
import type { DashboardLayoutItem } from '../../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import { allBySlot, getSlot, renderUI, screen } from '../../helpers'

/**
 * In the re-pack of a narrow board, a tile with `fitContent` takes the height
 * of its content. A pie with a side legend in a tile under `@sm` puts the
 * legend under the pie, so the tile gets taller, and the pie keeps the full
 * width of the tile. The heights come from the grid of the board and from
 * container queries, which jsdom can't measure, so this rides the real browser.
 */

// A rounded length drifts from the exact length by less than this.
const PIXEL = 1.5

// Each tile is 12 of 24 columns, under its minimum width on a board 360 px
// wide. The re-pack then stacks the tiles, each at the full width.
const LAYOUT: DashboardLayoutItem[] = [
	{ id: 'mix', x: 0, y: 0, w: 12, h: 12 },
	{ id: 'other', x: 12, y: 0, w: 12, h: 12 },
]

const PRODUCTS = ['Tea', 'Coffee', 'Cocoa', 'Juice', 'Water'].map((product, index) => ({
	product,
	revenue: 20 + index * 5,
}))

describe('pie legend in a stacked dashboard tile (real browser)', () => {
	it('grows the tile for the legend under the pie', async () => {
		renderUI(
			<div style={{ width: 360 }}>
				<Dashboard aria-label="Board" layout={{ value: LAYOUT }}>
					<DashboardTile id="mix" title="Product mix" minWidth={250} ratio={16 / 9} fitContent>
						<DonutChart
							aria-label="Revenue by product"
							data={PRODUCTS}
							series={[{ xKey: 'product', yKey: 'revenue' }]}
							legend="right"
							contextMenu={false}
						/>
					</DashboardTile>
					<DashboardTile id="other" title="Other" minWidth={250}>
						Other
					</DashboardTile>
				</Dashboard>
			</div>,
		)

		const tile = screen.getByRole('group', { name: 'Product mix' })

		const content = getSlot(tile, 'dashboard-tile-content')

		const plot = getSlot(content, 'chart-plot')

		const panel = getSlot(content, 'chart-legend-panel')

		// The re-pack stacks the tiles.
		await expect
			.poll(() => screen.getByRole('group', { name: 'Other' }).getBoundingClientRect().top)
			.toBeGreaterThanOrEqual(tile.getBoundingClientRect().bottom - PIXEL)

		await expect.poll(() => allBySlot(panel, 'chart-legend-item').length).toBeGreaterThan(0)

		// The pie is a square of the full width of the content box, and the legend
		// sits under it.
		const box = plot.getBoundingClientRect()

		expect(box.width).toBeNear(content.clientWidth, PIXEL)

		expect(box.height).toBeNear(box.width, PIXEL)

		expect(panel.getBoundingClientRect().top).toBeGreaterThanOrEqual(box.bottom - PIXEL)

		// The tile is taller than its ratio, and holds the legend with no scroll.
		expect(tile.getBoundingClientRect().height).toBeGreaterThan(
			tile.getBoundingClientRect().width * (9 / 16),
		)

		expect(content.scrollHeight).toBeLessThanOrEqual(content.clientHeight + PIXEL)

		expect(content).toContainBox(panel, { tolerance: PIXEL })
	})
})
