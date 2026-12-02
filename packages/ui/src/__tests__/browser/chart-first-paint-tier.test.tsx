import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { attach, frames, getSlot } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

const DATA = [
	{ q: 'Q1', revenue: 10, costs: 6 },
	{ q: 'Q2', revenue: 30, costs: 12 },
	{ q: 'Q3', revenue: 24, costs: 18 },
]

/**
 * A chart at the default ratio, with a title and a legend. The ratio box less
 * the header and the legend row gives the plot height, so the chart is spark
 * below 313 px wide by its height, and below 160 px by its width.
 */
const chart = (
	<BarChart
		aria-label="Revenue"
		title="Revenue"
		data={DATA}
		series={[
			{ xKey: 'q', yKey: 'revenue', yName: 'Revenue' },
			{ xKey: 'q', yKey: 'costs', yName: 'Costs' },
		]}
	/>
)

/** Whether `el` draws a box. A part in a removed side has no box. */
function drawn(el: Element | null | undefined): boolean {
	return Boolean(el?.getClientRects().length)
}

/** The chrome that the chart in `container` draws, and the height of its plot. */
function drawnChrome(container: HTMLElement) {
	const figure = getSlot(container, 'chart-figure')

	const plot = getSlot(container, 'chart-plot')

	const header = [...figure.querySelectorAll('[data-slot="chart-header"]')].find(
		(el) => !plot.contains(el),
	)

	return {
		header: drawn(header),
		veil: drawn(plot.querySelector('[data-slot="chart-header"]')),
		legend: [...container.querySelectorAll('[data-slot="chart-legend-item"]')].some(drawn),
		plotHeight: Math.round(plot.getBoundingClientRect().height),
	}
}

/**
 * The server has no width, so it paints the chrome of the framed tier and of
 * the spark tier, and a container query on the width of the chart shows one.
 * The first paint therefore has the chrome that the measure resolves, and
 * hydration changes none of it.
 */
describe('chart first paint tier (real browser)', () => {
	it.each([
		{ width: 140, tier: 'spark' },
		{ width: 280, tier: 'spark' },
		// The two whole widths at the edge: the query and the measure take the same step.
		{ width: 312, tier: 'spark' },
		{ width: 313, tier: 'compact' },
		{ width: 330, tier: 'compact' },
		{ width: 640, tier: 'standard' },
	])(
		'paints the chrome of a $width px chart before and after hydration',
		async ({ width, tier }) => {
			const spark = tier === 'spark'

			const container = attach(serverMarkup(chart))

			container.style.width = `${width}px`

			const before = drawnChrome(container)

			expect(before).toMatchObject({ header: !spark, veil: spark, legend: !spark })

			const { onRecoverableError, consoleError } = hydrate(container, chart)

			// The measurement lands after hydration. Let the observer report.
			await frames()

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()

			expect(getSlot(container, 'chart')).toHaveAttribute('data-tier', tier)

			expect(drawnChrome(container)).toEqual(before)

			// The rule of the first paint stands down with the side that does not show.
			expect(getSlot(container, 'chart')).not.toHaveAttribute('data-spark-width')

			expect(container.querySelector('[data-spark-side]')).toBeNull()
		},
	)
})
