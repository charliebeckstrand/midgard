import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { MARK_GAP } from '../../modules/chart/engine/chart-constants'
import { seatExtent, seatFit, seatLayout } from '../../modules/chart/engine/chart-geometry/seat'
import { HeatmapChart } from '../../modules/chart/heatmap-chart'
import { PieChart } from '../../modules/chart/pie-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import type { SeatChartProps } from '../../modules/chart/seat-chart'
import { SeatChart } from '../../modules/chart/seat-chart'
import { allBySlot, bySlot, fireEvent, getSlot, present, renderUI } from '../helpers'
import { CHART_RECEDE } from '../helpers/recede'
import { stubElementFromPoint } from '../helpers/stub-element-from-point'

/**
 * A click pins the readout to a data point, not to a place. New data, a legend
 * toggle, or a resize can move the point. The readout then goes with it, and
 * closes when the point has no mark.
 */

const CLICK = { trigger: 'click' } as const

const Q1 = { quarter: 'Q1', revenue: 40 }

const Q2 = { quarter: 'Q2', revenue: 80 }

const Q3 = { quarter: 'Q3', revenue: 60 }

/** A bar chart. Its crosshair draws at the anchor of the readout. */
function bars(data: (typeof Q1)[], width = 400) {
	return (
		<BarChart
			aria-label="Revenue by quarter"
			data={data}
			series={[{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }]}
			width={width}
			tooltip={CLICK}
			crosshair
		/>
	)
}

/** The text of the open readout, or `undefined` with none. */
const readout = (container: HTMLElement) => bySlot(container, 'tooltip-content')?.textContent

/** The x of the crosshair, which is the x of the anchor. */
const anchorX = (container: HTMLElement) =>
	Number(getSlot(container, 'chart-crosshair-y').getAttribute('x1'))

/** Renders the bars of `data` and pins the one at `clientX`. */
function pinBar(data: (typeof Q1)[], clientX: number) {
	const view = renderUI(bars(data))

	const hit = getSlot(view.container, 'chart-hit')

	fireEvent.click(hit, { clientX, clientY: 150 })

	return view
}

