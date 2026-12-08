import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { DashboardLayoutItem } from '../../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import { getSlot, renderUI, screen } from '../../helpers'
import { tooltipAfterHover } from '../helpers/tooltip'

/**
 * The hint button of a dashboard tile on a fine pointer, against the real
 * floating engine and the real layout. The jsdom suite mocks
 * `@floating-ui/react` and applies no CSS, so the tooltip and the truncation
 * show only here. `coarse/dashboard-tile-hint.test.tsx` holds the tap of a
 * touch screen.
 */
describe('dashboard tile hint (real browser)', () => {
	const HINT = 'Click a bar to filter the other tiles'

	const LONG = 'Revenue by region across every store this quarter'

	// At 960 px, a column is 40 px. A tile of 4 columns clips the long title, and
	// a tile of 12 columns leaves room after a short title.
	const layout = (w: number): DashboardLayoutItem[] => [{ id: 'revenue', x: 0, y: 0, w, h: 12 }]

	function Board({
		title,
		description,
		hint = HINT,
		w = 4,
		onTileError,
	}: {
		title: string
		description?: string
		hint?: ReactNode
		w?: number
		onTileError?: (id: string, error: unknown) => void
	}) {
		return (
			<div style={{ width: 960 }}>
				<button type="button">before</button>

				<Dashboard aria-label="Board" layout={{ value: layout(w) }} onTileError={onTileError}>
					<DashboardTile
						id="revenue"
						title={title}
						description={description}
						hint={hint}
						expandable
						minWidth={0}
					>
						<p>Chart</p>
					</DashboardTile>
				</Dashboard>
			</div>
		)
	}

	it('keeps the hint button whole next to the end of a title that truncates', async () => {
		const { container } = renderUI(<Board title={LONG} />)

		const title = getSlot(container, 'card-title')

		const button = screen.getByRole('button', { name: `About ${LONG}` })

		await expect.poll(() => title.scrollWidth > title.clientWidth).toBe(true)

		const titleBox = title.getBoundingClientRect()

		const buttonBox = button.getBoundingClientRect()

		const expand = getSlot(container, 'dashboard-tile-expand').getBoundingClientRect()

		// The button keeps the size of a bare icon button, and sits between the title and the expand control.
		expect(buttonBox.width).toBeCloseTo(buttonBox.height, 0)

		expect(buttonBox.left).toBeGreaterThanOrEqual(titleBox.right)

		expect(buttonBox.right).toBeLessThanOrEqual(expand.left)
	})

	it('sits next to the end of a title that fits, not at the far end of the row', async () => {
		const { container } = renderUI(<Board title="Revenue" w={12} />)

		const title = getSlot(container, 'card-title')

		const button = screen.getByRole('button', { name: 'About Revenue' })

		const expand = getSlot(container, 'dashboard-tile-expand')

		await expect.poll(() => button.getBoundingClientRect().width).toBeGreaterThan(0)

		const gap = button.getBoundingClientRect().left - title.getBoundingClientRect().right

		// The gap is the gap of the header row, less the pad that the negative margin of the button cancels.
		expect(gap).toBeGreaterThan(0)

		expect(gap).toBeLessThan(16)

		const middle = (box: DOMRect) => box.top + box.height / 2

		expect(
			Math.abs(middle(button.getBoundingClientRect()) - middle(title.getBoundingClientRect())),
		).toBeLessThanOrEqual(1)

		expect(
			expand.getBoundingClientRect().left - button.getBoundingClientRect().right,
		).toBeGreaterThan(100)
	})

	it('keeps the hint button and the controls on the title line of a tile with a description', async () => {
		const { container } = renderUI(
			<Board title="Revenue" description="Sales across every store in each region" w={12} />,
		)

		const title = getSlot(container, 'card-title').getBoundingClientRect()

		const button = screen.getByRole('button', { name: 'About Revenue' })

		await expect.poll(() => button.getBoundingClientRect().height).toBeGreaterThan(0)

		const middle = (box: DOMRect) => box.top + box.height / 2

		const hint = button.getBoundingClientRect()

		const expand = getSlot(container, 'dashboard-tile-expand').getBoundingClientRect()

		const description = getSlot(container, 'card-description').getBoundingClientRect()

		// The button follows the title, not the longer description.
		expect(hint.left - title.right).toBeLessThan(16)

		expect(hint.left).toBeLessThan(description.right)

		expect(Math.abs(middle(hint) - middle(title))).toBeLessThanOrEqual(1)

		expect(Math.abs(middle(expand) - middle(title))).toBeLessThanOrEqual(1)

		// The description goes under the bar.
		expect(description.top).toBeGreaterThanOrEqual(Math.max(hint.bottom, expand.bottom) - 1)
	})

	it('shows the hint in a tooltip on hover', async () => {
		renderUI(<Board title="Revenue" />)

		await userEvent.hover(screen.getByRole('button', { name: 'About Revenue' }))

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(HINT)
	})

	// A keyboard focus in the tile shows the reveal of a cut title. A focus on
	// the hint button shows the hint, so the reveal does not also show.
	it('shows only the hint when the keyboard focus is on the hint button of a cut title', async () => {
		const { container } = renderUI(<Board title={LONG} />)

		const title = getSlot(container, 'card-title')

		await expect.poll(() => title.scrollWidth > title.clientWidth).toBe(true)

		const before = screen.getByRole('button', { name: 'before' })

		await userEvent.hover(before)

		before.focus()

		await userEvent.tab()

		expect(document.activeElement).toBe(screen.getByRole('button', { name: `About ${LONG}` }))

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(HINT)

		expect(await tooltipAfterHover()).toBe(tip)

		expect(screen.getAllByRole('tooltip')).toHaveLength(1)

		// Escape closes the hint, and the reveal of the title does not take its place.
		await userEvent.keyboard('{Escape}')

		await expect.poll(() => screen.queryByRole('tooltip')).toBeNull()

		expect(await tooltipAfterHover()).toBeNull()
	})

	it('confines an error in the hint to its tooltip, and reports it', async () => {
		const onTileError = vi.fn()

		vi.spyOn(console, 'error').mockImplementation(() => {})

		function Broken(): never {
			throw new Error('hint failed')
		}

		renderUI(<Board title="Revenue" hint={<Broken />} onTileError={onTileError} />)

		await userEvent.hover(screen.getByRole('button', { name: 'About Revenue' }))

		await expect.poll(() => onTileError.mock.calls.length).toBeGreaterThan(0)

		expect(onTileError).toHaveBeenCalledWith('revenue', expect.any(Error))

		expect(screen.getByRole('group', { name: 'Revenue' })).toHaveTextContent('Chart')

		expect(screen.queryByRole('alert')).toBeNull()
	})
})
