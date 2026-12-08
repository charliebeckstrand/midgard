import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Table, TableBody, TableCell, TableRow } from '../../../components/table'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { present, renderUI } from '../../helpers'

/**
 * The group rail of an outlined grid. The rail is a layer and not a cell
 * border, so the start rule of the first cell does not hide it. A solid rail
 * also covers the bottom rule of its cell, so it runs unbroken down the group.
 * A neutral rail is translucent, so it stops at the rule.
 *
 * The rule is 1px, so the tests read the computed `bottom` of the layer and do
 * not compare two page edges with a tolerance.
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

	return { rail, top }
}

/** The first cells of `container` that draw a rail layer. */
function railCells(container: HTMLElement) {
	return [...container.querySelectorAll<HTMLElement>('tbody > tr > td:first-child')].filter(
		(cell) => getComputedStyle(cell, '::before').content !== 'none',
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
				const { rail, top } = railBox(cell)

				const box = cell.getBoundingClientRect()

				expect(rail.width).toBe('2px')

				expect(rail.left).toBe('0px')

				const rule = getComputedStyle(cell).borderBottomWidth

				expect(rule).toBe(outline ? '1px' : '0px')

				// The solid layer reaches the bottom edge of the cell, over the bottom rule.
				expect(Number.parseFloat(rail.bottom) + Number.parseFloat(rule)).toBe(0)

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
			expect(getComputedStyle(cell).borderBottomWidth).toBe('1px')

			expect(getComputedStyle(cell, '::before').bottom).toBe('0px')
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

		expect(getComputedStyle(inner).getPropertyValue('--table-rule').trim()).toBe('0px')

		expect(getComputedStyle(inner, '::before').bottom).toBe('0px')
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
