import { act, fireEvent } from '@testing-library/react'
import { describe, expect, vi } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import type { ChartReferenceLine } from '../../modules/chart/engine/chart-reference'
import { LineChart } from '../../modules/chart/line-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import { allBySlot, getSlot, renderUI, stubMatchMedia } from '../helpers'
import { it } from '../helpers/fake-clock'
import { landPresenceExits } from '../mocks/motion-react'

/**
 * The layout hold of a legend toggle. A hidden series or reference rule plays
 * its exit, and the rest of the chart keeps its place until the exit lands. Then
 * the layout closes the gap. `motion/react` is mocked here, so a hidden series
 * or rule leaves the DOM at once, and no exit frame plays. The real exit runs in
 * the `motion` browser project (`chart-series-exit.test.tsx`). The mock presence
 * holds the exit until the test lands it ({@link landPresenceExits}).
 */

/** Lands each exit that the mock presences hold. */
function landExits() {
	act(() => landPresenceExits())
}

const DATA = [
	{ quarter: 'Q1', north: 32, south: 24, west: 18 },
	{ quarter: 'Q2', north: 40, south: 28, west: 22 },
	{ quarter: 'Q3', north: 38, south: 35, west: 20 },
]

const SERIES = [
	{ xKey: 'quarter', yKey: 'north', yName: 'North' },
	{ xKey: 'quarter', yKey: 'south', yName: 'South' },
	{ xKey: 'quarter', yKey: 'west', yName: 'West' },
] as const

/** The data of a data change. */
const NEXT = [
	{ quarter: 'Q1', north: 12, south: 44, west: 28 },
	{ quarter: 'Q2', north: 20, south: 18, west: 32 },
	{ quarter: 'Q3', north: 48, south: 25, west: 10 },
]

function bars(extra: {
	animate?: boolean
	data?: typeof DATA
	onHiddenItemsChange?: (hiddenItems: ReadonlySet<string>) => void
}) {
	return (
		<BarChart
			aria-label="Sales by quarter"
			data={extra.data ?? DATA}
			series={[...SERIES]}
			width={400}
			stacked
			animate={extra.animate ?? true}
			onHiddenItemsChange={extra.onHiddenItemsChange}
		/>
	)
}

/** The `d` of each drawn bar, in draw order: series by series. */
function barPaths(container: HTMLElement): string[] {
	return allBySlot(container, 'chart-bar').map((bar) => bar.getAttribute('d') ?? '')
}

/**
 * The animated bars joined into one path for each series, as the static chart
 * draws them: one bar for each quarter.
 */
function seriesPaths(container: HTMLElement): string[] {
	const paths = barPaths(container)

	return Array.from({ length: paths.length / DATA.length }, (_, series) =>
		paths.slice(series * DATA.length, (series + 1) * DATA.length).join(' '),
	)
}

/** The legend switch of a series. */
function legendItem(container: HTMLElement, name: string): HTMLElement {
	const item = allBySlot(container, 'chart-legend-item').find((button) =>
		button.textContent?.includes(name),
	)

	if (!item) throw new Error(`expected the legend item ${name}`)

	return item
}

/** The series paths of a static chart with `South` toggled off: where the layout lands. */
function settledPaths(data = DATA): string[] {
	const { container } = renderUI(bars({ animate: false, data }))

	fireEvent.click(legendItem(container, 'South'))

	return barPaths(container)
}

