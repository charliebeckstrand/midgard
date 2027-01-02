import { describe, expect, it } from 'vitest'
import { act, allBySlot, bySlot, fireEvent, getSlot, present, renderUI, waitFor } from '../helpers'
import { FIXTURE_ROWS } from '../helpers/map-geography'
import { renderNavigable } from '../helpers/map-navigable'
import { categoricalPlat } from '../helpers/map-plat'

/** Alpha and Beta have a category of the list, and Gamma has none. */
const ROWS = [...FIXTURE_ROWS, { state: 'C', zone: 'Unknown' }]

const DETAILED = {
	data: ROWS,
	categories: [{ value: 'East' }, { value: 'West' }],
	regionDetail: ({ state }: { state: string }) => [
		{ value: '59%', label: `Leader ${state}`, color: 'red' as const },
		{ value: '99%', label: 'reporting' },
	],
}

function openTooltip(container: HTMLElement, index: number) {
	const region = container.querySelector(`[data-region-index="${index}"]`)

	fireEvent.pointerEnter(present(region, 'the region'), { clientX: 40, clientY: 20 })

	return bySlot(container, 'tooltip-content')
}

describe('MapPlat regionDetail', () => {
	it('shows the lines under the category in the tooltip, each value before its label', () => {
		const { container } = renderUI(categoricalPlat(DETAILED))

		expect(openTooltip(container, 0)?.textContent).toMatch(
			/Alpha.*East.*59%.*Leader A.*99%.*reporting/,
		)
	})

	it('hides the swatch of a line with no color, and keeps its place', () => {
		const { container } = renderUI(categoricalPlat(DETAILED))

		const tooltip = present(openTooltip(container, 0), 'the tooltip')

		const hidden = allBySlot(tooltip, 'swatch').map((swatch) =>
			(swatch.getAttribute('class') ?? '').split(' ').includes('invisible'),
		)

		expect(hidden).toEqual([false, false, true])
	})

	it('inks the swatch of a line in a raw CSS color', () => {
		const { container } = renderUI(
			categoricalPlat({
				...DETAILED,
				regionDetail: () => [{ value: '59%', color: 'rgb(255, 204, 0)' }],
			}),
		)

		const tooltip = present(openTooltip(container, 0), 'the tooltip')

		expect(allBySlot(tooltip, 'swatch').at(-1)?.style.color).toBe('rgb(255, 204, 0)')
	})

	it('shows only the lines of the pointed region after a region with two equal lines', () => {
		const lines: Record<string, { value: string }[]> = {
			A: [{ value: 'No data' }, { value: 'No data' }, { value: 'Alpha line' }],
			B: [{ value: 'Beta line' }],
		}

		const { container } = renderUI(
			categoricalPlat({
				...DETAILED,
				regionDetail: ({ state }: { state: string }) => lines[state] ?? [],
			}),
		)

		expect(openTooltip(container, 0)?.textContent).toMatch(/No data.*No data.*Alpha line/)

		expect(openTooltip(container, 1)?.textContent).toBe('BetaWestBeta line')
	})

	it('shows the lines under the name of a region with no listed category', () => {
		const { container } = renderUI(categoricalPlat(DETAILED))

		expect(openTooltip(container, 2)?.textContent).toMatch(/Gamma.*59%.*Leader C/)
	})

	it('answers the pointer and fills the table where no row has a listed category', () => {
		const { container } = renderUI(
			categoricalPlat({ ...DETAILED, data: [{ state: 'C', zone: 'Unknown' }] }),
		)

		expect(openTooltip(container, 2)?.textContent).toMatch(/Gamma.*59%.*Leader C/)

		expect(getSlot(container, 'map-table').textContent).toContain('59% Leader C')
	})

	it('takes the lines away with a category that the legend toggled off', () => {
		const { container } = renderUI(
			categoricalPlat({
				...DETAILED,
				defaultHiddenItems: new Set(['category:East']),
				nameRegions: true,
			}),
		)

		expect(openTooltip(container, 0)?.textContent).toBe('Alpha')
	})

	it('writes the lines after the value in the data table', () => {
		const { container } = renderUI(categoricalPlat(DETAILED))

		const cells = Array.from(
			getSlot(container, 'map-table').querySelectorAll('tbody td'),
			(cell) => cell.textContent,
		)

		expect(cells).toEqual([
			'East, 59% Leader A, 99% reporting',
			'West, 59% Leader B, 99% reporting',
			'59% Leader C, 99% reporting',
		])
	})

	it('follows a new regionDetail over the same rows', () => {
		const { container, rerender } = renderUI(categoricalPlat(DETAILED))

		rerender(categoricalPlat({ ...DETAILED, regionDetail: () => [{ value: 'Called' }] }))

		expect(getSlot(container, 'map-table').textContent).toContain('East, Called')

		expect(openTooltip(container, 0)?.textContent).toMatch(/East.*Called/)
	})

	it('speaks the lines at a step of the keyboard cursor', async () => {
		const { plot } = renderNavigable(categoricalPlat(DETAILED))

		act(() => plot.focus())

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await waitFor(() =>
			expect(document.body.textContent).toMatch(/\w+, \w+, 59% Leader \w, 99% reporting/),
		)
	})
})
