import { describe, expect, it, vi } from 'vitest'
import { AreaChart } from '../../../modules/chart/area-chart'
import { BarChart } from '../../../modules/chart/bar-chart'
import { LineChart } from '../../../modules/chart/line-chart'
import { act, frames, getSlot, renderUI, waitFor } from '../../helpers'
import { legendItem } from '../../helpers/chart-legend'
import { hydrateServerRender } from '../../helpers/hydrate'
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

const BARS = <BarChart aria-label="Sales" data={DATA} series={[...SERIES]} width={400} animate />

const LINES = [
	{ xKey: 'quarter', yKey: 'north', yName: 'North' },
	{ xKey: 'quarter', yKey: 'south', yName: 'South', dashed: true },
] as const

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

describe('chart entry window', () => {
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

	// The baseline end is the bottom of a positive vertical bar, the top of a
	// negative one, the left of a positive horizontal bar, and the right of a
	// negative one.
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

		const bar = container.querySelector('[data-slot="chart-bar"]')

		if (!bar) throw new Error('expected a bar')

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

	it('enters through Motion in a browser with no @starting-style', () => {
		vi.stubGlobal('CSSStartingStyleRule', undefined)

		const { container } = renderUI(BARS)

		expect(marks(container)).not.toHaveAttribute('data-entry')

		expect(entries(marks(container), 'scale')).toEqual([])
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
					reference={[{ value }]}
					animate
				/>,
			)

			const rise = getSlot(container, 'chart-reference-line').querySelector<SVGGElement>('g')

			expect(Math.sign(Number.parseFloat(rise?.style.getPropertyValue('--chart-rise') ?? ''))).toBe(
				sign,
			)
		},
	)

	it('rests the bars of a chart that the server painted', async () => {
		const { container } = hydrateServerRender(BARS)

		await frames()

		const group = marks(container)

		expect(group).not.toHaveAttribute('data-entry')

		expect(entries(group, 'scale')).toEqual([])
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
				reference={[{ value: 30, label: 'Goal' }]}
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
				reference={[{ category: 'Q2', mark: 'callout', label: 'Peak' }]}
				animate
			/>,
			'chart-callout',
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
