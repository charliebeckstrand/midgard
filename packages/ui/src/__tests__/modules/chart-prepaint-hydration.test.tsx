import { describe, expect, it, vi } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { ServerPrepaint } from '../../modules/chart/engine/chart-prepaint/prepaint'
import { HeatmapChart } from '../../modules/chart/heatmap-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { act, allBySlot } from '../helpers'
import { attach } from '../helpers/attach'
import { hydrate, hydrateServerRender, serverMarkup } from '../helpers/hydrate'

/**
 * The hydration of a chart that the server drew. The step search of a prepaint
 * reads the layout at many widths, and the measure removes the prepaint. Thus
 * the hydration keeps the prepaint of the server and does not build it again.
 */

const DATA = [
	{ x: 1, y: 40 },
	{ x: 2, y: 80 },
	{ x: 3, y: 65 },
]

/** A chart of each prepaint that holds its layers for the mount. */
const CHARTS = {
	bar: (
		<BarChart
			aria-label="Values by quarter"
			data={DATA}
			series={[{ xKey: 'x', yKey: 'y', yName: 'Value' }]}
		/>
	),
	scatter: (
		<ScatterChart
			aria-label="Values by count"
			data={DATA}
			series={[{ xKey: 'x', yKey: 'y', yName: 'Value' }]}
		/>
	),
	heatmap: (
		<HeatmapChart
			aria-label="Load by day"
			data={DATA}
			series={[{ xKey: 'x', yKey: 'y', colorKey: 'y', colorRange: ['#dbeafe', '#1d4ed8'] }]}
		/>
	),
}

describe('chart prepaint at hydration', () => {
	it.for(Object.entries(CHARTS).map(([name, chart]) => ({ name, chart })))(
		'keeps the $name prepaint of the server',
		({ chart }) => {
			const container = attach(serverMarkup(chart))

			const prepaints = allBySlot(container, 'chart-prepaint')

			expect(prepaints).not.toEqual([])

			// A mark that a build on the client would not draw. React reports the
			// mismatch and draws the chart again if it builds the prepaint.
			for (const prepaint of prepaints) prepaint.prepend('server')

			const { onRecoverableError, consoleError } = hydrate(container, chart)

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()

			expect(allBySlot(container, 'chart-prepaint')).toEqual(prepaints)

			for (const prepaint of prepaints) expect(prepaint).toHaveTextContent(/^server/)
		},
	)

	it('does not build the prepaint after the server', () => {
		const build = vi.fn(() => <p>Drawing</p>)

		const element = <ServerPrepaint build={build} />

		const { container, html, root } = hydrateServerRender(element)

		expect(build).toHaveBeenCalledOnce()

		act(() => root.render(<ServerPrepaint build={build} />))

		expect(build).toHaveBeenCalledOnce()

		expect(container.innerHTML).toBe(html)
	})

	it('builds the markup of the server when the document does not hold it', () => {
		const build = vi.fn(() => <p>Drawing</p>)

		const container = serverMarkup(<ServerPrepaint build={build} />)

		const html = container.innerHTML

		const { onRecoverableError } = hydrate(container, <ServerPrepaint build={build} />)

		expect(build).toHaveBeenCalledTimes(2)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(container.innerHTML).toBe(html)
	})
})
