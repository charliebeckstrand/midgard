import { describe, expect, it } from 'vitest'
import { BarChart } from '../../../modules/chart'
import { getSlot, renderUI } from '../../helpers'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The value label inside a bar under forced colors. The bar fills there with a
 * hatched tile on `Canvas`, so the label fills in `CanvasText` with a halo in
 * `Canvas`. The fine half is `../../modules/bar-chart.test.tsx`.
 */

describe('bar value label under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('fills the label in CanvasText with a Canvas halo', () => {
			const { container } = renderUI(
				<BarChart
					aria-label="Items completed"
					data={[
						{ member: 'Maya', completed: 40 },
						{ member: 'Priya', completed: 87 },
					]}
					series={[{ xKey: 'member', yKey: 'completed' }]}
					labels={{ values: true }}
					thick
					width={360}
				/>,
			)

			const label = getComputedStyle(getSlot(container, 'chart-bar-label'))

			expect(label.fill).toBe(systemColor('CanvasText'))

			expect(label.stroke).toBe(systemColor('Canvas'))
		})
	})
})
