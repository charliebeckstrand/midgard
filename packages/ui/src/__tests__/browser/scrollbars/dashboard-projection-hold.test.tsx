import { describe, expect, it } from 'vitest'
import type { DashboardLayoutItem } from '../../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import { frame, getSlot, renderUI, screen } from '../../helpers'
import { resizeObserverLoopErrors } from '../helpers/resize-observer-loop'

/**
 * A board in a scroll box with a classic scrollbar holds one state at the
 * threshold of its projection. The saved layout overflows the box, and the
 * projection fits it, so the scrollbar comes and goes with the projection. The
 * scrollbar takes 15 px of the width, and the threshold is inside that band.
 * With no hold, the board switched between the two states on each frame.
 *
 * The case runs with real scrollbars (the `scrollbars` instance of
 * `vitest.browser.config.ts`). With hidden scrollbars, the width of the board
 * does not depend on its height, so no loop can start.
 */
describe('dashboard projection at a classic scrollbar (real browser, real scrollbars)', () => {
	// Tile b starts 35 rows under tile a, so the saved board is 45 rows tall. The
	// projection stacks the two tiles, and each tile keeps its shape at the full
	// width, so the projection is 20 rows tall.
	const LAYOUT: DashboardLayoutItem[] = [
		{ id: 'a', x: 0, y: 0, w: 12, h: 5 },
		{ id: 'b', x: 12, y: 40, w: 12, h: 5 },
	]

	it('holds one state in a box 7 px wider than the threshold', async () => {
		// Tile a starves under 300 px. The box is 307 px wide, and 292 px with the scrollbar.
		renderUI(
			<div style={{ width: 307, height: 120, overflowX: 'hidden', overflowY: 'auto' }}>
				<Dashboard aria-label="Board" layout={{ defaultValue: LAYOUT }}>
					<DashboardTile id="a" title="A" minWidth={144} />

					<DashboardTile id="b" title="B" minWidth={0} />
				</Dashboard>
			</div>,
		)

		const board = screen.getByRole('region', { name: 'Board' })

		const tile = getSlot(board, 'dashboard-tile')

		// The re-pack paints each shelf as one row of auto height.
		const canvas = getSlot(board, 'dashboard-canvas')

		const read = () =>
			`${canvas.style.gridAutoRows === 'auto' ? 'projected' : 'saved'} ${Math.round(tile.getBoundingClientRect().width)}`

		// The first frames measure the canvas and settle it.
		for (let step = 0; step < 4; step++) await frame()

		const loops = resizeObserverLoopErrors()

		// One sample for each frame. A loop through the ResizeObserver can switch on
		// each frame, and a sample on each second frame reads it at one phase.
		const seen: string[] = []

		for (let step = 0; step < 36; step++) {
			await frame()

			seen.push(read())
		}

		// The board holds the projection at the full width of the box, with no scrollbar.
		// The tile reaches half a gutter past each side of the box.
		expect(seen).toEqual(Array.from({ length: 36 }, () => 'projected 319'))

		expect(loops).toEqual([])
	})
})
