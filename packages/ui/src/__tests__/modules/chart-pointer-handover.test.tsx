import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { PieChart } from '../../modules/chart/pie-chart'
import { bySlot, fireEvent, getSlot, renderUI } from '../helpers'
import { CHART_RECEDE } from '../helpers/recede'

/**
 * The pointer and the keyboard write one hover. A pointer can rest on the plot
 * while the keyboard moves the readout. What then happens to the pointer or to
 * the plot must leave the readout of the keyboard alone.
 */

const DATA = [
	{ quarter: 'Q1', revenue: 40 },
	{ quarter: 'Q2', revenue: 80 },
]

/** The same categories with other values. */
const NEXT = [
	{ quarter: 'Q1', revenue: 44 },
	{ quarter: 'Q2', revenue: 70 },
]

/** A point in the bar of Q2. jsdom boxes sit at 0, so it needs no offset. */
const ON_Q2 = { clientX: 280, clientY: 100 }

/** A bar chart, 400 px wide. */
function bars(data = DATA, props: { tooltip?: { trigger: 'click' } } = {}) {
	return (
		<BarChart
			aria-label="Revenue by quarter"
			data={data}
			series={[{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }]}
			width={400}
			{...props}
		/>
	)
}

/** The text of the open readout, or `undefined` with none. */
const readout = (container: HTMLElement) => bySlot(container, 'tooltip-content')?.textContent

/** Renders the chart with the pointer at rest on Q2 and the keyboard cursor on Q1. */
function handOver() {
	const { container, rerender } = renderUI(bars())

	const hit = getSlot(container, 'chart-hit')

	hit.getBoundingClientRect = () => new DOMRect(0, 0, 400, 225)

	fireEvent.pointerMove(hit, ON_Q2)

	expect(readout(container)).toContain('Q2')

	const plot = getSlot(container, 'chart-plot')

	fireEvent.focus(plot)

	fireEvent.keyDown(plot, { key: 'ArrowRight' })

	expect(readout(container)).toContain('Q1')

	return { container, rerender, hit }
}

describe('a pointer at rest under a readout of the keyboard', () => {
	it('keeps the readout when the page scrolls', () => {
		const { container } = handOver()

		fireEvent.scroll(window)

		expect(readout(container)).toContain('Q1')
	})

	it('keeps the readout when the pointer leaves the plot', () => {
		const { container, hit } = handOver()

		fireEvent.pointerLeave(hit)

		expect(readout(container)).toContain('Q1')
	})

	it('keeps the readout when the data changes', () => {
		const { container, rerender } = handOver()

		rerender(bars(NEXT))

		expect(readout(container)).toContain('Q1')

		expect(readout(container)).toContain('44')
	})

	it('takes the readout back when the pointer moves', () => {
		const { container, hit } = handOver()

		fireEvent.pointerMove(hit, { ...ON_Q2, clientX: 282 })

		expect(readout(container)).toContain('Q2')

		fireEvent.pointerLeave(hit)

		expect(readout(container)).toBeUndefined()
	})

	it('keeps the readout of a pie when the page scrolls and the pointer leaves', () => {
		const { container } = renderUI(
			<PieChart
				aria-label="Revenue by quarter"
				data={DATA}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				width={400}
			/>,
		)

		const slice = container.querySelectorAll('[data-slot="chart-slice"]')[1] as Element

		fireEvent.pointerEnter(slice, ON_Q2)

		expect(readout(container)).toContain('Q2')

		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(readout(container)).toContain('Q1')

		fireEvent.scroll(window)

		expect(readout(container)).toContain('Q1')

		fireEvent.pointerLeave(getSlot(container, 'chart-slices'))

		expect(readout(container)).toContain('Q1')
	})
})

describe('a pointer at rest under the click trigger', () => {
	it('lets go of its mark when new data moves the mark away', () => {
		const two = (data: typeof DATA) => bars(data, { tooltip: { trigger: 'click' } })

		const { container, rerender } = renderUI(two(DATA))

		const hit = getSlot(container, 'chart-hit')

		hit.getBoundingClientRect = () => new DOMRect(0, 0, 400, 225)

		fireEvent.pointerMove(hit, ON_Q2)

		const dimmed = () => container.innerHTML.includes(CHART_RECEDE)

		expect(dimmed()).toBe(true)

		// Q2 is now a low bar, so the pointer rests over the bare plot.
		rerender(
			two([
				{ quarter: 'Q1', revenue: 80 },
				{ quarter: 'Q2', revenue: 1 },
			]),
		)

		expect(dimmed()).toBe(false)
	})
})
