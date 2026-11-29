import { describe, expect, it } from 'vitest'
import { BarChart } from '../../../modules/chart'
import { bySlot, renderUI } from '../../helpers'
import { eachAuthorScheme } from '../helpers/forced-colors'

/**
 * The track of a bar chart under forced colors. There each bar fills with a hatched tile and has
 * no edge, so a hatched track behind a bar would hide where the bar ends. The track is chrome,
 * and the bars, the axis, and the data table carry each value, so the track does not show. The
 * jsdom half in `modules/bar-chart.test.tsx` holds where the track draws.
 */

const rows = [
	{ member: 'Maya', completed: 19 },
	{ member: 'Priya', completed: 87 },
]

describe('bar chart track under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('does not show the track', () => {
			const { container } = renderUI(
				<BarChart
					aria-label="Items completed"
					data={rows}
					series={[{ xKey: 'member', yKey: 'completed' }]}
					axes={{ y: { max: 100 } }}
					track
					width={360}
				/>,
			)

			const track = bySlot(container, 'chart-bar-track')

			expect(track).not.toBeNull()

			expect(getComputedStyle(track as Element).display).toBe('none')
		})
	})
})
