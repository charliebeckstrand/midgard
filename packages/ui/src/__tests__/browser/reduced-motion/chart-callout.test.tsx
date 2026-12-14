import { describe, expect, it } from 'vitest'
import { BarChart } from '../../../modules/chart/bar-chart'
import { getSlot, renderUI } from '../../helpers'
import { nextPaint } from '../../helpers/frames'

/**
 * The callout of an animated bar chart for a reader who asks for reduced motion:
 * it draws at rest, with no fade. The fine half is
 * `../../modules/chart-callout.test.tsx`.
 */
describe('chart callout under reduced motion (real Motion)', () => {
	it('draws at rest on mount', async () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Items completed"
				data={[
					{ member: 'Maya', completed: 19 },
					{ member: 'Priya', completed: 87 },
				]}
				series={[{ xKey: 'member', yKey: 'completed' }]}
				references={[{ category: 'Priya', label: '+12%', mark: 'callout' }]}
				width={360}
				animate
			/>,
		)

		await nextPaint()

		expect(getComputedStyle(getSlot(container, 'chart-callout')).opacity).toBe('1')
	})
})
