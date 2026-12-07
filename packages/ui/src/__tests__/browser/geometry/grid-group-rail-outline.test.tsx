import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Table, TableBody, TableCell, TableRow } from '../../../components/table'
import { Grid, type GridColumn } from '../../../modules/grid'
import { present, renderUI } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

/**
 * The group rail of an outlined grid. The rail is a layer and not a cell
 * border, so the start rule of the first cell does not hide it. The layer also
 * covers the bottom rule of its cell, so the rail runs unbroken down the group.
 */
beforeAll(() => page.viewport(800, 600))

type Sale = { id: number; region: string; units: number }

const sales: Sale[] = [
	{ id: 1, region: 'West', units: 10 },
	{ id: 2, region: 'West', units: 30 },
	{ id: 3, region: 'East', units: 20 },
]

const columns: GridColumn<Sale>[] = [
	{ id: 'region', title: 'Region', cell: (row) => row.region, value: (row) => row.region },
	{ id: 'units', title: 'Units', cell: (row) => row.units, value: (row) => row.units },
]

/** The box of the rail layer of `cell`, on the page. */
function railBox(cell: HTMLElement) {
	const rail = getComputedStyle(cell, '::before')

	const box = cell.getBoundingClientRect()

	const style = getComputedStyle(cell)

	const top = box.top + Number.parseFloat(style.borderTopWidth) + Number.parseFloat(rail.top)

	const bottom =
		box.bottom - Number.parseFloat(style.borderBottomWidth) - Number.parseFloat(rail.bottom)

	return { rail, top, bottom }
}

/** The first cells of `container` that draw a rail layer. */
function railCells(container: HTMLElement) {
	return [...container.querySelectorAll<HTMLElement>('tbody > tr > td:first-child')].filter(
		(cell) => getComputedStyle(cell, '::before').content !== 'none',
	)
}

/** The page bottom of the padding box of `cell`, above its bottom rule. */
function paddingBottom(cell: HTMLElement) {
	return (
		cell.getBoundingClientRect().bottom -
		Number.parseFloat(getComputedStyle(cell).borderBottomWidth)
	)
}

describe('grid group rail in an outlined grid (real browser)', () => {
	it.each([true, false] as const)(
		'paints a colored rail over the full height of each first cell, outline %s',
		(outline) => {
			const { container } = renderUI(
				<Grid
					columns={columns}
					rows={sales}
					getKey={(row) => row.id}
					outline={outline}
					groupBy={{
						value: 'region',
						rowGroups: [
							{ key: 'West', color: 'blue' },
							{ key: 'East', color: 'amber' },
						],
					}}
				/>,
			)

			const cells = railCells(container)

			const header = present(
				container.querySelector<HTMLElement>('tr[data-group-row] > td'),
				'a group header cell',
			)

			expect(cells).toContain(header)

			for (const cell of cells) {
				const { rail, top, bottom } = railBox(cell)

				const box = cell.getBoundingClientRect()

				expect(rail.width).toBe('2px')

				expect(rail.left).toBe('0px')

				// The solid layer reaches the bottom edge of the cell, over the bottom rule.
				expect(bottom).toBeNear(box.bottom, PIXEL)

				expect(top).toBeGreaterThanOrEqual(box.top)
			}

			// The table rule keeps its own start edge.
			expect(getComputedStyle(header).borderLeftWidth).toBe(outline ? '1px' : '0px')
		},
	)

	it('stops a neutral rail at the bottom rule, so the translucent fills do not add', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={sales}
				getKey={(row) => row.id}
				outline
				groupBy={{ value: 'region' }}
			/>,
		)

		const cells = railCells(container)

		expect(cells.length).toBeGreaterThan(0)

		for (const cell of cells) {
			expect(railBox(cell).bottom).toBeNear(paddingBottom(cell), PIXEL)
		}
	})

	it('takes no rule width from an outlined table around the grid', () => {
		const { container } = renderUI(
			<Table outline>
				<TableBody>
					<TableRow>
						<TableCell>
							<Grid
								columns={columns}
								rows={sales}
								getKey={(row) => row.id}
								groupBy={{ value: 'region', rowGroups: [{ key: 'West', color: 'blue' }] }}
							/>
						</TableCell>
					</TableRow>
				</TableBody>
			</Table>,
		)

		const inner = present(
			container.querySelector<HTMLElement>('td table tr[data-group-row] > td'),
			'a group header cell of the inner grid',
		)

		expect(railBox(inner).bottom).toBeNear(inner.getBoundingClientRect().bottom, PIXEL)

		expect(getComputedStyle(inner).getPropertyValue('--table-rule').trim()).toBe('0px')
	})

	it('keeps a pinned first cell sticky, so the rail stays with the frozen column', () => {
		const { container } = renderUI(
			<div style={{ width: 200 }}>
				<Grid
					columns={columns.map((column, index) =>
						index === 0 ? { ...column, pinned: 'left' as const } : column,
					)}
					rows={sales}
					getKey={(row) => row.id}
					outline
					groupBy={{ value: 'region' }}
				/>
			</div>,
		)

		const leaf = present(
			container.querySelector<HTMLElement>('tbody > tr:not([data-group-row]) > td:first-child'),
			'a leaf cell',
		)

		expect(getComputedStyle(leaf).position).toBe('sticky')

		expect(getComputedStyle(leaf, '::before').width).toBe('2px')
	})
})
