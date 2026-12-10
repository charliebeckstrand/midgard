import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { CHART_LEGEND_ROW_HEIGHT } from '../../modules/chart/engine/chart-tier'
import { PieChart } from '../../modules/chart/pie-chart'
import { SeatChart } from '../../modules/chart/seat-chart'
import { attach, frames, getSlot } from '../helpers'
import { legendPlaces, plotFitHeights, sideLegendPlaces } from '../helpers/chart-legend'
import { hydrate, serverMarkup } from '../helpers/hydrate'

const DATA = [
	{ q: 'Q1', revenue: 10, costs: 6 },
	{ q: 'Q2', revenue: 30, costs: 12 },
	{ q: 'Q3', revenue: 24, costs: 18 },
]

/** The regions of a chart with a legend that wraps past two rows at each width of the cases. */
const REGIONS = [
	'North America',
	'South America',
	'Western Europe',
	'Eastern Europe',
	'Middle East',
	'North Africa',
	'Southern Africa',
	'Central Asia',
	'South Asia',
	'East Asia',
	'Oceania',
	'Antarctica',
]

const REGION_DATA = DATA.map(({ q }, row) =>
	Object.fromEntries([['q', q], ...REGIONS.map((name, index) => [name, row + index])]),
)

/** A seat chart whose legend wraps under 384 px, as on the docs page. */
const SEATS = (
	<SeatChart
		aria-label="House seats"
		groups={[
			{ seats: 214, color: 'blue', label: 'Democrats' },
			{ seats: 18, color: 'zinc', label: 'Not called', hollow: true },
			{ seats: 203, color: 'red', label: 'Republicans' },
		]}
	/>
)

/**
 * A pie whose side legend lists each of the {@link REGIONS} with its share.
 * Below `@sm`, the legend is a row under the pie, and one name is longer than
 * the cap of a name there.
 */
const REGION_PIE = (
	<PieChart
		aria-label="Regions"
		data={REGIONS.map((name, index) => ({
			region: index === 0 ? 'North America and the Caribbean' : name,
			share: 40 - index,
		}))}
		series={[{ xKey: 'region', yKey: 'share' }]}
		legend="right"
	/>
)

/** A chart whose legend lists each of the {@link REGIONS}. */
function regionChart(aspectRatio?: '4/1' | false) {
	return (
		<BarChart
			aria-label="Regions"
			data={REGION_DATA}
			series={REGIONS.map((name) => ({ xKey: 'q', yKey: name }))}
			aspectRatio={aspectRatio}
			className={aspectRatio === false ? 'h-80' : undefined}
		/>
	)
}

/**
 * A chart at the default ratio, with a title and a legend. The ratio box less
 * the header and the legend row gives the plot height, so the chart is spark
 * below 313 px wide by its height, and below 160 px by its width. The tier
 * reads the box at the floor of the width on the ladder, so the spark edge
 * moves up to the next step, 320 px.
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
		// Spark by its height at the floor of the width (288 px).
		{ width: 313, tier: 'spark' },
		// The two whole widths at the edge: the query and the measure take the same step.
		{ width: 319, tier: 'spark' },
		{ width: 320, tier: 'compact' },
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

			// The measure removes the side that does not show, and the style goes with it.
			expect(container.querySelector('[data-spark-side]')).toBeNull()

			expect(container.querySelector('style')).toBeNull()
		},
	)
})

/** The height of the stacked legend in `container`, and of its plot. */
function bandHeights(container: HTMLElement) {
	return {
		legend: getSlot(container, 'chart-legend').getBoundingClientRect().height,
		plot: getSlot(container, 'chart-plot').getBoundingClientRect().height,
	}
}

/**
 * The server has no width, so the tier cannot give the rows of a stacked
 * legend. Until the first fit, a container query clips the legend to the rows
 * that the tier gives the width of the chart. The fit then folds the entries
 * past those rows into the `+N` chip, and neither the legend nor the plot
 * changes its height.
 */
