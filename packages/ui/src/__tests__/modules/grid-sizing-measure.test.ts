import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import type { GridNavStore } from '../../modules/grid/context'
import { GridNavContext } from '../../modules/grid/context'
import { measureColumns } from '../../modules/grid/engine/grid-sizing/measure'
import { GridAggregateCells } from '../../modules/grid/grid-aggregate-cells'
import { GridTotalRow } from '../../modules/grid/grid-total-row'
import { present, renderUI } from '../helpers'

type Row = { id: number }

const columns: GridColumn<Row>[] = [{ id: 'a', title: 'A', cell: () => 'a' }]

/** A header and `count` text body cells for column `a`, in one table. */
function table(count: number): HTMLElement {
	const container = document.createElement('div')

	const cells = Array.from(
		{ length: count },
		(_, i) => `<tr><td data-grid-col="a"><span data-grid-content>Value ${i}</span></td></tr>`,
	).join('')

	container.innerHTML = `<table><thead><tr><th data-grid-col="a"><span data-grid-content>A</span></th></tr></thead><tbody>${cells}</tbody></table>`

	document.body.append(container)

	return container
}

describe('measureColumns', () => {
	afterEach(() => {
		document.body.innerHTML = ''
	})

	it('reads every intrinsic width through one Range, and releases it after each pass', () => {
		// The unit project runs with `isolate: false`, so a test file before this
		// one can have made the shared Range already. The case counts the Ranges
		// that the reads use, not the calls of `createRange`.
		const create = vi.spyOn(document, 'createRange')

		const select = vi.spyOn(Range.prototype, 'selectNodeContents')

		const container = table(20)

		measureColumns({ columns, container, scan: new Set(['a']) })

		measureColumns({ columns, container, scan: new Set(['a']) })

		// 42 reads (a title and 20 cells, twice) share the one lazy Range.
		expect(select).toHaveBeenCalledTimes(42)

		const used = new Set<Range>(select.mock.contexts as Range[])

		expect(used.size).toBe(1)

		expect(create.mock.calls.length).toBeLessThanOrEqual(1)

		// The pass collapses the Range to the document start, so it holds no node
		// of the grid after it.
		const [range] = used

		expect(range?.collapsed).toBe(true)

		expect(range?.startContainer).toBe(document)
	})

	// A detail panel can hold a nested grid, and a column id can be the same in
	// the two grids. The pass must read only the cells of its own grid. The cells
	// have no content leaf, so the pass reads them with no `Range`, and the case
	// above keeps its count of `createRange` calls in each order.
	it('reads no header or body cell of a grid nested in a detail row', () => {
		const container = document.createElement('div')

		container.innerHTML =
			'<table><thead><tr><th data-grid-col="a"></th></tr></thead><tbody>' +
			'<tr><td data-grid-col="a"></td></tr>' +
			'<tr data-detail-row="1"><td><table>' +
			'<thead><tr><th data-grid-col="a" data-nested></th></tr></thead>' +
			'<tbody><tr><td data-grid-col="a" data-nested></td></tr></tbody>' +
			'</table></td></tr>' +
			'</tbody></table>'

		document.body.append(container)

		const width = (selector: string, value: number) => {
			Object.defineProperty(present(container.querySelector(selector), selector), 'scrollWidth', {
				value,
			})
		}

		width('td:not([data-nested])', 60)

		width('td[data-nested]', 400)

		const reads = vi.spyOn(Element.prototype, 'getBoundingClientRect')

		const measurement = measureColumns({ columns, container, scan: new Set(['a']) })

		expect(measurement.cells).toBe(1)

		expect(measurement.bodies.get('a')).toBe(60)

		// The floor of the column reads its own header, not the nested one.
		expect(reads.mock.contexts).toContain(container.querySelector('th:not([data-nested])'))

		expect(reads.mock.contexts).not.toContain(container.querySelector('th[data-nested]'))
	})

	// The `minSize` of a column takes a declared width below the default as the floor,
	// so the measured floor must take the same bound. Otherwise a manual pass
	// raises the held width of a narrow column. The header has no content leaf,
	// so the pass makes no `Range`, as in the case above.
	it('takes a declared width below the default as the floor of a column with no minWidth', () => {
		const narrow: GridColumn<Row>[] = [{ id: 'a', title: 'Two words', width: 28, cell: () => 'a' }]

		const container = document.createElement('div')

		container.innerHTML = '<table><thead><tr><th data-grid-col="a"></th></tr></thead></table>'

		document.body.append(container)

		const measurement = measureColumns({ columns: narrow, container, scan: new Set() })

		expect(measurement.floors.get('a')).toBe(28)
	})

	// The grand total, the figures of a group header, and a group total each carry
	// a column id, but none of them is a data row. A pass that saw only these cells
	// saw no row, so it must stay provisional. The cells still feed the widest body
	// of their column. The cells have no content leaf, so the pass makes no `Range`.
	it('counts no aggregate cell as a body cell, and still reads its width', () => {
		type Sale = { id: number; amount: number }

		const sales: GridColumn<Sale>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.id },
			{ id: 'amount', title: 'Amount', cell: (row) => row.amount, aggregate: 'sum' },
		]

		const rows = [{ id: 1, amount: 2 }]

		const nav: GridNavStore = {
			enabled: false,
			subscribe: () => () => {},
			isActive: () => false,
			isInRange: () => false,
			fillHandle: null,
			isStopActive: () => false,
			activeKey: () => null,
			stopId: (key) => key,
			seatStop: () => {},
			cellId: () => '',
			seatHeader: () => {},
			isShown: () => false,
			claimReveal: () => false,
			publish: () => {},
		}

		const { container } = renderUI(
			createElement(
				GridNavContext,
				{ value: nav },
				createElement(
					'table',
					null,
					createElement(
						'thead',
						null,
						createElement(
							'tr',
							null,
							createElement('th', { 'data-grid-col': 'name' }),
							createElement('th', { 'data-grid-col': 'amount' }),
						),
					),
					createElement(
						'tbody',
						null,
						createElement(
							'tr',
							{ 'data-total-row': 'grand' },
							createElement('th', null, 'Total'),
							createElement(GridAggregateCells<Sale>, {
								columns: sales,
								rows,
								from: 1,
								pinning: null,
							}),
						),
						createElement(GridTotalRow<Sale>, {
							columns: sales,
							rows,
							pinning: null,
							variant: 'group',
						}),
					),
				),
			),
		)

		const aggregates = container.querySelectorAll('td[data-grid-col="amount"]')

		expect(aggregates).toHaveLength(2)

		Object.defineProperty(aggregates[0], 'scrollWidth', { value: 90 })

		const measurement = measureColumns({ columns: sales, container, scan: new Set(['amount']) })

		expect(measurement.cells).toBe(0)

		expect(measurement.bodies.get('amount')).toBe(90)
	})
})
