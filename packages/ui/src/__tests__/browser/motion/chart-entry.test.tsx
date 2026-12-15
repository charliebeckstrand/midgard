import type { ReactElement } from 'react'
import { cloneElement } from 'react'
import { describe, expect, it } from 'vitest'
import { AreaChart } from '../../../modules/chart/area-chart'
import { BarChart } from '../../../modules/chart/bar-chart'
import { HeatmapChart } from '../../../modules/chart/heatmap-chart'
import { LineChart } from '../../../modules/chart/line-chart'
import { PieChart } from '../../../modules/chart/pie-chart'
import { ScatterChart } from '../../../modules/chart/scatter-chart'
import { act, allBySlot, frames, getSlot, present, renderUI, waitFor } from '../../helpers'
import { legendItem } from '../../helpers/chart-legend'
import { hydrateServerRender } from '../../helpers/hydrate'
import { sampleMotionFrames } from '../helpers/motion-frame'
import { budget } from '../helpers/wall-clock'

/** Long enough for the entry to end. */
const SETTLE = { timeout: budget(3000) }

const DATA = [
	{ quarter: 'Q1', north: 32, south: 24 },
	{ quarter: 'Q2', north: 40, south: 28 },
	{ quarter: 'Q3', north: 38, south: 35 },
]

const SERIES = [
	{ xKey: 'quarter', yKey: 'north', yName: 'North' },
	{ xKey: 'quarter', yKey: 'south', yName: 'South' },
] as const

type Rows = typeof DATA

/** Twelve months of the two series. */
const MONTHS = Array.from({ length: 12 }, (_, month) => ({
	quarter: `M${month + 1}`,
	north: 20 + ((month * 7) % 30),
	south: 10 + ((month * 11) % 25),
}))

/** Shares with three small slices, whose callouts crowd at some widths. */
const CROWDED = [
	{ region: 'North', share: 60 },
	{ region: 'South', share: 30 },
	{ region: 'East', share: 4 },
	{ region: 'West', share: 3 },
	{ region: 'Other', share: 3 },
]

/** One pie of the North values, a slice for each quarter. */
const PIE = { xKey: 'quarter', yKey: 'north' } as const

const BARS = <BarChart aria-label="Sales" data={DATA} series={[...SERIES]} width={400} animate />

const LINES = [
	{ xKey: 'quarter', yKey: 'north', yName: 'North' },
	{ xKey: 'quarter', yKey: 'south', yName: 'South', dashed: true },
] as const

/**
 * A heatmap of the rows, one column for each quarter. The last cell has no
 * datum, so it paints the no-data neutral.
 */
function makeHeatmap(animate: true | 'sweep', rows: Rows = DATA) {
	return (
		<HeatmapChart
			aria-label="Sales by quarter"
			data={rows.flatMap(({ quarter, north, south }) => [
				{ quarter, region: 'North', sales: north },
				{ quarter, region: 'South', sales: quarter === 'Q3' ? null : south },
			])}
			series={[
				{
					xKey: 'quarter',
					yKey: 'region',
					colorKey: 'sales',
					colorRange: ['oklch(0.962 0.044 156.743)', 'oklch(0.527 0.154 150.069)'],
				},
			]}
			width={400}
			animate={animate}
		/>
	)
}

/** A scatter chart of the rows: one disc for each quarter, and a legend that toggles the series. */
const SCATTER = (
	<ScatterChart
		aria-label="North against south"
		data={DATA}
		series={[{ xKey: 'south', yKey: 'north', yName: 'North' }]}
		width={400}
		legend="bottom"
		animate
	/>
)

/** The chart with no `width`, so it fills its box and paints its prepaint on the server. */
function makeFluid(chart: ReactElement<{ width?: number }>) {
	return cloneElement(chart, { width: undefined })
}

/** The CSS transitions that run in the subtree of `root`, by property. */
function entries(root: Element, property: string): CSSTransition[] {
	return root
		.getAnimations({ subtree: true })
		.filter((animation): animation is CSSTransition => animation instanceof CSSTransition)
		.filter((transition) => transition.transitionProperty === property)
}

