import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { AreaChart } from '../../modules/chart/area-chart'
import { BarChart } from '../../modules/chart/bar-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { getSlot } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'

/**
 * The text of the plot in the server markup of a cartesian chart: the bar
 * values, the point labels, the reference rules with their labels, and the
 * callouts draw in the text layer of the prepaint, which steps apart from the
 * drawing (`cartesianScenes`). The browser suite
 * compares the prepaint with the measured drawing in pixels
 * (`browser/chart-prepaint.test.tsx`).
 */

const DATA = [
	{ m: 'Jan', a: 420, b: 210 },
	{ m: 'Feb', a: 380, b: 260 },
	{ m: 'Mar', a: 510, b: 300 },
	{ m: 'Apr', a: 620, b: 280 },
	{ m: 'May', a: 580, b: 340 },
	{ m: 'Jun', a: 710, b: 390 },
	{ m: 'Jul', a: 760, b: 420 },
	{ m: 'Aug', a: 690, b: 410 },
	{ m: 'Sep', a: 640, b: 380 },
	{ m: 'Oct', a: 720, b: 450 },
	{ m: 'Nov', a: 810, b: 470 },
	{ m: 'Dec', a: 900, b: 520 },
]

const FIRST = { xKey: 'm' as const, yKey: 'a' as const, yName: 'A' }

const SECOND = { xKey: 'm' as const, yKey: 'b' as const, yName: 'B' }

/** The plot box in the server markup of `chart`, which holds each layer of its prepaint. */
function prepaint(chart: ReactElement): HTMLElement {
	return getSlot(serverMarkup(chart), 'chart-plot')
}

/** The count of the elements of `slot` in the prepaint, across its steps. */
function slotCount(element: HTMLElement, slot: string): number {
	return element.querySelectorAll(`[data-slot="${slot}"]`).length
}

