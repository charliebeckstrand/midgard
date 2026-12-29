import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { BarChart } from '../../../modules/chart/bar-chart'
import { SeatChart } from '../../../modules/chart/seat-chart'
import { allBySlot, frames, getSlot, renderUI, screen, waitFor } from '../../helpers'

/**
 * The legend of a seat chart is a key, with no switches. A narrow chart whose
 * legend shares the box of the plot folds the entries that do not fit into the
 * `+N` chip, so the chip must stay live: it is the only way to the names of
 * those groups. The browser enforces `inert`, and the popover comes from the
 * live floating engine, so this case runs in the `floating-ui` instance.
 */
describe('inert chart legend overflow (real browser)', () => {
	beforeAll(() => page.viewport(1000, 700))

	const names = ['PL', 'MDB', 'PT', 'PP', 'Republicanos', 'PSD', 'PSB', 'Novo', 'Rede', 'PDT']

	const chart = () => (
		<SeatChart
			aria-label="Senate seats"
			groups={names.map((label) => ({ seats: 4, color: 'zinc', label }))}
			width={345}
		/>
	)

	const chip = () => screen.findByRole('button', { name: /^Show \d+ more/ })

	it('wraps to every group, with no chip, when the plot has a height of its own', async () => {
		const { container } = renderUI(
			<SeatChart
				aria-label="Senate seats"
				groups={names.map((label) => ({ seats: 4, color: 'zinc', label }))}
				width={345}
				height={220}
			/>,
		)

		await frames()

		const items = allBySlot(container, 'chart-legend-item')

		expect(items.map((item) => item.textContent)).toEqual(names)

		const rows = new Set(items.map((item) => item.getBoundingClientRect().top))

		expect(rows.size).toBeGreaterThan(1)

		expect(screen.queryByRole('button', { name: /^Show \d+ more/ })).toBeNull()

		// The rows add to the chart, and take nothing from the plot.
		expect(getSlot(container, 'chart-plot').getBoundingClientRect().height).toBe(220)
	})

	it('opens and closes the entries that do not fit as a list of keys', async () => {
		const { container } = renderUI(chart())

		await userEvent.click(await chip())

		const list = await screen.findByRole('list')

		const shown = allBySlot(container, 'chart-legend-item').map((item) => item.textContent)

		const folded = screen.getAllByRole('listitem').map((item) => item.textContent)

		expect([...shown, ...folded]).toEqual(names)

		// The entries are keys, so the popover holds no switch.
		expect(list.querySelector('button')).toBeNull()

		await userEvent.click(await chip())

		await waitFor(() => expect(screen.queryByRole('list')).toBeNull())
	})

	it('makes the chip the one Tab stop of the legend', async () => {
		const { container } = renderUI(chart())

		const more = await chip()

		// The plot is the first Tab stop.
		await userEvent.tab()
		await userEvent.tab()

		expect(document.activeElement).toBe(more)

		await userEvent.keyboard('{ArrowLeft}')

		expect(document.activeElement).toBe(more)

		expect(getSlot(container, 'chart-legend')).toHaveRole('toolbar')
	})

	it('lets the keyboard scroll a list of keys that is too long for the popover', async () => {
		renderUI(
			<SeatChart
				aria-label="Senate seats"
				groups={Array.from({ length: 30 }, (_, index) => ({
					seats: 2,
					color: 'zinc',
					label: `Party ${index}`,
				}))}
				width={345}
			/>,
		)

		await userEvent.click(await chip())

		const list = getSlot(document, 'chart-legend-overflow')

		await waitFor(() => expect(list).toHaveAttribute('tabindex', '0'))
	})

	it('adds no Tab stop to a long list of switches, which the keyboard scrolls already', async () => {
		const keys = Array.from({ length: 30 }, (_, index) => `Party ${index}`)

		const data: Record<string, string | number>[] = [
			{ q: 'Q1', ...Object.fromEntries(keys.map((key) => [key, 10])) },
		]

		renderUI(
			<BarChart
				aria-label="Votes"
				data={data}
				series={keys.map((key) => ({ xKey: 'q', yKey: key, yName: key }))}
				width={345}
				height={220}
			/>,
		)

		await userEvent.click(await chip())

		const list = await waitFor(() => getSlot(document, 'chart-legend-overflow'))

		await waitFor(() => expect(list.scrollHeight).toBeGreaterThan(list.clientHeight))
		await frames()

		expect(list).not.toHaveAttribute('tabindex')
	})

	const votes: Record<string, string | number>[] = [
		{ q: 'Q1', ...Object.fromEntries(names.map((name) => [name, 10])) },
	]

	it.each([
		['key', true],
		['switch', false],
	])('strikes through and dims the %s of a series that is hidden', async (_entry, inert) => {
		renderUI(
			<BarChart
				aria-label="Votes"
				data={votes}
				series={names.map((name) => ({ xKey: 'q', yKey: name, yName: name }))}
				hiddenItems={new Set(['PL', 'PDT'])}
				legend={{ inert }}
				width={345}
				height={220}
			/>,
		)

		await userEvent.click(await chip())

		const list = await waitFor(() => getSlot(document, 'chart-legend-overflow'))

		const slot = inert ? 'chart-legend-key' : 'chart-legend-item'

		const looks = allBySlot(list, slot).map((item) => ({
			off: item.textContent === 'PL' || item.textContent === 'PDT',
			struck: getComputedStyle(getSlot(item, 'text')).textDecorationLine === 'line-through',
			opacity: getComputedStyle(getSlot(item, 'swatch')).opacity,
		}))

		expect(looks.some((look) => look.off)).toBe(true)

		for (const { off, struck, opacity } of looks)
			expect({ struck, opacity }).toEqual({ struck: off, opacity: off ? '0.4' : '1' })
	})
})
