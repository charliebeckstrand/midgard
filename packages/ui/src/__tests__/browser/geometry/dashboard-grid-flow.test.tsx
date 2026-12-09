import { describe, expect, it } from 'vitest'
import type { DashboardLayoutItem } from '../../../modules/dashboard'
import { Dashboard, DashboardTile } from '../../../modules/dashboard'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { attach, frames, getSlot, renderUI, screen } from '../../helpers'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/**
 * A grid that fills its tile shows pages of 10 rows at each width, so its
 * markup does not change with the re-pack. In the re-pack of a narrow board,
 * the tile grows to hold the 10 rows from the first paint, so the document has
 * no scroll region inside a scroll region and nothing moves at hydration. On a
 * wide board, the 10 rows scroll in the tile. A real engine lays out the rows, so
 * the case runs in a real browser.
 */
describe('dashboard grid tile (real browser)', () => {
	type Row = { id: number; name: string }

	const COLUMNS: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const ROWS: Row[] = Array.from({ length: 25 }, (_, index) => ({
		id: index + 1,
		name: `Row ${index + 1}`,
	}))

	// At 360 px, a column is 15 px, so the list starves at 12 columns.
	const LAYOUT: DashboardLayoutItem[] = [{ id: 'list', x: 0, y: 0, w: 12, h: 20 }]

	function board(pagination?: false) {
		return (
			<Dashboard aria-label="Board" layout={{ value: LAYOUT }}>
				<DashboardTile id="list" title="Orders" minWidth={240}>
					<Grid
						columns={COLUMNS}
						rows={ROWS}
						getKey={(row) => row.id}
						header={{ position: 'sticky' }}
						maxHeight="fill"
						pagination={pagination}
					/>
				</DashboardTile>
			</Dashboard>
		)
	}

	/** Parses the server markup of the board in a box `width` px wide, with no script run. */
	function parseServerMarkup(width: number): HTMLElement {
		const container = attach(serverMarkup(board()))

		container.style.width = `${width}px`

		return container
	}

	/** The tile, its box, its content box, and the rows that its grid renders. */
	function parts(container: ParentNode) {
		const tile = getSlot(container, 'dashboard-tile')

		const content = getSlot(tile, 'dashboard-tile-content')

		const { top, height } = tile.getBoundingClientRect()

		return { tile, content, box: [top, height], rows: tile.querySelectorAll('tbody tr').length }
	}

	/** Whether a node in `tile` scrolls its rows in a region of its own. */
	function scrolls(tile: HTMLElement): boolean {
		return [...tile.querySelectorAll<HTMLElement>('*')].some(
			(node) =>
				node.scrollHeight > node.clientHeight + 1 && getComputedStyle(node).overflowY !== 'visible',
		)
	}

	it.each([360, 960])('paints the same tile before and after hydration at %i px', async (width) => {
		const container = parseServerMarkup(width)

		const before = parts(container)

		expect(before.rows).toBe(10)

		const { consoleError, onRecoverableError } = hydrate(container, board())

		// The measurement lands after hydration. Let the observer report.
		await frames()

		expect(getSlot(container, 'dashboard-canvas')).toHaveAttribute('data-measured')

		const after = parts(container)

		expect(after.rows).toBe(10)

		after.box.forEach((value, index) => {
			expect(value).toBeNear(before.box[index] ?? Number.NaN, 1)
		})

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()
	})

	it('grows the tile to hold the page on a narrow board', async () => {
		const container = parseServerMarkup(360)

		const { tile, content } = parts(container)

		// The tile grows past its shape, so nothing in it scrolls.
		expect(scrolls(tile)).toBe(false)

		expect(content.getBoundingClientRect().bottom).toBeLessThanOrEqual(
			tile.getBoundingClientRect().bottom + 1,
		)

		hydrate(container, board())

		await frames()

		expect(scrolls(tile)).toBe(false)
	})

	it('scrolls the page in the tile on a wide board', async () => {
		renderUI(<div style={{ width: 960 }}>{board()}</div>)

		await frames()

		const { tile, rows } = parts(document)

		expect(rows).toBe(10)

		expect(screen.getByRole('navigation', { name: 'Pagination' })).toBeInTheDocument()

		expect(scrolls(tile)).toBe(true)
	})

	it('keeps the rows in the scroll region of the tile under pagination={false}', async () => {
		renderUI(<div style={{ width: 360 }}>{board(false)}</div>)

		await frames()

		const { tile, rows } = parts(document)

		expect(rows).toBe(25)

		expect(scrolls(tile)).toBe(true)
	})
})
