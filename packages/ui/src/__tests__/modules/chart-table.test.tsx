import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { hydrateServerRender } from '../helpers/hydrate'
import { getSlot } from '../helpers/slot-queries'

/**
 * The hidden data table of a chart in the server markup and in hydration.
 *
 * A chart that mounts in the browser defers its table to a later pass. The
 * server render has no later pass, so the server markup must hold every row,
 * and the hydration render must match it.
 */
const DATA = [
	{ q: 'Q1', revenue: 10, costs: 6 },
	{ q: 'Q2', revenue: 30, costs: 12 },
	{ q: 'Q3', revenue: 24, costs: 18 },
]

const chart = (
	<BarChart
		aria-label="Revenue"
		data={DATA}
		series={[
			{ xKey: 'q', yKey: 'revenue', yName: 'Revenue' },
			{ xKey: 'q', yKey: 'costs', yName: 'Costs' },
		]}
	/>
)

describe('chart data table server markup', () => {
	it('writes a row for each datum on the server and hydrates it as written', () => {
		const { html, container, onRecoverableError, consoleError } = hydrateServerRender(chart)

		expect(html).toContain('data-slot="chart-table"')

		expect(html).toContain('<th scope="row">Q3</th><td>24</td><td>18</td>')

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(getSlot(container, 'chart-table').querySelectorAll('tbody tr')).toHaveLength(DATA.length)
	})
})