describe('chart prepaint text', () => {
	it.for(['vertical', 'horizontal'] as const)('draws the bar values of %s bars', (orientation) => {
		const drawing = prepaint(
			<BarChart
				aria-label="Bars"
				data={DATA.slice(0, 4)}
				series={[FIRST]}
				orientation={orientation}
				labels={{ values: true }}
			/>,
		)

		expect(slotCount(drawing, 'chart-bar-label')).toBeGreaterThan(0)
	})

	it.for([
		{ orientation: 'vertical', thick: true },
		{ orientation: 'horizontal', thick: false },
	] as const)('draws the values of $orientation stacked bars', ({ orientation, thick }) => {
		// A stacked value sits inside its segment, so the thick bars give it room.
		const drawing = prepaint(
			<BarChart
				aria-label="Stacked"
				data={DATA.slice(0, 4)}
				series={[FIRST, SECOND]}
				orientation={orientation}
				stacked
				thick={thick}
				labels={{ values: true }}
			/>,
		)

		expect(slotCount(drawing, 'chart-bar-label')).toBeGreaterThan(0)
	})

	it('writes the texture tiles one time, for the drawing and not for the text', () => {
		const layers = prepaint(
			<BarChart
				aria-label="Bars"
				data={DATA.slice(0, 4)}
				series={[FIRST]}
				labels={{ values: true }}
				texture
			/>,
		).querySelectorAll('[data-slot="chart-prepaint"]')

		expect([...layers].map((layer) => layer.querySelectorAll('pattern').length)).toEqual([1, 0])
	})

	it('draws no text where the drawing goes past its steps', () => {
		// The decimal values of three series change the drawing at more widths than it draws.
		const drawing = prepaint(
			<BarChart
				aria-label="Bars"
				data={[
					{ m: 'Category 0', a: 5, b: 3, c: 9 },
					{ m: 'Category 1', a: 1264.03, b: 432, c: 40 },
					{ m: 'Category 2', a: 1153.06, b: 161, c: 71 },
					{ m: 'Category 3', a: 1042.09, b: 590, c: 102 },
					{ m: 'Category 4', a: 931.12, b: 319, c: 133 },
					{ m: 'Category 5', a: 820.15, b: 48, c: 164 },
				]}
				series={[FIRST, SECOND, { xKey: 'm', yKey: 'c', yName: 'C' }]}
				orientation="horizontal"
				references={[{ value: 300, label: 'Goal' }]}
				labels={{ references: true, values: true }}
			/>,
		)

		// Neither layer draws: the text paints only over a drawing.
		expect(slotCount(drawing, 'chart-prepaint')).toBe(0)
	})

	it('draws the point labels', () => {
		const drawing = prepaint(
			<AreaChart
				aria-label="Area"
				data={DATA}
				series={[FIRST]}
				labels={{ endpoints: true, extremes: true }}
			/>,
		)

		expect(slotCount(drawing, 'chart-value-label')).toBeGreaterThan(0)
	})

	it('draws each reference rule with its standing label, in fixed dashes', () => {
		const drawing = prepaint(
			<LineChart
				aria-label="Lines"
				data={DATA}
				series={[FIRST, SECOND]}
				labels={{ references: true }}
				references={[{ value: 600, label: 'Target' }]}
			/>,
		)

		expect(slotCount(drawing, 'chart-reference-label')).toBeGreaterThan(0)

		// A wide step draws the rule and its label. The spark tier draws no label.
		const step = [...drawing.querySelectorAll<HTMLElement>('[data-prepaint-step]')].at(-1)

		expect(step && slotCount(step, 'chart-reference-line')).toBeGreaterThan(0)

		expect(step && slotCount(step, 'chart-reference-label')).toBe(1)

		for (const line of drawing.querySelectorAll('[data-slot="chart-reference-line"]')) {
			expect(line).toHaveAttribute('stroke-dasharray', '6 4')
		}
	})

	it('draws the value of a rule on a value axis that draws no tick labels', () => {
		// A short horizontal chart: the category names take the labels.
		const drawing = prepaint(
			<BarChart
				aria-label="Bars"
				data={DATA.slice(0, 3)}
				series={[FIRST]}
				orientation="horizontal"
				axes={{ priority: 'x' }}
				height={100}
				references={[{ value: 600, label: 'Target' }]}
			/>,
		)

		const labels = [...drawing.querySelectorAll('[data-slot="chart-reference-label"]')]

		expect(labels.length).toBeGreaterThan(0)

		for (const label of labels) expect(label.textContent).toBe('600')
	})

	it('draws a callout badge', () => {
		const drawing = prepaint(
			<LineChart
				aria-label="Lines"
				data={DATA}
				series={[FIRST]}
				references={[{ category: 'Dec', mark: 'callout', label: 'Peak' }]}
			/>,
		)

		expect(drawing.querySelector('[data-slot="chart-callout"]')).toHaveTextContent('Peak')
	})

	it('draws a callout badge over a stack', () => {
		const drawing = prepaint(
			<BarChart
				aria-label="Stacked"
				data={DATA}
				series={[FIRST, SECOND]}
				stacked
				references={[{ category: 'Dec', mark: 'callout', label: 'Peak' }]}
			/>,
		)

		expect(drawing.querySelector('[data-slot="chart-callout"]')).toHaveTextContent('Peak')
	})

	it('draws the label of a category rule that steps down past the lines', () => {
		// The label keeps the room under each line that it meets, so its spot
		// changes at many widths. The text steps apart from the drawing.
		const drawing = prepaint(
			<LineChart
				aria-label="Lines"
				data={DATA}
				series={[FIRST, SECOND]}
				points
				labels={{ references: true }}
				references={[{ category: 'Dec', label: 'Launch' }]}
			/>,
		)

		expect(slotCount(drawing, 'chart-point')).toBeGreaterThan(0)

		expect(slotCount(drawing, 'chart-reference-label')).toBeGreaterThan(0)

		expect(slotCount(drawing, 'chart-reference-line')).toBeGreaterThan(0)
	})
})
