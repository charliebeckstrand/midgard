import { describe, expect, it } from 'vitest'
import { LineChart, PieChart, ScatterChart, SeatChart } from '../../../modules/chart'
import { baseline } from '../../a11y/cases'
import { present, renderUI } from '../../helpers'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The legend keys of a line chart and a scatter chart under forced colors. Forced colors do not
 * change the stroke of a line or the fill of a disc, so each mark keeps the hue of its series.
 * The key of each mark must keep that hue too, or the reader cannot match a key to its mark: a
 * key in `CanvasText` matches no line. A solid key fills with the hue, a dashed key runs in it,
 * and the key of a disc takes no hatch. A mark in a raw color keeps its fill, so its key keeps
 * the raw color, and a slot slice beside it keeps its hatch. Forced colors do not change the fill of a heatmap cell or
 * a choropleth region either, so the track of a range legend keeps its gradient.
 */

type Quarter = { quarter: string; revenue: number; costs: number }

const rows: Quarter[] = [
	{ quarter: 'Q1', revenue: 40, costs: 24 },
	{ quarter: 'Q2', revenue: 80, costs: 31 },
	{ quarter: 'Q3', revenue: 65, costs: 28 },
]

/** The legend keys under `container`, in the order of the legend. */
function keys(container: HTMLElement): HTMLElement[] {
	return [...container.querySelectorAll<HTMLElement>('[data-slot=swatch]')].filter(
		(key) => key.closest('[aria-hidden=true]') === null,
	)
}

/** The ink of a key: its fill, or the color of its dashed run. */
function ink(key: HTMLElement): string {
	const style = getComputedStyle(key)

	if (key.dataset.variant !== 'dashed') return style.backgroundColor

	return (
		style.backgroundImage.match(/(?:oklch|oklab|rgba?|color)\([^)]*\)/)?.[0] ??
		style.backgroundImage
	)
}

describe('chart legend keys under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('keys each line, a dashed line, and a dashed rule in the hue of its mark', () => {
			const { container } = renderUI(
				<LineChart
					aria-label="Revenue and costs by quarter"
					data={rows}
					series={[
						{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
						{ xKey: 'quarter', yKey: 'costs', yName: 'Costs', dashed: true },
					]}
					references={[{ value: 55, label: 'Target', color: 'green', legend: true }]}
					width={360}
				/>,
			)

			const legend = keys(container)

			expect(legend.map((key) => key.dataset.variant)).toEqual(['solid', 'dashed', 'dashed'])

			const inks = legend.map(ink)

			for (const [index, key] of legend.entries()) {
				expect(inks[index]).toBe(getComputedStyle(key).color)

				expect(inks[index]).not.toBe(systemColor('CanvasText'))
			}

			expect(new Set(inks).size).toBe(3)
		})

		it('keys each disc in the hue of its series, with no hatch', () => {
			const { container } = renderUI(
				<ScatterChart
					aria-label="Costs against revenue"
					data={rows}
					series={[
						{ xKey: 'revenue', yKey: 'costs', yName: 'Costs' },
						{ xKey: 'costs', yKey: 'revenue', yName: 'Revenue' },
					]}
					width={360}
				/>,
			)

			const legend = keys(container)

			expect(legend).toHaveLength(2)

			for (const key of legend) {
				const style = getComputedStyle(key)

				expect(style.backgroundColor).toBe(style.color)

				expect(style.backgroundColor).not.toBe(systemColor('CanvasText'))

				expect(key.querySelector('svg')).toBeNull()
			}
		})

		it('keys a slice in a raw color in that color, and hatches a slot slice', () => {
			const { container } = renderUI(
				<PieChart
					aria-label="Revenue by quarter"
					data={rows}
					series={[{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }]}
					colors={{ Q1: '#e11d48' }}
					width={360}
				/>,
			)

			const [raw, slot] = keys(container)

			const style = getComputedStyle(present(raw, 'the key of the raw slice'))

			expect(style.backgroundColor).toBe(style.color)

			expect(style.backgroundColor).not.toBe(systemColor('CanvasText'))

			expect(raw?.querySelector('svg')).toBeNull()

			expect(slot?.querySelector('svg')).not.toBeNull()
		})

		it('keys each group of seats in the hue of its discs, with no hatch', () => {
			const { container } = renderUI(
				<SeatChart
					aria-label="Senate seats"
					groups={[
						{ seats: 47, color: 'blue', label: 'Democrats' },
						{ seats: 47, color: 'red', label: 'Republicans' },
					]}
					legend
					width={360}
				/>,
			)

			const legend = keys(container)

			expect(legend).toHaveLength(2)

			for (const key of legend) {
				const style = getComputedStyle(key)

				expect(style.backgroundColor).toBe(style.color)

				expect(style.backgroundColor).not.toBe(systemColor('CanvasText'))

				expect(key.querySelector('svg')).toBeNull()
			}
		})

		it.each(
			baseline
				.filter((entry) => /^(heatmap|choropleth) chart$/.test(entry.name))
				.map((entry) => [entry.name, entry.element] as const),
		)('keeps the scale of the range legend of a %s', (_name, element) => {
			const { container } = renderUI(element)

			const track = present(
				container.querySelector<HTMLElement>('[role=slider][data-slot$=-track]'),
				'the track of the range legend',
			)

			const style = getComputedStyle(track)

			expect(style.backgroundImage).toMatch(/^linear-gradient/)

			expect(`${style.outlineStyle} ${style.outlineColor}`).toBe(
				`solid ${systemColor('CanvasText')}`,
			)
		})
	})
})
