import { beforeEach, describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { act, getSlot, mockDomGeometry } from '../helpers'
import { hydrateServerRender } from '../helpers/hydrate'
import { type ResizeObserverStub, stubResizeObserver } from '../helpers/stub-resize-observer'

/**
 * The end of the prepaint of a chart that the server drew. The first width of
 * the box ends the prepaint for the mount. A box that later goes back to no
 * width, such as a hidden panel, does not lay out the prepaint again, because
 * its step search reads the layout at many widths.
 */

const DATA = [
	{ x: 'Q1', y: 40 },
	{ x: 'Q2', y: 80 },
	{ x: 'Q3', y: 65 },
]

const CHART = (
	<BarChart
		aria-label="Values by quarter"
		data={DATA}
		series={[{ xKey: 'x', yKey: 'y', yName: 'Value' }]}
	/>
)

describe('chart prepaint after the measure', () => {
	let observers: ResizeObserverStub[]

	beforeEach(() => {
		observers = stubResizeObserver()
	})

	/** Reports a width of the plot to the chart through each captured observer. */
	function resizeTo(container: HTMLElement, width: number) {
		mockDomGeometry(getSlot(container, 'chart-plot'), { clientWidth: width, clientHeight: 0 })

		act(() => {
			for (const observer of observers) {
				observer.callback([], observer as unknown as ResizeObserver)
			}
		})
	}

	it('lays out no prepaint when a measured box goes back to no width', () => {
		const { container } = hydrateServerRender(CHART)

		const plot = getSlot(container, 'chart-plot')

		expect(plot.querySelector('[data-slot=chart-prepaint]')).not.toBeNull()

		resizeTo(container, 640)

		expect(plot.querySelector('[data-slot=chart-prepaint]')).toBeNull()

		// A hidden panel reports no width.
		resizeTo(container, 0)

		expect(plot.querySelector('[data-slot=chart-prepaint]')).toBeNull()
	})
})
