import { describe, expect, it } from 'vitest'
import { BarChart, ComboChart, LineChart } from '../../modules/chart'
import type { ChartReferenceLine } from '../../modules/chart/engine/chart-reference'
import { textExtent } from '../../utilities/text-extent'
import {
	allBySlot,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	present,
	renderUI,
} from '../helpers'
import { axisLabels } from '../helpers/axis-labels'
import { CHART_RECEDE } from '../helpers/recede'

const DATA = [
	{ month: 'Jan', revenue: 40 },
	{ month: 'Feb', revenue: 80 },
	{ month: 'Mar', revenue: 65 },
]

const SERIES = [{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }] as const

const RELEASE: ChartReferenceLine = {
	category: 'Feb',
	label: 'Release',
	description: 'Shipped v2',
}

type ChartOptions = Partial<Parameters<typeof BarChart<(typeof DATA)[number]>>[0]>

function bar(options: ChartOptions = {}) {
	return renderUI(
		<BarChart
			aria-label="Revenue by month"
			data={DATA}
			series={[...SERIES]}
			width={400}
			{...options}
		/>,
	)
}

function line(options: ChartOptions = {}) {
	return renderUI(
		<LineChart
			aria-label="Revenue by month"
			data={DATA}
			series={[...SERIES]}
			width={400}
			{...options}
		/>,
	)
}

/** The drawn line of each reference rule. */
function rules(container: HTMLElement): SVGLineElement[] {
	return allBySlot(container, 'chart-reference-line').map((group) =>
		present<SVGLineElement>(group.querySelector('line'), 'rule line'),
	)
}

/** The x of each category label on the band axis, in order. */
function tickXs(container: HTMLElement): number[] {
	return [...getSlot(container, 'chart-axis-x').querySelectorAll('text')].map((label) =>
		Number(label.getAttribute('x')),
	)
}