describe('a pinned readout', () => {
	it('goes with its category to a new place in the data', () => {
		const { container, rerender } = pinBar([Q1, Q2], 280)

		expect(readout(container)).toContain('Q2')

		const before = anchorX(container)

		// A filter drops Q1, so Q2 takes its index and Q3 takes the index of Q2.
		rerender(bars([Q2, Q3]))

		expect(readout(container)).toContain('Q2')

		expect(anchorX(container)).toBeLessThan(before)
	})

	it('goes with its category where the labels of two categories read the same', () => {
		const chart = (data: (typeof Q1)[]) => (
			<BarChart
				aria-label="Revenue by quarter"
				data={data}
				series={[{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }]}
				axes={{ x: { format: () => 'Quarter' } }}
				width={400}
				tooltip={CLICK}
			/>
		)

		const { container, rerender } = renderUI(chart([Q1, Q2, Q3]))

		fireEvent.click(getSlot(container, 'chart-hit'), { clientX: 200, clientY: 150 })

		expect(readout(container)).toContain('80')

		rerender(chart([Q2, Q3]))

		expect(readout(container)).toContain('80')
	})

	it('closes when its category leaves the data', () => {
		const { container, rerender } = pinBar([Q1, Q2], 280)

		rerender(bars([Q1, Q3]))

		expect(readout(container)).toBeUndefined()

		// The pin has ended, so its category does not open it again.
		rerender(bars([Q1, Q2]))

		expect(readout(container)).toBeUndefined()
	})

	it('goes with its mark when the chart changes size', () => {
		const { container, rerender } = pinBar([Q1, Q2], 280)

		const before = anchorX(container)

		rerender(bars([Q1, Q2], 800))

		expect(readout(container)).toContain('Q2')

		expect(anchorX(container)).toBeGreaterThan(before)
	})

	it('keeps the place of the click while its mark stays', () => {
		const { container, rerender } = pinBar([Q1, Q2], 284)

		const before = anchorX(container)

		rerender(bars([{ ...Q1 }, { ...Q2 }]))

		expect(anchorX(container)).toBe(before)
	})

	it('keeps its index where two categories share a name', () => {
		const { container, rerender } = pinBar([Q2, { ...Q2, revenue: 60 }], 280)

		expect(readout(container)).toContain('60')

		rerender(bars([Q2, { ...Q2, revenue: 50 }]))

		expect(readout(container)).toContain('50')
	})

	it('closes with a second click after it moved', () => {
		const { container, rerender } = pinBar([Q1, Q2], 280)

		rerender(bars([Q2, Q3]))

		fireEvent.click(getSlot(container, 'chart-hit'), { clientX: 80, clientY: 150 })

		expect(readout(container)).toBeUndefined()
	})

	it('goes with its slice, and closes when the legend hides the slice', () => {
		const pie = (data: (typeof Q1)[]) => (
			<PieChart
				aria-label="Revenue by quarter"
				data={data}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				width={400}
				legend
				tooltip={CLICK}
			/>
		)

		// The pointer rests on no slice of the new data.
		stubElementFromPoint(null)

		const { container, rerender } = renderUI(pie([Q1, Q2]))

		fireEvent.click(allBySlot(container, 'chart-slice')[1] as Element)

		rerender(pie([Q2, Q3]))

		expect(readout(container)).toContain('Q2')

		fireEvent.click(allBySlot(container, 'chart-legend-item')[0] as Element)

		expect(readout(container)).toBeUndefined()
	})

	it('goes with its x value when the legend hides an earlier column of a scatter', () => {
		const { container } = renderUI(
			<ScatterChart
				aria-label="Sales"
				data={[
					{ a: 0, b: 50, sales: 10 },
					{ a: 100, b: null, sales: 90 },
				]}
				series={[
					{ xKey: 'a', yKey: 'sales', yName: 'North' },
					{ xKey: 'b', yKey: 'sales', yName: 'South' },
				]}
				width={400}
				tooltip={CLICK}
				crosshair={{ snap: true }}
			/>,
		)

		const hit = getSlot(container, 'chart-hit')

		fireEvent.click(hit, { clientX: 180, clientY: 100 })

		expect(readout(container)).toMatch(/^50/)

		// North leaves with the columns at 0 and at 100.
		fireEvent.click(allBySlot(container, 'chart-legend-item')[0] as Element)

		expect(readout(container)).toMatch(/^50/)

		fireEvent.click(allBySlot(container, 'chart-legend-item')[1] as Element)

		expect(readout(container)).toBeUndefined()
	})

	it('goes with its cell on a heatmap', () => {
		const heatmap = (days: string[]) => (
			<HeatmapChart
				aria-label="Commits"
				data={days.map((day, at) => ({ hour: '9', day, commits: at + 1 }))}
				series={[
					{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: ['#ffffff', '#000000'] },
				]}
				width={400}
				tooltip={CLICK}
			/>
		)

		const { container, rerender } = renderUI(heatmap(['Mon', 'Tue']))

		const { height } = getSlot(container, 'chart-hit').getBoundingClientRect()

		expect(height).toBe(0)

		fireEvent.click(getSlot(container, 'chart-hit'), { clientX: 100, clientY: 1 })

		expect(readout(container)).toContain('Mon')

		rerender(heatmap(['Sun', 'Mon']))

		expect(readout(container)).toContain('Mon')

		rerender(heatmap(['Sun', 'Tue']))

		expect(readout(container)).toBeUndefined()
	})

	it('goes with its group of seats', () => {
		const seats = (groups: SeatChartProps['groups']) => (
			<SeatChart
				aria-label="Seats"
				groups={groups}
				width={400}
				height={200}
				legend={false}
				tooltip={CLICK}
			/>
		)

		const left = { seats: 40, color: 'blue', label: 'Left' } as const

		const right = { seats: 60, color: 'red', label: 'Right' } as const

		const { container, rerender } = renderUI(seats([left, right]))

		const layout = seatLayout(100, 5)

		const fit = seatFit(400, 200, MARK_GAP, seatExtent(layout))

		// The last seat is in the last group.
		const seat = layout.seats.at(-1) ?? { x: 0, y: 0 }

		fireEvent.click(getSlot(container, 'chart-hit'), {
			clientX: fit.cx + seat.x * fit.scale,
			clientY: fit.cy + seat.y * fit.scale,
		})

		expect(readout(container)).toContain('Right')

		rerender(seats([right, left]))

		expect(readout(container)).toContain('Right')

		rerender(seats([left]))

		expect(readout(container)).toBeUndefined()
	})

	it('leaves the readout to the keyboard after a key takes it', () => {
		const { container, rerender } = pinBar([Q1, Q2], 280)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(readout(container)).toContain('Q1')

		// The cursor stays on the first category, and does not follow the old pin.
		rerender(bars([Q3, Q2]))

		expect(readout(container)).toContain('Q3')
	})
})

