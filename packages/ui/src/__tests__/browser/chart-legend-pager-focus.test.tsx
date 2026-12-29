import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { BarChart } from '../../modules/chart/bar-chart'
import { getSlot, renderUI, screen, waitFor } from '../helpers'

/**
 * A side-panel legend past five entries pages them. The pager keeps the focus
 * at the end of the range (WCAG 2.4.3). A natively disabled button drops the
 * focus to the body, so the button at an end announces `aria-disabled` and
 * ignores the press. The focus fixup is the engine's own, so this case runs in
 * the browser.
 */
describe('chart legend pager focus (real browser)', () => {
	// The panel rail engages at the chart's `@sm` width, which 640px clears.
	beforeAll(() => page.viewport(960, 640))

	const keys = ['A', 'B', 'C', 'D', 'E', 'F', 'G']

	const data: Record<string, string | number>[] = [
		{ month: 'Jan', ...Object.fromEntries(keys.map((key, index) => [key, 10 + index])) },
	]

	const series = keys.map((key) => ({ xKey: 'month', yKey: key }))

	it('keeps the focus on Next when it reaches the last page', async () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Traffic by source"
				data={data}
				series={series}
				width={640}
				height={320}
				legend="right"
			/>,
		)

		const pager = getSlot(container, 'chart-legend-pagination')

		const next = screen.getByRole('button', { name: 'Next legend entries' })

		const previous = screen.getByRole('button', { name: 'Previous legend entries' })

		// Seven entries make two pages.
		expect(pager).toHaveTextContent('1 / 2')

		next.focus()
		await userEvent.keyboard('{Enter}')
		await waitFor(() => expect(pager).toHaveTextContent('2 / 2'))

		expect(document.activeElement).toBe(next)

		expect(next).toHaveAttribute('aria-disabled', 'true')

		// A press at the end does nothing.
		await userEvent.keyboard('{Enter}')

		expect(pager).toHaveTextContent('2 / 2')

		expect(document.activeElement).toBe(next)

		// Previous leads back to the first page, where it announces the end.
		previous.focus()
		await userEvent.keyboard('{Enter}')
		await waitFor(() => expect(pager).toHaveTextContent('1 / 2'))

		expect(document.activeElement).toBe(previous)

		expect(previous).toHaveAttribute('aria-disabled', 'true')

		expect(next).not.toHaveAttribute('aria-disabled')
	})

	it('says the page in a sentence, and hides the slash from a screen reader', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Traffic by source"
				data={data}
				series={series}
				width={640}
				height={320}
				legend="right"
			/>,
		)

		const pager = getSlot(container, 'chart-legend-pagination')

		const sentence = pager.querySelector('.sr-only')

		expect(sentence).toHaveTextContent('Page 1 of 2')

		// The visible count sits beside the sentence, out of the accessibility tree.
		expect(sentence?.previousElementSibling).toHaveAttribute('aria-hidden', 'true')

		expect(sentence?.previousElementSibling).toHaveTextContent('1 / 2')
	})

	it('pages the entries of an inert legend, which take no focus', async () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Traffic by source"
				data={data}
				series={series}
				width={640}
				height={320}
				legend={{ placement: 'right', inert: true }}
			/>,
		)

		const next = screen.getByRole('button', { name: 'Next legend entries' })

		await userEvent.click(next)
		await waitFor(() =>
			expect(getSlot(container, 'chart-legend-pagination')).toHaveTextContent('2 / 2'),
		)

		const entry = getSlot(container, 'chart-legend-item')

		entry.focus()

		expect(document.activeElement).not.toBe(entry)

		// The page buttons are one Tab stop, and the arrow keys move between them.
		next.focus()
		await userEvent.keyboard('{ArrowUp}')

		expect(document.activeElement).toBe(
			screen.getByRole('button', { name: 'Previous legend entries' }),
		)
	})
})
