import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { DashboardLayoutItem } from '../../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import { renderUI, screen } from '../../helpers'
import { useControlledLayout } from '../../helpers/dashboard-board'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A right-to-left board mirrors the saved layout in CSS: the grid puts column 0
 * at the right edge. jsdom lays nothing out, so the placement of the tiles and
 * the splitters, and a real pointer resize, run here.
 */
describe('dashboard right to left (real browser)', () => {
	// At 960 px, the canvas is 960 px, so a column is 40 px.
	const LAYOUT: DashboardLayoutItem[] = [
		{ id: 'a', x: 0, y: 0, w: 6, h: 10 },
		{ id: 'b', x: 12, y: 0, w: 6, h: 10 },
	]

	function Board({ onLayout }: { onLayout?: (next: DashboardLayoutItem[]) => void }) {
		return (
			<div dir="rtl" style={{ width: 960 }}>
				<Dashboard aria-label="Board" editing layout={useControlledLayout(LAYOUT, onLayout)}>
					<DashboardTile id="a" title="A" minWidth={0} />

					<DashboardTile id="b" title="B" minWidth={0} />
				</Dashboard>
			</div>
		)
	}

	const rect = (element: Element | undefined) => (element as Element).getBoundingClientRect()

	it('puts column 0 at the right edge of the board', () => {
		renderUI(<Board />)

		const board = rect(screen.getByRole('region', { name: 'Board' }))

		const a = rect(screen.getByRole('group', { name: 'A' }))

		const b = rect(screen.getByRole('group', { name: 'B' }))

		// Each card sits half a gutter in from the end of its cell.
		expect(a.right).toBeNear(board.right - 6, HALF_PIXEL)

		expect(b.right).toBeNear(board.right - 6 - 12 * 40, HALF_PIXEL)
	})

	it('puts the end splitter on the left edge, and slants the corner cursor for it', () => {
		renderUI(<Board />)

		const shell = screen.getByRole('group', { name: 'A' }).closest('[data-slot="dashboard-tile"]')

		const edge = (name: string) => shell?.querySelector(`[data-edge="${name}"]`) ?? undefined

		const tile = rect(shell ?? undefined)

		expect(rect(edge('e')).left).toBeNear(tile.left, HALF_PIXEL)

		expect(rect(edge('se')).left).toBeNear(tile.left, HALF_PIXEL)

		expect(getComputedStyle(edge('se') as Element).cursor).toBe('nesw-resize')
	})

	it('grows a tile when a pointer drags its end splitter to the left', async () => {
		const onLayout = vi.fn()

		renderUI(<Board onLayout={onLayout} />)

		const [end] = screen.getAllByRole('separator', { name: 'Resize A' })

		const board = screen.getByRole('region', { name: 'Board' })

		const from = rect(end)

		const frame = rect(board)

		const center = getCenter(from)

		// Two columns to the left of the splitter's center, on the board.
		await userEvent.dragAndDrop(end as Element, board, {
			sourcePosition: { x: from.width / 2, y: from.height / 2 },
			targetPosition: {
				x: center.x - 80 - frame.left,
				y: center.y - frame.top,
			},
		})

		const next = onLayout.mock.lastCall?.[0] as DashboardLayoutItem[] | undefined

		expect(next?.find((item) => item.id === 'a')).toEqual({ id: 'a', x: 0, y: 0, w: 8, h: 10 })
	})
})