/** The marks group of the chart in `container`. */
function marks(container: HTMLElement): Element {
	return getSlot(container, 'chart-marks')
}

/** The lightness of an `oklab` or an `oklch` color. */
function lightness(color: string): number {
	return Number.parseFloat(color.slice(color.indexOf('(') + 1))
}

/** What an exit moves of a mark: its opacity, its drawn share, its shown share, or its height. */
function measure(node: Element, property: string): number {
	const style = getComputedStyle(node)

	if (property === 'opacity') return Number(style.opacity)

	if (property === 'stroke-dasharray') return Number.parseFloat(style.strokeDasharray)

	// A positive vertical cell bar opens from its bottom, so the top inset hides it.
	if (property === 'clip-path') return 100 - Number.parseFloat(style.clipPath.replace('inset(', ''))

	return node.getBoundingClientRect().height
}

describe('chart entry window (real browser)', () => {
	it('enters the first bars of a chart that the client mounts, with the stagger', async () => {
		const { container } = renderUI(BARS)

		const group = marks(container)

		expect(group).toHaveAttribute('data-entry')

		const grows = entries(group, 'scale')

		expect(grows).toHaveLength(6)

		const delays = grows.map((transition) => transition.effect?.getTiming().delay ?? 0)

		expect(Math.max(...delays)).toBeGreaterThan(0)

		await waitFor(() => expect(group).not.toHaveAttribute('data-entry'), SETTLE)

		expect(entries(group, 'scale')).toEqual([])
	})

	// A vertical bar grows from its bottom or its top, and a horizontal bar from
	// its left or its right. The sign of the value decides the end.
	it.each([
		['a positive vertical', 'vertical', 1, 'bottom'],
		['a negative vertical', 'vertical', -1, 'top'],
		['a positive horizontal', 'horizontal', 1, 'left'],
		['a negative horizontal', 'horizontal', -1, 'right'],
	] as const)('grows %s bar from its baseline end', (_, orientation, sign, end) => {
		const { container } = renderUI(
			<BarChart
				aria-label="Sales"
				data={DATA.map((row) => ({ ...row, north: sign * row.north }))}
				series={[SERIES[0]]}
				orientation={orientation}
				width={400}
				animate
			/>,
		)

		const bar = getSlot(container, 'chart-bar')

		const [grow] = entries(bar, 'scale')

		if (!grow) throw new Error('expected the bar to grow through CSS')

		grow.pause()

		grow.currentTime = 200

		const mid = bar.getBoundingClientRect()

		grow.finish()

		const rest = bar.getBoundingClientRect()

		const length = orientation === 'vertical' ? 'height' : 'width'

		expect(mid[length]).toBeGreaterThan(0)

		expect(mid[length]).toBeLessThan(rest[length])

		expect(mid[end]).toBeCloseTo(rest[end], 0)
	})

	it('closes the window on a data change during the entry, so Motion enters the new generation', async () => {
		const { container, rerender } = renderUI(BARS)

		expect(marks(container)).toHaveAttribute('data-entry')

		const first = marks(container).getAttribute('data-generation')

		const NEXT = DATA.map((row) => ({ ...row, north: row.north * 2 }))

		rerender(<BarChart aria-label="Sales" data={NEXT} series={[...SERIES]} width={400} animate />)

		// The incoming generation mounts once the outgoing one has left.
		const generation = await waitFor(() => {
			const groups = container.querySelectorAll('[data-slot="chart-marks"]')

			expect(groups).toHaveLength(1)

			expect(groups[0]?.getAttribute('data-generation')).not.toBe(first)

			return groups[0] as Element
		}, SETTLE)

		expect(generation).not.toHaveAttribute('data-entry')

		expect(entries(generation, 'scale')).toEqual([])
	})

	it('holds the window open while a series that a toggle shows again in it enters', async () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Sales"
				data={DATA}
				series={[...SERIES]}
				width={400}
				legend="bottom"
				animate
			/>,
		)

		const group = marks(container)

		const lines = () => [...group.querySelectorAll('[data-slot="chart-line"]')]

		// The paused draw of South holds the window open, so the speed of the
		// machine does not decide if North mounts in it.
		const first = entries(group, 'stroke-dasharray')

		for (const transition of first) transition.pause()

		act(() => legendItem(container, 'North').click())

		await waitFor(() => expect(lines()).toHaveLength(1), SETTLE)

		const before = new Set(lines())

		act(() => legendItem(container, 'North').click())

		await waitFor(() => expect(lines()).toHaveLength(2), SETTLE)

		const shown = lines().find((line) => !before.has(line)) as Element

		const [draw] = entries(shown, 'stroke-dasharray')

		if (!draw) throw new Error('expected the line of North to enter through CSS')

		// South lands first, so the window must read again for North.
		for (const transition of first) if (transition.playState === 'paused') transition.finish()

		let closedEarly = false

		const watch = new MutationObserver(() => {
			if (draw.playState === 'running' && !group.hasAttribute('data-entry')) closedEarly = true
		})

		watch.observe(group, { attributes: true, attributeFilter: ['data-entry'] })

		await draw.finished

		watch.disconnect()

		expect(closedEarly).toBe(false)

		await waitFor(() => expect(group).not.toHaveAttribute('data-entry'), SETTLE)
	})

	// y is down the screen, so a rise is positive; x is across it, so a
	// rightward slide is negative.
	it.each([
		['an above-baseline', 50, 'vertical', 1],
		['a below-baseline', -20, 'vertical', -1],
		['an above-baseline', 50, 'horizontal', -1],
		['a below-baseline', -20, 'horizontal', 1],
	] as const)(
		'rises %s rule from the baseline under %s orientation',
		(_, value, orientation, sign) => {
			const { container } = renderUI(
				<BarChart
					aria-label="Sales"
					data={[
						{ quarter: 'Q1', north: 40 },
						{ quarter: 'Q2', north: -40 },
					]}
					series={[SERIES[0]]}
					width={400}
					orientation={orientation}
					references={[{ value }]}
					animate
				/>,
			)

			const rise = getSlot(container, 'chart-reference-line').querySelector<SVGGElement>('g')

			expect(Math.sign(Number.parseFloat(rise?.style.getPropertyValue('--chart-rise') ?? ''))).toBe(
				sign,
			)
		},
	)

	it('pops the first discs of a scatter chart that the client mounts, all at once', async () => {
		const { container } = renderUI(SCATTER)

		const group = marks(container)

		expect(group).toHaveAttribute('data-entry')

		const pops = entries(group, 'scale')

		expect(pops).toHaveLength(DATA.length)

		expect(pops.map((pop) => pop.effect?.getTiming().delay ?? 0)).toEqual([0, 0, 0])

		await waitFor(() => expect(group).not.toHaveAttribute('data-entry'), SETTLE)
	})

	it.each([
		['washes', true, false],
		['sweeps', 'sweep', true],
	] as const)(
		'%s the first cells of a heatmap from the no-data neutral',
		async (_, animate, swept) => {
			const { container } = renderUI(makeHeatmap(animate))

			const cells = getSlot(container, 'heatmap-cells')

			const washes = entries(cells, 'fill')

			// The no-data cell starts at its own fill, so it does not wash.
			expect(washes).toHaveLength(DATA.length * 2 - 1)

			const delays = washes.map((wash) => wash.effect?.getTiming().delay ?? 0)

			expect(Math.max(...delays) > 0).toBe(swept)

			const [wash] = washes

			const cell = wash?.effect instanceof KeyframeEffect ? wash.effect.target : null

			if (!wash || !cell) throw new Error('expected a cell to wash in through CSS')

			wash.pause()

			wash.currentTime = 0

			const start = getComputedStyle(cell).fill

			wash.finish()

			expect(start).not.toBe(getComputedStyle(cell).fill)

			const empty = present(cells.querySelector('rect:not([fill])'), 'the no-data cell')

			// The transition computes in `oklab`, and the cell gives `oklch`: the two
			// share the lightness.
			expect(lightness(start)).toBeCloseTo(lightness(getComputedStyle(empty).fill), 3)
		},
	)

	it('rests the bars of a chart that the server painted', async () => {
		const { container } = hydrateServerRender(BARS)

		await frames()

		const group = marks(container)

		expect(group).not.toHaveAttribute('data-entry')

		expect(entries(group, 'scale')).toEqual([])
	})

	it('washes in the first cells of a heatmap that mounts with no data', async () => {
		const { container, rerender } = renderUI(makeHeatmap(true, []))

		await frames()

		await act(async () => {
			rerender(makeHeatmap(true))

			await frames()
		})

		expect(entries(getSlot(container, 'heatmap-cells'), 'fill')).toHaveLength(DATA.length * 2 - 1)
	})

	it('washes in the first cells of a heatmap that the server painted with no data', async () => {
		const { container, root } = hydrateServerRender(makeHeatmap(true, []))

		await frames()

		await act(async () => {
			root.render(makeHeatmap(true))

			await frames()
		})

		expect(entries(getSlot(container, 'heatmap-cells'), 'fill')).toHaveLength(DATA.length * 2 - 1)
	})

	it.each([
		['discs of a scatter chart', SCATTER, 'chart-marks', 'scale'],
		['cells of a heatmap', makeHeatmap(true), 'heatmap-cells', 'fill'],
	] as const)('rests the %s that the server painted', async (_, chart, slot, property) => {
		const { container } = hydrateServerRender(chart)

		await frames()

		const group = getSlot(container, slot)

		expect(group).not.toHaveAttribute('data-entry')

		expect(entries(group, property)).toEqual([])
	})

	// Twelve months of grouped cells take more steps than a prepaint draws, so the
	// server paints no bars of the second chart. Each chart reads its own plot.
	it('enters the first bars of a fluid chart whose prepaint shows no drawing, beside one that shows a drawing', async () => {
		const { container } = hydrateServerRender(
			<div style={{ width: 400 }}>
				<BarChart aria-label="Sales" data={DATA} series={[...SERIES]} animate />

				<BarChart aria-label="Sales by month" data={MONTHS} series={[...SERIES]} cells animate />
			</div>,
		)

		const [painted, blank] = await waitFor(() => {
			const groups = allBySlot(container, 'chart-marks')

			expect(groups).toHaveLength(2)

			return groups
		})

		expect(painted).not.toHaveAttribute('data-entry')

		expect(blank).toHaveAttribute('data-entry')
	})

	// Each kind of prepaint marks its drawing, so the marks that it painted rest.
	it.each([
		[
			'line',
			<LineChart key="line" aria-label="Sales" data={DATA} series={[...LINES]} animate />,
			'chart-marks',
			'stroke-dasharray',
		],
		['scatter', makeFluid(SCATTER), 'chart-marks', 'scale'],
		['heatmap', makeFluid(makeHeatmap(true)), 'heatmap-cells', 'fill'],
		[
			'pie',
			<PieChart key="pie" aria-label="Pie" data={DATA} series={[PIE]} animate />,
			'chart-marks',
			'stroke-dasharray',
		],
	] as const)(
		'rests the first marks of a fluid %s that the server prepainted',
		async (_, chart, slot, property) => {
			const { container } = hydrateServerRender(<div style={{ width: 400 }}>{chart}</div>)

			const group = await waitFor(() => getSlot(container, slot))

			expect(group).not.toHaveAttribute('data-entry')

			expect(entries(group, property)).toEqual([])
		},
	)

	it('enters the first bars of a chart that the server painted in a hidden box', async () => {
		const { container } = hydrateServerRender(
			<div style={{ width: 400, display: 'none' }}>
				<BarChart aria-label="Sales" data={DATA} series={[...SERIES]} animate />
			</div>,
		)

		await frames()

		present(container.firstElementChild as HTMLElement | null, 'the box').style.display = ''

		const group = await waitFor(() => marks(container))

		expect(group).toHaveAttribute('data-entry')
	})

	// A callout of a small slice moves at the widths of the middle step, so its
	// prepaint draws nothing there.
	it.each([
		['rests', 'shows a drawing', 400, false],
		['enters', 'shows no drawing', 640, true],
	] as const)(
		'%s the first slices of a callout pie whose prepaint %s',
		async (_, _shows, width, enters) => {
			const { container } = hydrateServerRender(
				<div style={{ width }}>
					<PieChart
						aria-label="Pie"
						data={CROWDED}
						series={[{ xKey: 'region', yKey: 'share' }]}
						labels={{ callouts: true }}
						animate
					/>
				</div>,
			)

			const group = await waitFor(() => marks(container))

			expect(group.hasAttribute('data-entry')).toBe(enters)
		},
	)

	it('sweeps in a pie that the server rendered with no prepaint', async () => {
		// The fit of the callouts reads the size of the box. A free-form pie fills
		// its parent, so its box does not follow its width, and the server paints
		// no marks.
		const { container } = hydrateServerRender(
			<div style={{ width: 640, height: 400, display: 'flex', flexDirection: 'column' }}>
				<PieChart
					aria-label="Pie"
					data={DATA}
					series={[PIE]}
					labels={{ callouts: true }}
					aspectRatio={false}
					className="min-h-0 flex-1"
					animate
				/>
			</div>,
		)

		const sweep = await waitFor(() => getSlot(container, 'chart-slice-sweep'))

		expect(entries(sweep, 'stroke-dasharray')).toHaveLength(1)
	})

	it('fades in through Motion the labels that a chart that the server painted turns on later', async () => {
		const chart = (labels: boolean) => (
			<LineChart
				aria-label="Sales"
				data={DATA}
				series={[SERIES[0]]}
				width={400}
				labels={labels ? { endpoints: true, extremes: true } : undefined}
				animate
			/>
		)

		const { container, root } = hydrateServerRender(chart(false))

		await frames()

		const label = () => container.querySelector('[data-slot="chart-value-label"]')

		const opacity = (node: Element | null) => (node ? Number(getComputedStyle(node).opacity) : 0)

		// A frame of the fade: the label shows in part, and runs no CSS entry.
		const fading = await sampleMotionFrames(
			label,
			(node) => opacity(node) > 0 && opacity(node) < 1,
			{
				during: async () => root.render(chart(true)),
			},
		)

		expect(entries(present(fading, 'a label'), 'opacity')).toEqual([])
	})

	it('closes the window when the chart hides, so the bars do not enter again', async () => {
		const { container } = renderUI(BARS)

		const group = marks(container)

		expect(entries(group, 'scale')).toHaveLength(6)

		await act(async () => {
			container.style.display = 'none'

			await frames()
		})

		expect(group).not.toHaveAttribute('data-entry')

		container.style.display = ''

		expect(entries(group, 'scale')).toEqual([])
	})

	it.each([
		[
			'a solid line draws',
			<LineChart
				key="line"
				aria-label="Line"
				data={DATA}
				series={[...LINES]}
				width={400}
				animate
			/>,
			'chart-line',
			'stroke-dasharray',
		],
		[
			'a dashed line wipes',
			<LineChart
				key="line"
				aria-label="Line"
				data={DATA}
				series={[...LINES]}
				width={400}
				animate
			/>,
			'chart-line-wipe',
			'scale',
		],
		[
			'a point pops',
			<LineChart
				key="points"
				aria-label="Points"
				data={DATA}
				series={[...LINES]}
				width={400}
				points
				animate
			/>,
			'chart-point',
			'scale',
		],
		[
			'a wash fades',
			<AreaChart
				key="area"
				aria-label="Area"
				data={DATA}
				series={[...SERIES]}
				width={400}
				animate
			/>,
			'chart-area',
			'opacity',
		],
		[
			'a value label fades',
			<LineChart
				key="labels"
				aria-label="Labels"
				data={DATA}
				series={[SERIES[0]]}
				width={400}
				labels={{ endpoints: true, extremes: true }}
				animate
			/>,
			'chart-value-label',
			'opacity',
		],
		[
			'a bar label fades',
			<BarChart
				key="bar labels"
				aria-label="Bar labels"
				data={DATA}
				series={[...SERIES]}
				width={400}
				labels={{ values: true }}
				animate
			/>,
			'chart-bar-label',
			'opacity',
		],
		[
			'a cell bar opens',
			<BarChart
				key="cells"
				aria-label="Cells"
				data={DATA}
				series={[SERIES[0]]}
				width={400}
				cells
				animate
			/>,
			'chart-bar',
			'clip-path',
		],
		[
			'a reference rule rises',
			<LineChart
				key="rule"
				aria-label="Rule"
				data={DATA}
				series={[...SERIES]}
				width={400}
				references={[{ value: 30, label: 'Goal' }]}
				animate
			/>,
			'chart-reference-lines',
			'translate',
		],
		[
			'a callout fades',
			<LineChart
				key="callout"
				aria-label="Callout"
				data={DATA}
				series={[...SERIES]}
				width={400}
				references={[{ category: 'Q2', mark: 'callout', label: 'Peak' }]}
				animate
			/>,
			'chart-callout',
			'opacity',
		],
		[
			'a pie sweeps',
			<PieChart key="pie" aria-label="Pie" data={DATA} series={[PIE]} width={320} animate />,
			'chart-slice-sweep',
			'stroke-dasharray',
		],
		[
			'a segment label fades',
			<PieChart
				key="segment labels"
				aria-label="Segment labels"
				data={DATA}
				series={[PIE]}
				width={320}
				labels={{ segment: true }}
				animate
			/>,
			'chart-segment-label',
			'opacity',
		],
		[
			'a pie callout fades',
			<PieChart
				key="pie callouts"
				aria-label="Pie callouts"
				data={DATA}
				series={[PIE]}
				// A pie draws its callouts only at `CALLOUT_MIN_WIDTH` px wide and up.
				width={640}
				labels={{ callouts: true }}
				animate
			/>,
			'chart-callouts',
			'opacity',
		],
	])('enters as %s', async (_, element, slot, property) => {
		const { container } = renderUI(element)

		const nodes = await waitFor(() => {
			const found = [...container.querySelectorAll(`[data-slot="${slot}"]`)]

			expect(found.length).toBeGreaterThan(0)

			return found
		})

		expect(nodes.flatMap((node) => entries(node, property)).length).toBeGreaterThan(0)
	})
})

