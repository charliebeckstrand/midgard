import { describe, expect, it } from 'vitest'
import { BarChart } from '../../../modules/chart'
import { bySlot, renderUI } from '../../helpers'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The cell track of cell bars under forced colors. The hatched track of plain bars does not
 * show there, because it hides where a hatched bar ends. A cell is a shape of its own, so the
 * cell track stays, with the ground and a `GrayText` edge. The jsdom half in `modules/bar-chart.test.tsx`
 * holds where the cells draw.
 */

const rows = [
	{ member: 'Maya', completed: 19 },
	{ member: 'Priya', completed: 87 },
]

describe('bar chart cells under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('shows each cell of the track with the ground and a GrayText edge', () => {
			const { container } = renderUI(
				<BarChart
					aria-label="Items completed"
					data={rows}
					series={[{ xKey: 'member', yKey: 'completed' }]}
					axes={{ y: { max: 100 } }}
					cells
					track
					width={360}
				/>,
			)

			const track = bySlot(container, 'chart-bar-track')

			expect(track).not.toBeNull()

			expect(getComputedStyle(track as Element).display).not.toBe('none')

			const cells = getComputedStyle(track?.querySelector('path') as Element)

			expect(cells.fill).toBe(systemColor('Canvas'))

			expect(cells.stroke).toBe(systemColor('GrayText'))
		})
	})
})
