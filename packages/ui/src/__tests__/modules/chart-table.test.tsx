// @vitest-environment jsdom
// `hydrateServerRender` hydrates the server markup in a container on the body.
import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { LineChart } from '../../modules/chart/line-chart'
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

	it('leaves a date row header blank on the server and writes it after hydration', () => {
		// The date data of Node and of a browser can write different text for one
		// format, so the date text waits for hydration. The raw key is no fallback,
		// because `String` writes a `Date` in the runtime zone.
		const { html, container, onRecoverableError, consoleError } = hydrateServerRender(
			<LineChart
				aria-label="Visits by day"
				data={[
					{ day: new Date(2026, 5, 10), visits: 100 },
					{ day: new Date(2026, 5, 11), visits: 120 },
				]}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
				axes={{ x: { type: 'time' } }}
			/>,
		)

		expect(html).toContain('<th scope="row"></th><td>100</td>')

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(getSlot(container, 'chart-table').querySelector('tbody th')).toHaveTextContent(
			'Jun 10, 2026',
		)
	})

	it('leaves a row header of a plain date axis blank on the server and writes it after hydration', () => {
		// A plain axis whose every value is a date writes them as numeric dates,
		// and that text waits for hydration too.
		const { html, container, onRecoverableError, consoleError } = hydrateServerRender(
			<BarChart
				aria-label="Visits by day"
				data={[
					{ day: '2026-06-10', visits: 100 },
					{ day: '2026-06-11', visits: 120 },
				]}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
			/>,
		)

		expect(html).toContain('<th scope="row"></th><td>100</td>')

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(getSlot(container, 'chart-table').querySelector('tbody th')).toHaveTextContent('06/10')
	})
})