describe('legend toggle layout hold', () => {
	it('holds the place of a hidden series until its bars shrink', async ({ clock }) => {
		const { container } = renderUI(bars({}))

		const before = barPaths(container)

		fireEvent.click(legendItem(container, 'South'))

		// The legend switch flips at once.
		expect(legendItem(container, 'South')).toBeUnpressed()

		// The South bars leave, and North and West keep their place in the stack.
		expect(barPaths(container)).toEqual([...before.slice(0, 3), ...before.slice(6)])

		// No clock ends the hold: only the exit does.
		await clock.advance(10_000)

		expect(barPaths(container)).toEqual([...before.slice(0, 3), ...before.slice(6)])

		landExits()

		// West drops onto North, as a static chart lays it out.
		expect(seriesPaths(container)).toEqual(settledPaths())
	})

	it('holds no place for a series hidden while the chart has no width', () => {
		const chart = (width: number, hiddenItems: ReadonlySet<string>) => (
			<BarChart
				aria-label="Sales by quarter"
				data={DATA}
				series={[...SERIES]}
				width={width}
				stacked
				animate
				hiddenItems={hiddenItems}
			/>
		)

		const { container, rerender } = renderUI(chart(0, new Set()))

		// No bar draws at this width, so no exit plays that can land.
		rerender(chart(0, new Set(['south'])))

		rerender(chart(400, new Set(['south'])))

		expect(seriesPaths(container)).toEqual(settledPaths())
	})

	it('holds no place in a scatter chart for a series hidden while the chart has no width', () => {
		const chart = (width: number, hidden: readonly string[]) => (
			<ScatterChart
				aria-label="Sales against reach"
				data={DATA}
				series={[
					{ xKey: 'south', yKey: 'west', yName: 'West' },
					{ xKey: 'south', yKey: 'north', yName: 'North' },
				]}
				width={width}
				animate
				hiddenItems={new Set(hidden)}
			/>
		)

		const discs = (container: HTMLElement) =>
			allBySlot(container, 'chart-scatter-point').map((disc) => disc.getAttribute('cy'))

		const { container, rerender } = renderUI(chart(0, []))

		rerender(chart(0, ['south:north']))

		rerender(chart(400, ['south:north']))

		expect(discs(container)).toHaveLength(DATA.length)

		// A chart that mounts with the series off holds nothing.
		expect(discs(container)).toEqual(discs(renderUI(chart(400, ['south:north'])).container))
	})

	it('ends the hold of a hidden rule when the list of rules changes', () => {
		const chart = (first: ChartReferenceLine) => (
			<BarChart
				aria-label="Sales by quarter"
				data={DATA}
				series={[...SERIES]}
				width={400}
				legend
				animate
				references={[first, { value: 900, label: 'Target' }]}
			/>
		)

		const { container, rerender } = renderUI(chart({ value: 30, label: 'Floor' }))

		const axis = () => getSlot(container, 'chart-axis-y').textContent

		const held = axis()

		fireEvent.click(allBySlot(container, 'chart-legend-reference')[1] as Element)

		expect(axis()).toBe(held)

		rerender(chart({ value: 31, label: 'Base' }))

		expect(axis()).not.toBe(held)
	})

	it('keeps a hidden rule out of the domain when an earlier rule leaves', () => {
		const chart = (references: ChartReferenceLine[]) => (
			<BarChart
				aria-label="Sales by quarter"
				data={DATA}
				series={[...SERIES]}
				width={400}
				legend
				animate
				references={references}
			/>
		)

		const floor = { value: 30, label: 'Floor' }

		const target = { value: 900, label: 'Target' }

		const { container, rerender } = renderUI(chart([floor, target]))

		fireEvent.click(allBySlot(container, 'chart-legend-reference')[1] as Element)

		landExits()

		const axis = () => getSlot(container, 'chart-axis-y').textContent

		const settled = axis()

		rerender(chart([target]))

		expect(axis()).toBe(settled)
	})

	it('reports the hidden set at once', () => {
		const onHiddenItemsChange = vi.fn()

		const { container } = renderUI(bars({ onHiddenItemsChange }))

		fireEvent.click(legendItem(container, 'South'))

		expect(onHiddenItemsChange).toHaveBeenLastCalledWith(new Set(['south']))

		landExits()

		expect(onHiddenItemsChange).toHaveBeenCalledTimes(1)
	})

	it('lays out a show at once', () => {
		const { container } = renderUI(bars({}))

		const before = barPaths(container)

		fireEvent.click(legendItem(container, 'South'))

		landExits()

		fireEvent.click(legendItem(container, 'South'))

		expect(barPaths(container)).toEqual(before)
	})

	it('lays out a show during the hold at once', () => {
		const { container } = renderUI(bars({}))

		const before = barPaths(container)

		fireEvent.click(legendItem(container, 'South'))

		fireEvent.click(legendItem(container, 'South'))

		expect(barPaths(container)).toEqual(before)
	})

	it('holds a second hide until the exits of the layer land', () => {
		const { container } = renderUI(bars({}))

		const before = barPaths(container)

		fireEvent.click(legendItem(container, 'South'))

		fireEvent.click(legendItem(container, 'West'))

		// North still stands in the stack that held all three series.
		expect(barPaths(container)).toEqual(before.slice(0, 3))

		landExits()

		// North alone fills the axis now.
		expect(barPaths(container)).not.toEqual(before.slice(0, 3))
	})

	it('ends the hold on a data change', () => {
		const { container, rerender } = renderUI(bars({}))

		fireEvent.click(legendItem(container, 'South'))

		// The marks replay out and then in, and the new generation lays out
		// without South. The bars of the stale generation land nothing.
		rerender(bars({ data: NEXT }))

		expect(seriesPaths(container)).toEqual(settledPaths(NEXT))
	})

	it('lays out at once on a static chart', () => {
		const { container } = renderUI(bars({ animate: false }))

		const before = barPaths(container)

		fireEvent.click(legendItem(container, 'South'))

		expect(barPaths(container)).not.toEqual([...before.slice(0, 3), ...before.slice(6)])
	})

	it('lays out at once under a reduced-motion preference', () => {
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		const { container } = renderUI(bars({}))

		fireEvent.click(legendItem(container, 'South'))

		expect(seriesPaths(container)).toEqual(settledPaths())
	})

	it('holds a line chart for the stroke to un-draw', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Sales by quarter"
				data={DATA}
				series={[...SERIES]}
				width={400}
				animate
			/>,
		)

		const lines = () => allBySlot(container, 'chart-line').map((line) => line.getAttribute('d'))

		const before = lines()

		// North sets the top of the scale.
		fireEvent.click(legendItem(container, 'North'))

		expect(lines()).toEqual(before.slice(1))

		landExits()

		expect(lines()).not.toEqual(before.slice(1))
	})

	it('holds a scatter chart for the discs to pop out', () => {
		const { container } = renderUI(
			<ScatterChart
				aria-label="Sales against reach"
				data={DATA}
				series={[
					{ xKey: 'south', yKey: 'west', yName: 'West' },
					{ xKey: 'south', yKey: 'north', yName: 'North' },
				]}
				width={400}
				animate
			/>,
		)

		const discs = () =>
			allBySlot(container, 'chart-scatter-point').map((disc) => disc.getAttribute('cy'))

		const before = discs()

		// North sets the top of the y scale.
		fireEvent.click(legendItem(container, 'North'))

		expect(discs()).toEqual(before.slice(0, 3))

		landExits()

		expect(discs()).not.toEqual(before.slice(0, 3))
	})
})