describe('chart first paint legend rows (real browser)', () => {
	it.each([
		// Narrower than the compact width: one row.
		{ name: 'narrow', chart: regionChart(), width: 320, rows: 1 },
		// The ratio gives a plot too short for a second row.
		{ name: 'short', chart: regionChart(), width: 400, rows: 1 },
		{ name: 'wide', chart: regionChart(), width: 640, rows: 2 },
		{ name: 'flat', chart: regionChart('4/1'), width: 640, rows: 1 },
		// A free-form frame takes its rows from the width alone. The two whole
		// widths at the step: the query and the measure take the same step.
		{ name: 'free-form narrow', chart: regionChart(false), width: 383, rows: 1 },
		{ name: 'free-form', chart: regionChart(false), width: 384, rows: 2 },
	])(
		'paints $rows legend rows of the $name chart at $width px before and after hydration',
		async ({ chart, width, rows }) => {
			const container = attach(serverMarkup(chart))

			container.style.width = `${width}px`

			const before = bandHeights(container)

			const { onRecoverableError, consoleError } = hydrate(container, chart)

			await frames()

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()

			// The fit folds the entries past the rows into the chip.
			expect(getSlot(container, 'chart-legend-more')).toBeVisible()

			const after = bandHeights(container)

			expect(after.legend).toBeNear(rows * CHART_LEGEND_ROW_HEIGHT, 1)

			expect(before.legend).toBeNear(after.legend, 0.5)

			expect(before.plot).toBeNear(after.plot, 0.5)
		},
	)
})

/**
 * The server paint cuts a stacked legend where the fit cuts it. The table of
 * text widths gives the width of each switch, and a container query shows
 * the switches that fit the rows at the width of the chart, and the `+N` chip.
 * The row of the side legend of a pie below `@sm` is cut alike, with the
 * width of each share. Hydration then moves no switch.
 */
describe('chart first paint legend cut (real browser)', () => {
	it.for([
		...[300, 333, 360, 390, 420, 480, 527, 560, 640, 720].map((width) => ({
			name: 'region',
			chart: regionChart(),
			width,
		})),
		...[320, 400, 640].map((width) => ({
			name: 'free-form region',
			chart: regionChart(false),
			width,
		})),
		...[300, 390, 640].map((width) => ({ name: 'seat', chart: SEATS, width })),
		// Below `@sm`, where the side legend of a pie is a row. From 366 px, the
		// row shows one more switch, so a share drawn wider than the table moves it.
		...[320, 352, 365, 366, 383].map((width) => ({ name: 'pie side', chart: REGION_PIE, width })),
	])(
		'places each switch of the $name legend at $width px before and after hydration',
		async ({ chart, width }, { signal }) => {
			const container = attach(serverMarkup(chart))

			container.style.width = `${width}px`

			await document.fonts.ready

			signal.throwIfAborted()

			const before = legendPlaces(container)

			const { onRecoverableError } = hydrate(container, chart)

			await frames()

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(Object.fromEntries(before)).toEqual(Object.fromEntries(legendPlaces(container)))
		},
	)

	// With font hinting, as a Linux screen can set, the browser otherwise rounds
	// each advance to a whole pixel, and the cut does not agree with the fit.
	it('draws each name at the precision of the font', () => {
		const container = attach(serverMarkup(regionChart()))

		const names = container.querySelectorAll<HTMLElement>(
			'[data-slot="chart-legend-item"] span, [data-slot="chart-legend-ghost"] span',
		)

		// The leaf that holds the text of each name, in each switch and in the ghost.
		const named = [...names].filter(
			(span) => span.childElementCount === 0 && REGIONS.includes(span.textContent ?? ''),
		)

		expect(named).toHaveLength(REGIONS.length * 2)

		for (const span of named) {
			expect(getComputedStyle(span).textRendering.toLowerCase(), span.textContent ?? '').toBe(
				'geometricprecision',
			)
		}
	})

	it('draws each share at the precision of the font', () => {
		const container = attach(serverMarkup(REGION_PIE))

		const shares = container.querySelectorAll<HTMLElement>('[data-slot="chart-legend-detail"]')

		// A share in each switch and in the ghost.
		expect(shares).toHaveLength(REGIONS.length * 2)

		for (const share of shares) {
			expect(getComputedStyle(share).textRendering.toLowerCase(), share.textContent ?? '').toBe(
				'geometricprecision',
			)
		}
	})
})

/** The countries of a pie whose side legend fills one or two columns by the size of the chart. */
const COUNTRIES = [
	'Germany',
	'France',
	'Italy',
	'Spain',
	'Poland',
	'Sweden',
	'Norway',
	'Finland',
	'Denmark',
	'Austria',
	'Belgium',
	'Ireland',
	'Portugal',
	'Greece',
	'Hungary',
]

