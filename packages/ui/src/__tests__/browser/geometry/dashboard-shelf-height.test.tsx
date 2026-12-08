import { describe, expect, it } from 'vitest'
import type { DashboardLayoutItem } from '../../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import { getSlot, present, renderUI, screen } from '../../helpers'

/**
 * In the re-pack of a narrow board, the tiles of one shelf have one height. A
 * tile with `fitContent` that is taller than its row span makes the shelf
 * taller, and a tile of fixed shape beside it stretches to the shelf. Content
 * that is taller than a tile of fixed shape scrolls in the tile and does not
 * make the shelf taller. The heights come from the grid of the board, which
 * jsdom can't measure, so this rides the real browser.
 */

// A rounded length drifts from the exact length by less than this.
const PIXEL = 1

// Each tile is 8 of 24 columns, under its minimum width on a board 600 px wide.
// The re-pack then puts two tiles on a shelf.
const LAYOUT: DashboardLayoutItem[] = [
	{ id: 'a', x: 0, y: 0, w: 8, h: 12 },
	{ id: 'b', x: 8, y: 0, w: 8, h: 12 },
	{ id: 'c', x: 16, y: 0, w: 8, h: 12 },
]

/** A board 600 px wide: tile `a` fits a stat of `fit` px, and tile `b` holds a block of `fixed` px. */
function Board({ fit, fixed }: { fit: number; fixed: number }) {
	return (
		<div style={{ width: 600 }}>
			<Dashboard aria-label="Board" layout={{ value: LAYOUT }}>
				<DashboardTile id="a" title="Fit" minWidth={250} fitContent>
					<div style={{ height: fit }}>Stat</div>
				</DashboardTile>
				<DashboardTile id="b" title="Fixed" minWidth={250}>
					<div style={{ height: fixed }}>Block</div>
				</DashboardTile>
				<DashboardTile id="c" title="Other" minWidth={250}>
					Other
				</DashboardTile>
			</Dashboard>
		</div>
	)
}

/** The box of the tile whose title is `name`. */
function tileBox(name: string): DOMRect {
	const card = screen.getByRole('group', { name })

	return present(
		card.closest<HTMLElement>('[data-slot="dashboard-tile"]'),
		name,
	).getBoundingClientRect()
}

/** Waits for the re-pack to put the two tiles on one shelf. */
async function sameShelf() {
	await expect.poll(() => tileBox('Fixed').top).toBeNear(tileBox('Fit').top, PIXEL)

	await expect.poll(() => tileBox('Fixed').left).toBeGreaterThan(tileBox('Fit').left)
}

describe('dashboard shelf height (real browser)', () => {
	it('stretches a tile of fixed shape to a taller tile with fitContent', async () => {
		renderUI(<Board fit={400} fixed={10} />)

		await sameShelf()

		await expect.poll(() => tileBox('Fit').height).toBeGreaterThan(400)

		expect(tileBox('Fixed').height).toBeNear(tileBox('Fit').height, PIXEL)
	})

	it('scrolls the content of a tile of fixed shape, and keeps the shelf', async () => {
		const { rerender } = renderUI(<Board fit={10} fixed={10} />)

		await sameShelf()

		const shelf = tileBox('Fixed').height

		rerender(<Board fit={10} fixed={2000} />)

		const content = getSlot(screen.getByRole('group', { name: 'Fixed' }), 'dashboard-tile-content')

		await expect.poll(() => content.scrollHeight).toBeGreaterThanOrEqual(2000)

		expect(content.clientHeight).toBeLessThan(shelf)

		expect(tileBox('Fixed').height).toBeNear(shelf, PIXEL)

		expect(tileBox('Fit').height).toBeNear(shelf, PIXEL)
	})
})
