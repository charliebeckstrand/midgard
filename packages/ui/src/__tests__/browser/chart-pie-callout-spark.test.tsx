import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { PieChart } from '../../modules/chart/pie-chart'
import { allBySlot, bySlot, frames, present, renderUI, waitFor } from '../helpers'

/**
 * A callout-labeled pie reserves a wide horizontal band for its two label
 * columns; in a narrow box that band used to starve the pie to a zero radius, the
 * content frame collapsing to a sliver that drew nothing at all: an empty tile.
 * Where the callouts would drive the frame under the spark floor they now drop,
 * and a bare pie fills the box so it always draws its slices. The collapse
 * turned on computed layout jsdom can't resolve (no measurement, a zero width), so
 * this rides the real browser.
 */
describe('pie callout labels at the spark floor (real browser)', () => {
	beforeAll(() => page.viewport(1000, 700))

	const sources = [
		{ source: 'Search', visits: 4820 },
		{ source: 'Direct', visits: 2210 },
		{ source: 'Referral', visits: 1370 },
		{ source: 'Social', visits: 940 },
	]

	const pie = (width: number) => (
		<PieChart
			aria-label="Traffic by source"
			data={sources}
			series={[{ xKey: 'source', yKey: 'visits' }]}
			labels={{ callouts: true }}
			width={width}
		/>
	)

	it('draws the callouts where they fit', async () => {
		const { container } = renderUI(pie(512))

		await waitFor(() => expect(allBySlot(container, 'chart-slice')).toHaveLength(4))

		// Room enough for the label columns, so the callouts draw beside the slices.
		expect(allBySlot(container, 'chart-callout-label')).toHaveLength(4)
	})

	it('drops the callouts and still draws a bare, squared pie at the spark floor', async () => {
		const width = 150

		const { container } = renderUI(pie(width))

		// The pie draws its slices rather than collapsing to an empty frame.
		await waitFor(() => expect(allBySlot(container, 'chart-slice')).toHaveLength(4))

		// The starving callouts are gone.
		expect(allBySlot(container, 'chart-callout-label')).toHaveLength(0)

		// The plot box holds the whole drawing, and every slice is inside it.
		const svg = present<SVGSVGElement>(
			bySlot(container, 'chart-plot')?.querySelector('svg'),
			'the chart-plot svg',
		)

		const box = present(svg.parentElement, 'the plot box')

		expect(box).toContainBox(svg)

		for (const slice of allBySlot(container, 'chart-slice')) expect(box).toContainBox(slice)

		expect(bySlot(container, 'chart')).toHaveAttribute('data-tier', 'spark')
	})

	const countries = [
		'Germany',
		'France',
		'Italy',
		'Spain',
		'Poland',
		'Romania',
		'Netherlands',
		'Belgium',
		'Czechia',
		'Sweden',
		'Portugal',
		'Greece',
		'Hungary',
		'Austria',
		'Ireland',
	].map((country, index) => ({ country, share: 40 - index }))

	// At a root font size of 20 px, the gap beside the panel is 10 px, and a full
	// panel leaves the plot 158 px. A tier that read the width of the plot made it
	// spark, the spark tier dropped the panel, and the plot widened past the
	// line: a loop that React stopped with "Maximum update depth exceeded".
	it.for([480, 520, 568])(
		'keeps the side legend of a pie at %i px at a root font size of 20 px',
		async (width, { onTestFinished }) => {
			document.documentElement.style.fontSize = '20px'

			onTestFinished(() => {
				document.documentElement.style.fontSize = ''
			})

			const { container } = renderUI(
				<div style={{ width }}>
					<PieChart
						aria-label="Countries"
						data={countries}
						series={[{ xKey: 'country', yKey: 'share' }]}
						labels={{ callouts: true }}
						legend="right"
					/>
				</div>,
			)

			await waitFor(() => expect(allBySlot(container, 'chart-slice')).toHaveLength(15))

			// Two frames give a layout effect loop the time to run, and its error fails the test.
			await frames()

			expect(bySlot(container, 'chart')).not.toHaveAttribute('data-tier', 'spark')

			expect(allBySlot(container, 'chart-legend-item').length).toBeGreaterThan(0)
		},
	)
})