describe('a category reference', () => {
	it('draws a vertical rule at the band center of its category on a line chart', () => {
		const { container } = line({ references: [RELEASE] })

		const [rule] = rules(container)

		const [, feb] = tickXs(container)

		expect(rule?.getAttribute('x1')).toBe(String(feb))

		expect(rule?.getAttribute('x2')).toBe(String(feb))

		expect(rule?.getAttribute('y1')).not.toBe(rule?.getAttribute('y2'))
	})

	it('draws at the leading edge of the slot on a chart with bars, between two bars', () => {
		const { container } = bar({ references: [RELEASE] })

		const [rule] = rules(container)

		const [jan = 0, feb = 0] = tickXs(container)

		expect(Number(rule?.getAttribute('x1'))).toBe((jan + feb) / 2)
	})

	it('draws at the leading edge of the slot where only some of the series draw bars', () => {
		const { container } = renderUI(
			<ComboChart
				aria-label="Revenue by month"
				data={DATA}
				series={[
					{ ...SERIES[0], type: 'bar' },
					{ ...SERIES[0], yName: 'Trend', type: 'line' },
				]}
				width={400}
				references={[RELEASE]}
			/>,
		)

		const [rule] = rules(container)

		const [jan = 0, feb = 0] = tickXs(container)

		expect(Number(rule?.getAttribute('x1'))).toBe((jan + feb) / 2)
	})

	it('draws a horizontal rule under a horizontal orientation', () => {
		const { container } = bar({ orientation: 'horizontal', references: [RELEASE] })

		const [rule] = rules(container)

		expect(rule?.getAttribute('y1')).toBe(rule?.getAttribute('y2'))

		expect(rule?.getAttribute('x1')).not.toBe(rule?.getAttribute('x2'))
	})

	it('draws nothing for a category that the chart does not draw', () => {
		const { container } = bar({ references: [{ category: 'Dec', label: 'Launch' }] })

		expect(rules(container)).toHaveLength(0)

		expect(bySlot(container, 'chart-reference-label')).toBeNull()
	})

	it('leaves the value axis as the data sets it', () => {
		const plain = bar()

		const marked = bar({ references: [RELEASE] })

		expect(axisLabels(marked.container, 'chart-axis-y')).toEqual(
			axisLabels(plain.container, 'chart-axis-y'),
		)
	})

	it('stands its label without labels.references, and a rule with no label draws none', () => {
		const { container } = line({ references: [RELEASE, { category: 'Mar' }] })

		expect(rules(container)).toHaveLength(2)

		expect(allBySlot(container, 'chart-reference-label').map((label) => label.textContent)).toEqual(
			['Release'],
		)
	})

	it('keeps its label clear of the line of the data, with room', () => {
		// The chart draws no point markers, so only the line moves the label.
		const { container } = line({ references: [RELEASE] })

		// The line peaks at Feb, the rule of the label, and falls to Mar.
		const d = getSlot(container, 'chart-line').getAttribute('d') ?? ''

		const [, peak, mar] = [...d.matchAll(/[ML]\s*([-\d.]+)[ ,]+([-\d.]+)/g)].map((match) => ({
			x: Number(match[1]),
			y: Number(match[2]),
		}))

		const label = getSlot(container, 'chart-reference-label')

		expect(label.getAttribute('text-anchor')).toBe('start')

		// The label starts at the rule and runs right over the fall to Mar. Its
		// top keeps the room (8) under the line, 40 units into the label.
		const x = Number(label.getAttribute('x')) + 40

		const lineY = peak && mar ? peak.y + ((x - peak.x) * (mar.y - peak.y)) / (mar.x - peak.x) : 0

		expect(Number(label.getAttribute('y')) - 6.5).toBeGreaterThanOrEqual(lineY + 8)
	})

	// The cut label floats its whole readout on hover. The jsdom double has no
	// hover, so the browser suite proves it (`chart-reference-cut-label.test.tsx`).
	it('cuts a label too wide for the space between rules', () => {
		const label = 'Release of the new invoice classifier'

		const { container } = line({
			references: [{ category: 'Jan' }, { category: 'Feb', label }, { category: 'Mar' }],
		})

		const cut = getSlot(container, 'chart-reference-label')

		expect(cut).toHaveAttribute('data-cut')

		expect(cut.textContent).toMatch(/^Rel.*…$/)

		// The cut centers on its rule, and ends the room (8) short of the rule on
		// each side. The width of the cut comes from the table of the font.
		expect(cut).toHaveAttribute('text-anchor', 'middle')

		const [jan, , mar] = rules(container).map((rule) => Number(rule.getAttribute('x1')))

		const half = (textExtent(cut.textContent ?? '', 'xs-semibold')?.width ?? 0) / 2

		expect(Number(cut.getAttribute('x')) - half).toBeGreaterThanOrEqual((jan ?? 0) + 8)

		expect(Number(cut.getAttribute('x')) + half).toBeLessThanOrEqual((mar ?? 0) - 8)
	})

	it('moves its label off a value rule that shows no label', () => {
		/** The y of the one standing label. */
		const labelY = (container: HTMLElement) =>
			Number(getSlot(container, 'chart-reference-label').getAttribute('y'))

		const alone = line({ references: [RELEASE] })

		// A value rule through the label, under `labels.references` off.
		const at = labelY(alone.container)

		const ruleY = (value: number) => {
			const { container } = line({ references: [{ value }] })

			return Number(
				bySlot(container, 'chart-reference-line')?.querySelector('line')?.getAttribute('y1'),
			)
		}

		// The value whose rule runs closest to the label's center.
		const value = [70, 72, 74, 76, 78, 80].reduce((best, next) =>
			Math.abs(ruleY(next) - at) < Math.abs(ruleY(best) - at) ? next : best,
		)

		const crossed = line({ references: [{ value, label: 'Goal' }, RELEASE] })

		expect(allBySlot(crossed.container, 'chart-reference-label')).toHaveLength(1)

		expect(labelY(crossed.container)).not.toBe(at)
	})

	it('takes the pointer through the hit area, and no legend chip, while a value rule keeps both', () => {
		const { container } = bar({
			legend: true,
			references: [RELEASE, { value: 60, label: 'Goal' }],
		})

		const [category, value] = allBySlot(container, 'chart-reference-line')

		// No rule takes the pointer of its own. The hit area resolves both rules.
		expect(category?.getAttribute('pointer-events')).toBe('none')

		expect(value?.getAttribute('pointer-events')).toBe('none')

		const hit = getSlot(container, 'chart-hit')

		// The hit area of jsdom has no size, so the client point is the offset from
		// the corner of the plot.
		const point = (rule: Element | undefined, at: 'x1' | 'y1') => {
			const ruleLine = rule?.querySelector('line')

			fireEvent.pointerMove(hit, {
				clientX:
					at === 'x1' ? Number(ruleLine?.getAttribute('x1')) - Number(hit.getAttribute('x')) : 4,
				clientY:
					at === 'y1' ? Number(ruleLine?.getAttribute('y1')) - Number(hit.getAttribute('y')) : 2,
			})
		}

		const receded = (element: Element | null | undefined) =>
			(element?.getAttribute('class') ?? '').includes(CHART_RECEDE)

		// On the category rule, near the top of the plot and far from the value rule:
		// the marks and the value rule recede, and the category rule stays lit.
		point(category, 'x1')

		expect(receded(getSlot(container, 'chart-marks'))).toBe(true)

		expect([receded(category), receded(value)]).toEqual([false, true])

		// On the value rule, at the left edge of the plot, far from the category rule.
		point(value, 'y1')

		expect([receded(category), receded(value)]).toEqual([true, false])

		expect(allBySlot(container, 'chart-legend-reference').map((chip) => chip.textContent)).toEqual([
			'Goal60',
		])
	})

	it('keys its note in the readout in the direction of the rule, as its legend chip does', () => {
		for (const orientation of ['vertical', 'horizontal'] as const) {
			const { container, unmount } = bar({
				orientation,
				legend: true,
				references: [{ ...RELEASE, legend: true }],
			})

			const plot = getSlot(container, 'chart-plot')

			// The band-axis arrows step onto the category of the rule.
			const step = orientation === 'vertical' ? 'ArrowRight' : 'ArrowDown'

			fireEvent.keyDown(plot, { key: step })

			fireEvent.keyDown(plot, { key: step })

			const direction = (slot: string) =>
				getSlot(container, slot)
					.querySelector('[data-orientation]')
					?.getAttribute('data-orientation')

			// A category rule runs along the value axis: across the plot from the
			// band axis, so vertical on a vertical chart.
			expect(direction('chart-tooltip-note')).toBe(orientation)

			expect(direction('chart-legend-reference')).toBe(orientation)

			unmount()
		}
	})

	it('joins the readout of its category, which the keyboard cursor speaks', async () => {
		const { container } = line({ references: [RELEASE] })

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('Jan, Revenue: 40')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('Feb, Revenue: 80, Release: Shipped v2')

		const [note] = allBySlot(container, 'chart-tooltip-note')

		expect(note?.textContent).toBe('ReleaseShipped v2')
	})

	it('takes no keyboard stop of its own', async () => {
		const { container } = line({ references: [RELEASE] })

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		// Jan has one value, so a step along the value axis finds no other stop.
		for (const key of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown']) {
			fireEvent.keyDown(plot, { key })

			await expectAnnouncement('Jan, Revenue: 40')
		}
	})

	it('names itself in the visually-hidden list with its category and its description', () => {
		const { container } = bar({ references: [RELEASE, { value: 60, label: 'Goal' }] })

		expect(
			[...getSlot(container, 'chart-reference-list').querySelectorAll('li')].map(
				(item) => item.textContent,
			),
		).toEqual(['Release: Feb, Shipped v2', 'Goal: 60'])
	})

	it('names the category in the format of the band axis', () => {
		const { container } = bar({
			references: [RELEASE],
			axes: { x: { format: (value) => `Month ${String(value)}` } },
		})

		expect(getSlot(container, 'chart-reference-list').textContent).toBe(
			'Release: Month Feb, Shipped v2',
		)
	})
})
