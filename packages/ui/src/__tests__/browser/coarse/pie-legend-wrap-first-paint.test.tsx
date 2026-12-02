import { describe, expect, it } from 'vitest'
import { DonutChart } from '../../../modules/chart/donut-chart'
import { allBySlot, getSlot, waitFor } from '../../helpers'
import { attach } from '../../helpers/attach'
import { PIXEL } from '../../helpers/geometry/tolerance'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/**
 * On a coarse pointer, the rows of a legend have a gap between them. Below
 * `@sm`, the server markup of a pie clips its wrapped legend to two rows and
 * that gap, so the cut of the fit does not make the chart shorter.
 */
describe('pie legend wrap first paint (coarse pointer)', () => {
	const SOURCES = ['Search', 'Direct', 'Referral', 'Social', 'Email', 'Partners', 'Ads'].map(
		(source, index) => ({ source, visits: 10 + index }),
	)

	it('paints the wrapped row at the height that the fit keeps', async () => {
		const chart = (
			<div style={{ width: 300 }}>
				<DonutChart
					aria-label="Traffic by source"
					data={SOURCES}
					series={[{ xKey: 'source', yKey: 'visits' }]}
					legend="right"
				/>
			</div>
		)

		const container = attach(serverMarkup(chart))

		const legend = getSlot(container, 'chart-legend')

		const before = legend.getBoundingClientRect()

		expect(allBySlot(legend, 'chart-legend-item')).toHaveLength(SOURCES.length)

		hydrate(container, chart)

		await waitFor(() => getSlot(container, 'chart-legend-more'))

		expect(getSlot(container, 'chart-legend')).toMatchBox(before, { tolerance: PIXEL })
	})
})