describe('chart exit during the entry (real Motion)', () => {
	it.each([
		[
			'a bar',
			(data: Rows) => (
				<BarChart aria-label="Bars" data={data} series={[SERIES[0]]} width={400} animate />
			),
			'chart-bar',
			'scale',
		],
		[
			'a cell bar',
			(data: Rows) => (
				<BarChart aria-label="Cells" data={data} series={[SERIES[0]]} width={400} cells animate />
			),
			'chart-bar',
			'clip-path',
		],
		[
			'a line',
			(data: Rows) => (
				<LineChart aria-label="Line" data={data} series={[SERIES[0]]} width={400} animate />
			),
			'chart-line',
			'stroke-dasharray',
		],
		[
			'a point',
			(data: Rows) => (
				<LineChart
					aria-label="Points"
					data={data}
					series={[SERIES[0]]}
					width={400}
					points
					animate
				/>
			),
			'chart-point',
			'opacity',
		],
		[
			'a wash',
			(data: Rows) => (
				<AreaChart aria-label="Area" data={data} series={[SERIES[0]]} width={400} animate />
			),
			'chart-area',
			'opacity',
		],
		[
			'a value label',
			(data: Rows) => (
				<LineChart
					aria-label="Labels"
					data={data}
					series={[SERIES[0]]}
					width={400}
					labels={{ endpoints: true }}
					animate
				/>
			),
			'chart-value-label',
			'opacity',
		],
		[
			'a callout',
			(data: Rows) => (
				<LineChart
					aria-label="Callout"
					data={data}
					series={[SERIES[0]]}
					width={400}
					references={[{ category: 'Q2', mark: 'callout', label: 'Peak' }]}
					animate
				/>
			),
			'chart-callout',
			'opacity',
		],
		[
			'a pie sweep',
			(data: Rows) => <PieChart aria-label="Pie" data={data} series={[PIE]} width={320} animate />,
			'chart-slice-sweep',
			'stroke-dasharray',
		],
		[
			'a pie callout',
			(data: Rows) => (
				<PieChart
					aria-label="Pie callouts"
					data={data}
					series={[PIE]}
					width={640}
					labels={{ callouts: true }}
					animate
				/>
			),
			'chart-callout',
			'opacity',
		],
		[
			'a segment label',
			(data: Rows) => (
				<PieChart
					aria-label="Segment labels"
					data={data}
					series={[PIE]}
					width={320}
					labels={{ segment: true }}
					animate
				/>
			),
			'chart-segment-label',
			'opacity',
		],
	] as const)('starts the exit of %s where its entry is', async (_, chart, slot, property) => {
		const { container, rerender } = renderUI(chart(DATA))

		const node = getSlot(container, slot)

		const [entry] = entries(node, property)

		if (!entry) throw new Error(`expected the ${slot} to enter through CSS`)

		// Hold the entry halfway.
		const { delay = 0, duration } = entry.effect?.getTiming() ?? {}

		entry.pause()

		entry.currentTime = delay + Number(duration) / 2

		const halfway = measure(node, property)

		await act(async () => {
			rerender(chart(DATA.map((row) => ({ ...row, north: row.north + 1 }))))

			await frames()
		})

		expect(node.isConnected).toBe(true)

		// The exit moves from the halfway value toward its end.
		expect(measure(node, property)).toBeLessThanOrEqual(halfway * 1.2)

		expect(measure(node, property)).toBeGreaterThan(halfway * 0.5)

		// Motion alone moves the mark. Without the handoff, the entry transition
		// still runs under the exit.
		expect(entries(node, property)).toEqual([])
	})

	// A scatter has no generation, so a toggle starts the exit of a disc.
	it('starts the exit of a disc where its entry is', async () => {
		const { container } = renderUI(SCATTER)

		const disc = getSlot(container, 'chart-scatter-point')

		const [pop] = entries(disc, 'scale')

		if (!pop) throw new Error('expected the disc to pop through CSS')

		// Hold the pop halfway.
		pop.pause()

		pop.currentTime = Number(pop.effect?.getTiming().duration) / 2

		const halfway = measure(disc, 'scale')

		await act(async () => {
			legendItem(container, 'North').click()

			await frames()
		})

		expect(disc.isConnected).toBe(true)

		expect(measure(disc, 'scale')).toBeLessThanOrEqual(halfway * 1.2)

		expect(measure(disc, 'scale')).toBeGreaterThan(halfway * 0.5)

		expect(entries(disc, 'scale')).toEqual([])
	})

	it('grows a point back to full size when its series shows again in its exit', async () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Points"
				data={DATA}
				series={[...SERIES]}
				width={400}
				legend="bottom"
				points
				animate
			/>,
		)

		const points = allBySlot(container, 'chart-point')

		const north = points[0]

		const south = points.at(-1)

		if (!north || !south) throw new Error('expected a point of each series')

		// Hold the pop of North in its delay, at no size.
		for (const pop of entries(north, 'scale')) pop.pause()

		await act(async () => {
			legendItem(container, 'North').click()

			await frames(2)
		})

		// The exit has taken the pop of North.
		await waitFor(() => expect(entries(north, 'scale')).toEqual([]), SETTLE)

		expect(north.isConnected).toBe(true)

		await act(async () => {
			legendItem(container, 'North').click()
		})

		await waitFor(() => expect(south.getBoundingClientRect().width).toBeGreaterThan(0), SETTLE)

		await waitFor(
			() =>
				expect(north.getBoundingClientRect().width).toBeCloseTo(
					south.getBoundingClientRect().width,
					0,
				),
			SETTLE,
		)
	})
})