/** Revenue and costs, with a click that pins, and a rule under both bars. */
function pairs(
	data: { quarter: string; revenue?: number | null; costs?: number | null }[] = [Q1, Q2].map(
		({ quarter }) => ({ quarter }),
	),
	trigger: 'hover' | 'click' = 'click',
) {
	return (
		<BarChart
			aria-label="Revenue and costs"
			data={data.map(({ quarter, revenue = 80, costs = 70 }) => ({ quarter, revenue, costs }))}
			series={[
				{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
				{ xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
			]}
			references={[{ value: 40 }]}
			width={400}
			tooltip={{ trigger }}
		/>
	)
}

/** Whether each series recedes in the open readout. */
const receding = (container: HTMLElement) =>
	allBySlot(container, 'chart-tooltip-row').map((row) => row.className.includes(CHART_RECEDE))

/**
 * The point of the costs bar of Q2, in a hit layer that gets a real box. jsdom
 * gives a box of no size, and new data reads the pointer only inside the box.
 */
function restOnCosts(hit: HTMLElement) {
	const [x = 0, y = 0, width, height] = ['x', 'y', 'width', 'height'].map((name) =>
		Number(hit.getAttribute(name)),
	)

	hit.getBoundingClientRect = () => new DOMRect(x, y, width, height)

	return { clientX: x + 295, clientY: y + 150 }
}

describe('a pointer at rest on a mark', () => {
	it('leaves the emphasis to the keyboard cursor when the data changes', () => {
		const { container, rerender } = renderUI(pairs())

		const hit = getSlot(container, 'chart-hit')

		// A click pins the readout, and the pointer rests on the costs bar of Q2.
		const costs = restOnCosts(hit)

		fireEvent.click(hit, costs)

		fireEvent.pointerMove(hit, costs)

		expect(receding(container)).toEqual([true, false])

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(receding(container)).toEqual([false, true])

		rerender(pairs([{ quarter: 'Q1' }, { quarter: 'Q3' }]))

		expect(receding(container)).toEqual([false, true])
	})

	it('gives the emphasis to a rule that the cursor steps onto', () => {
		const { container, rerender } = renderUI(pairs())

		const hit = getSlot(container, 'chart-hit')

		const costs = restOnCosts(hit)

		const marks = () => getSlot(container, 'chart-marks').getAttribute('class') ?? ''

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		// The pointer takes the emphasis back from the first bar.
		fireEvent.pointerMove(hit, costs)

		// Down from the revenue, over the costs, to the rule.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(marks()).toContain(CHART_RECEDE)

		// The pointer again, and a step along the rule to the next band.
		fireEvent.pointerMove(hit, costs)

		expect(marks()).not.toContain(CHART_RECEDE)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(marks()).toContain(CHART_RECEDE)

		// New data, with the pointer still on the bar.
		rerender(pairs([{ quarter: 'Q1' }, { quarter: 'Q3' }]))

		expect(marks()).toContain(CHART_RECEDE)

		fireEvent.blur(plot)

		// The cursor is gone, so the next new data reads the pointer again.
		rerender(pairs([{ quarter: 'Q1' }, { quarter: 'Q2' }]))

		expect(marks()).not.toContain(CHART_RECEDE)

		expect(hit).toHaveAttribute('data-hit')
	})

	it('keeps the pointer cursor in step with the marks while the keyboard holds the readout', () => {
		const { container, rerender } = renderUI(pairs())

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerMove(hit, restOnCosts(hit))

		expect(hit).toHaveAttribute('data-hit')

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		// The costs bar of Q2 leaves the pointer.
		rerender(pairs([{ quarter: 'Q1' }, { quarter: 'Q2', costs: null }]))

		expect(hit).not.toHaveAttribute('data-hit')
	})

	it('takes the emphasis back from the keyboard with a click', () => {
		const { container } = renderUI(pairs())

		const hit = getSlot(container, 'chart-hit')

		const costs = restOnCosts(hit)

		fireEvent.pointerMove(hit, costs)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.click(hit, costs)

		expect(readout(container)).toContain('Q2')

		expect(receding(container)).toEqual([true, false])
	})

	it('reads new data again after a move takes the emphasis from the keyboard', () => {
		const { container, rerender } = renderUI(pairs())

		const hit = getSlot(container, 'chart-hit')

		const costs = restOnCosts(hit)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.pointerMove(hit, costs)

		expect(receding(container)).toEqual([true, false])

		// The costs bar of Q2 leaves the pointer, so the cursor has the emphasis.
		rerender(pairs([{ quarter: 'Q1' }, { quarter: 'Q2', costs: null }]))

		expect(receding(container)).toEqual([false, true])
	})

	it('leaves a hover chart to the rule under the keyboard cursor', () => {
		const { container, rerender } = renderUI(pairs(undefined, 'hover'))

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerMove(hit, restOnCosts(hit))

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		for (const key of ['ArrowRight', 'ArrowDown', 'ArrowDown']) fireEvent.keyDown(plot, { key })

		rerender(pairs([{ quarter: 'Q1' }, { quarter: 'Q3' }], 'hover'))

		expect(getSlot(container, 'chart-marks').getAttribute('class')).toContain(CHART_RECEDE)

		expect(receding(container)).toEqual([])
	})

	it('reads again after new data removes the stops of the keyboard', () => {
		const { container, rerender } = renderUI(pairs(undefined, 'hover'))

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerMove(hit, restOnCosts(hit))

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		const none = { revenue: null, costs: null }

		rerender(
			pairs(
				[
					{ quarter: 'Q1', ...none },
					{ quarter: 'Q2', ...none },
				],
				'hover',
			),
		)

		rerender(pairs(undefined, 'hover'))

		expect(receding(container)).toEqual([true, false])
	})

	it('lights a slice that comes under it with no move', () => {
		const { container } = renderUI(
			<PieChart
				aria-label="Revenue by quarter"
				data={[Q1, Q2]}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				width={400}
				tooltip={CLICK}
			/>,
		)

		const [first, second] = allBySlot(container, 'chart-slice')

		fireEvent.pointerOver(present(second, 'the second slice'))

		expect(first?.parentElement?.getAttribute('class')).toContain(CHART_RECEDE)

		expect(second?.parentElement?.getAttribute('class')).not.toContain(CHART_RECEDE)

		// From one slice to the other, inside the pie.
		fireEvent.pointerOver(present(first, 'the first slice'), { relatedTarget: second })

		expect(first?.parentElement?.getAttribute('class')).not.toContain(CHART_RECEDE)
	})

	it('gives the emphasis to the keyboard cursor', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue and costs"
				data={[
					{ quarter: 'Q1', revenue: 80, costs: 70 },
					{ quarter: 'Q2', revenue: 80, costs: 70 },
				]}
				series={[
					{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
					{ xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
				]}
				width={400}
			/>,
		)

		const rows = () =>
			allBySlot(container, 'chart-tooltip-row').map((row) => row.className.includes(CHART_RECEDE))

		// The costs bar of Q2.
		fireEvent.pointerMove(getSlot(container, 'chart-hit'), { clientX: 295, clientY: 150 })

		expect(rows()).toEqual([true, false])

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		// The first key goes to the revenue of Q1.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(rows()).toEqual([false, true])
	})
})