/** A pie whose side legend lists each of the {@link COUNTRIES} with its share. */
function countryPie(
	size: {
		height?: number
		aspectRatio?: false
		labels?: { callouts: true }
		className?: string
	} = {},
) {
	return (
		<PieChart
			aria-label="Countries"
			data={COUNTRIES.map((country, index) => ({ country, share: 40 - index }))}
			series={[{ xKey: 'country', yKey: 'share' }]}
			legend="right"
			{...size}
		/>
	)
}

/**
 * From `@sm`, the side legend of a pie is a column beside the plot. The server
 * cannot measure the height of the panel, so the chart body is a size
 * container, and a container query gives the panel its grid at the size of the
 * chart: the rows that fit its height, a second column where the width of the
 * chart holds two, and the `+N` chip. Hydration then moves no switch, and the
 * panel and the plot keep their boxes. A pie with callouts fits its plot to
 * its width. The rules of the legend give the body the height of that fit,
 * at the width that the panel leaves. The coarse half is in
 * `coarse/chart-first-paint-tier.test.tsx`.
 */
describe('chart first paint side legend columns (real browser)', () => {
	it.for([
		...[384, 400, 432, 464, 496, 528, 560, 640, 720, 900].map((width) => ({
			name: 'ratio',
			chart: countryPie(),
			width,
			height: undefined,
		})),
		...[400, 480, 640].map((width) => ({
			name: 'fixed height',
			chart: countryPie({ height: 200 }),
			width,
			height: undefined,
		})),
		...[400, 480, 640].map((width) => ({
			name: 'fill',
			chart: countryPie({ aspectRatio: false }),
			width,
			height: 240,
		})),
		// The padding of the chart is outside the container that the query reads.
		...[480, 496, 512, 528, 544].map((width) => ({
			name: 'padded',
			chart: countryPie({ className: 'p-4' }),
			width,
			height: undefined,
		})),
		...[640, 800].map((width) => ({
			name: 'capped callouts',
			chart: countryPie({ labels: { callouts: true } }),
			width,
			height: 240,
		})),
	])(
		'places the $name side legend at $width px before and after hydration',
		async ({ chart, width, height }, { signal }) => {
			const container = attach(serverMarkup(chart))

			container.style.width = `${width}px`

			if (height !== undefined) container.style.height = `${height}px`

			await document.fonts.ready

			signal.throwIfAborted()

			const before = sideLegendPlaces(container)

			const { onRecoverableError } = hydrate(container, chart)

			await frames()

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(before).toEqual(sideLegendPlaces(container))
		},
	)

	it.for([384, 400, 520, 640, 700, 760, 780, 800, 900])(
		'places the callouts side legend at %i px before and after hydration',
		async (width, { signal }) => {
			const chart = countryPie({ labels: { callouts: true } })

			const container = attach(serverMarkup(chart))

			container.style.width = `${width}px`

			await document.fonts.ready

			signal.throwIfAborted()

			const before = sideLegendPlaces(container)

			const heights = plotFitHeights(container)

			hydrate(container, chart)

			await frames()

			expect(before).toEqual(sideLegendPlaces(container))

			expect(heights.fit).toBe(heights.panel)
		},
	)

	it.for([
		...[640, 900].map((width) => ({ name: 'ratio', chart: countryPie(), width })),
		...[520, 560, 680, 900].map((width) => ({
			name: 'callouts',
			chart: countryPie({ labels: { callouts: true } }),
			width,
		})),
	])(
		'places the $name side legend at $width px at a root font size of 20 px, with each name whole',
		async ({ chart, width }, { onTestFinished, signal }) => {
			document.documentElement.style.fontSize = '20px'

			onTestFinished(() => {
				document.documentElement.style.fontSize = ''
			})

			const container = attach(serverMarkup(chart))

			container.style.width = `${width}px`

			await document.fonts.ready

			signal.throwIfAborted()

			const before = sideLegendPlaces(container)

			hydrate(container, chart)

			await frames()

			expect(before).toEqual(sideLegendPlaces(container))

			const names = [
				...container.querySelectorAll<HTMLElement>('[data-slot="chart-legend-item"] .truncate'),
			].filter((name) => name.getClientRects().length > 0)

			expect(names.length).toBeGreaterThan(0)

			// The extent of the text against the box of the name, with their fractions.
			const cut = names.filter((name) => {
				const range = document.createRange()

				range.selectNodeContents(name)

				return range.getBoundingClientRect().width > name.getBoundingClientRect().width + 0.01
			})

			expect(cut).toEqual([])
		},
	)
})