describe('reference toggle layout hold', () => {
	/** A chart whose `Margin` rule sets the top of the value axis. */
	function margin(animate = true) {
		return renderUI(
			<BarChart
				aria-label="Sales by quarter"
				data={DATA}
				series={[...SERIES]}
				width={400}
				references={[{ value: 80, label: 'Margin' }]}
				animate={animate}
			/>,
		)
	}

	function chip(container: HTMLElement): HTMLElement {
		const item = allBySlot(container, 'chart-legend-reference')[0]

		if (!item) throw new Error('expected the Margin chip')

		return item
	}

	it('holds the scale of a hidden rule until it falls', async ({ clock }) => {
		const { container } = margin()

		const before = barPaths(container)

		fireEvent.click(chip(container))

		// The rule leaves, and the bars keep the scale that the rule set.
		expect(allBySlot(container, 'chart-reference-line')).toHaveLength(0)

		expect(barPaths(container)).toEqual(before)

		await clock.advance(10_000)

		expect(barPaths(container)).toEqual(before)

		landExits()

		// The bars grow into the axis that the rule no longer stretches.
		expect(barPaths(container)).not.toEqual(before)
	})

	it('lays out at once on a static chart', () => {
		const { container } = margin(false)

		const before = barPaths(container)

		fireEvent.click(chip(container))

		expect(barPaths(container)).not.toEqual(before)
	})
})
