import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { act, allBySlot, fireEvent, getSlot, renderUI, screen } from '../helpers'

/**
 * The legend row is a toolbar: one Tab stop, and the arrow keys rove between
 * its controls. The page buttons of a side panel sit inside the toolbar, so they
 * share the one stop, and the arrows reach them from the switches.
 */
describe('chart legend roving', () => {
	const keys = ['A', 'B', 'C', 'D', 'E', 'F', 'G']

	const data: Record<string, string | number>[] = [
		{ month: 'Jan', ...Object.fromEntries(keys.map((key, index) => [key, 10 + index])) },
	]

	const series = keys.map((key) => ({ xKey: 'month', yKey: key }))

	function chart() {
		return renderUI(
			<BarChart
				aria-label="Traffic by source"
				data={data}
				series={series}
				width={640}
				height={320}
				legend="right"
			/>,
		)
	}

	it('keeps the page buttons off the Tab order at rest', () => {
		const { container } = chart()

		const legend = getSlot(container, 'chart-legend')

		const pages = allBySlot(legend, 'chart-legend-page') as HTMLButtonElement[]

		expect(pages).toHaveLength(2)

		for (const button of pages) expect(button.tabIndex).toBe(-1)

		const stops = Array.from(legend.querySelectorAll<HTMLElement>('button')).filter(
			(button) => button.tabIndex === 0,
		)

		expect(stops).toHaveLength(1)
	})

	it('keeps the page at an end of the range when its page button is pressed', () => {
		const { container } = chart()

		const page = () => getSlot(container, 'chart-legend-pagination').textContent ?? ''

		const previous = screen.getByRole('button', { name: 'Previous legend entries' })

		const next = screen.getByRole('button', { name: 'Next legend entries' })

		const first = page()

		// The first page has no page before it.
		fireEvent.click(previous)

		expect(page()).toBe(first)

		fireEvent.click(next)

		const last = page()

		expect(last).not.toBe(first)

		// The last page has no page after it.
		fireEvent.click(next)

		expect(page()).toBe(last)

		fireEvent.click(previous)

		expect(page()).toBe(first)
	})

	it('roves from the switches to the page buttons with the arrows', () => {
		const { container } = chart()

		const switches = allBySlot(container, 'chart-legend-item') as HTMLButtonElement[]

		const last = switches.at(-1) as HTMLButtonElement

		act(() => last.focus())

		fireEvent.keyDown(last, { key: 'ArrowDown' })

		expect(document.activeElement).toBe(
			screen.getByRole('button', { name: 'Previous legend entries' }),
		)

		fireEvent.keyDown(document.activeElement as Element, { key: 'ArrowDown' })

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next legend entries' }))
	})
})
