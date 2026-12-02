import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { textExtent } from '../../utilities/text-extent'
import { bySlot, renderUI } from '../helpers'
import { axisTexts } from '../helpers/axis-labels'

/**
 * The category labels along the x axis of a vertical chart. jsdom has no SVG
 * text layout, so a label takes the estimate of its width: a fixed advance
 * for each character.
 */
const REGIONS = [
	{ region: 'North America', sales: 5 },
	{ region: 'Europe, Middle East', sales: 9 },
	{ region: 'Asia Pacific', sales: 3 },
	{ region: 'Latin America', sales: 4 },
]

const PEOPLE = [
	{ name: 'Maya', score: 19 },
	{ name: 'Josh', score: 65 },
	{ name: 'Priya', score: 87 },
	{ name: 'Alex', score: 34 },
]

/** The x tick labels of a chart, with the position and anchor of each. */
function xLabels(container: HTMLElement) {
	return axisTexts(container, 'chart-axis-x').map((text) => ({
		label: text.textContent ?? '',
		at: Number(text.getAttribute('x')),
		anchor: text.getAttribute('text-anchor'),
	}))
}

describe('vertical category labels', () => {
	it('centers the labels of a narrow chart under their bars, clear of each other', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Scores by person"
				data={PEOPLE}
				width={320}
				series={[{ xKey: 'name', yKey: 'score', yName: 'Score' }]}
			/>,
		)

		const labels = xLabels(container)

		// Every short name has room, so none drops.
		expect(labels.map((label) => label.label)).toEqual(PEOPLE.map((person) => person.name))

		for (const label of labels) expect(label.anchor).toBe('middle')

		for (const [index, label] of labels.entries()) {
			const next = labels[index + 1]

			if (!next) continue

			const end = label.at + (textExtent(label.label, 'sm')?.width ?? 0) / 2

			const start = next.at - (textExtent(next.label, 'sm')?.width ?? 0) / 2

			expect(end).toBeLessThan(start)
		}
	})

	it('cuts a centered label wider than the frame so that it stays inside', () => {
		const label = 'A category label that runs far past the width of the whole chart frame'

		const { container } = renderUI(
			<BarChart
				aria-label="Sales"
				data={[
					{ region: label, sales: 5 },
					{ region: 'B', sales: 9 },
				]}
				width={480}
				series={[{ xKey: 'region', yKey: 'sales', yName: 'Sales' }]}
			/>,
		)

		const [drawn] = xLabels(container)

		expect(drawn?.label.endsWith('…')).toBe(true)

		// The cut takes its width from the table of the font, as the chart does.
		expect((textExtent(drawn?.label ?? '', 'sm')?.width ?? 0) / 2).toBeLessThanOrEqual(
			drawn?.at ?? 0,
		)
	})

	it('keeps the full label in the data table', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Sales by region"
				data={REGIONS}
				width={320}
				series={[{ xKey: 'region', yKey: 'sales', yName: 'Sales' }]}
			/>,
		)

		expect(bySlot(container, 'chart-table')?.textContent).toContain('North America')
	})
})
