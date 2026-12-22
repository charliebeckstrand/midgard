import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { chartFrameSizing } from '../../modules/chart/engine/chart-frame/sizing'
import { CHART_LEGEND_ROW_HEIGHT } from '../../modules/chart/engine/chart-tier'
import type { LegendRowsAt } from '../../modules/chart/engine/use-chart-frame-sizing'
import { framePolicy, useChartFrameSizing } from '../../modules/chart/engine/use-chart-frame-sizing'

/**
 * The box that a chart takes at a width before the measure. The server render
 * and the hydration render lay out the prepaint in it, so it must be the box
 * that the measure gives.
 */

const WIDTH = 600

/** The box of a chart with a stacked legend, at `WIDTH`, before the measure. */
function boxBefore(height: number | undefined, legendRows: LegendRowsAt) {
	const { result } = renderHook(() =>
		useChartFrameSizing({
			width: undefined,
			sizing: chartFrameSizing(height, 2),
			legend: 'bottom',
			entries: 6,
			switchedOff: false,
		}),
	)

	const { frameAt } = result.current

	if (!frameAt) throw new Error('expected a frame that no measure has sized')

	return frameAt(legendRows)(WIDTH)
}

describe('the box of a chart before the measure', () => {
	it('takes the policy of the measured figure, less each row of the legend', () => {
		const one = boxBefore(undefined, () => 1)

		const two = boxBefore(undefined, () => 2)

		expect(two.height).toBe(one.height - CHART_LEGEND_ROW_HEIGHT)

		const measured = framePolicy({
			sizing: { mode: 'aspect-fill', ratio: 2 },
			aspect: 2,
			chrome: { headerLines: 0, legend: true },
			beside: false,
			box: {
				width: WIDTH,
				height: two.height,
				natural: two.height,
				containerWidth: WIDTH,
				containerHeight: WIDTH / 2,
			},
			fixedWidth: undefined,
		})

		expect(two.policy).toEqual(measured)
	})

	it('keeps a fixed height with more rows of legend, which sit under the plot', () => {
		expect(boxBefore(260, () => 2).height).toBe(260)
	})
})
