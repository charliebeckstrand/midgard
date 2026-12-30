// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import { foldText } from '../../core/fold-text'
import type { GridColumn, GridColumnFilterState } from '../../modules/grid'
import { filterRowIndices } from '../../modules/grid/engine/grid-filter/filter'
import { compileSearch } from '../../modules/grid/engine/grid-search/search'
import { resolveClientView } from '../../modules/grid/engine/grid-table/state'
import { engineTable } from '../helpers/grid-engine'
import { test } from '../helpers/property'

/**
 * The grid searches its rows itself, and the engine builds no row model. The
 * rows that the search keeps must equal those of the global filter of a stock
 * engine table, which the grid read before, on folded text. The engine ignores
 * only the case, so the oracle folds the cells and the query first.
 */
type Row = { name: unknown; code: unknown; note: unknown }

const columns: GridColumn<Row>[] = [
	// A data column with a value: searched.
	{ id: 'name', title: 'Name', value: (row) => row.name },
	// A value that differs from the field: searched through the value.
	{ id: 'code', title: 'Code', value: (row) => (row.code == null ? row.code : `#${row.code}`) },
	// No value: not searched.
	{ id: 'note', title: 'Note' },
]

/** The fold of a cell that is text, and any other cell as it is. */
function foldCell(value: unknown): unknown {
	return typeof value === 'string' ? foldText(value) : value
}

/** The indices of the rows that a stock engine table keeps for `query`, on folded text. */
function engineSearch(rows: Row[], query: string): number[] {
	const folded = rows.map((row) => ({
		name: foldCell(row.name),
		code: foldCell(row.code),
		note: foldCell(row.note),
	}))

	return engineTable(folded, columns, (_, index) => index, { query: foldText(query) })
		.getFilteredRowModel()
		.rows.map((row) => row.index)
}

/** The indices of the rows that the search keeps, through the row pass of the grid. */
function searchRowIndices(rows: Row[], columns: GridColumn<Row>[], query: string): number[] {
	const test = compileSearch(rows, columns, query)

	return filterRowIndices(rows, test ? [test] : [])
}

const cell = fc.oneof(
	fc.string({ maxLength: 6 }),
	fc.integer({ min: -50, max: 500 }),
	fc.constantFrom(
		null,
		undefined,
		true,
		0,
		'Ärger',
		'MIXED case',
		'ΟΔΟΣ',
		'a\u0000b',
		'Café',
		'cafe\u0301',
		'İstanbul',
		'각',
	),
)

const rowsArb = fc.array(fc.record({ name: cell, code: cell, note: cell }), { maxLength: 30 })

describe('compileSearch', () => {
	test.prop([
		rowsArb,
		fc.oneof(
			fc.string({ maxLength: 3 }),
			fc.constantFrom('\u0000', 'a\u0000', 'σ', 'ς', 'cafe', 'É', 'ar', '\u0301'),
		),
	])('keeps the rows the engine keeps', (rows, query) => {
		expect(searchRowIndices(rows, columns, query)).toEqual(engineSearch(rows, query))
	})

	test.prop([rowsArb.filter((rows) => rows.length > 0), fc.nat(), fc.nat(), fc.boolean()])(
		'keeps the rows the engine keeps, for a query cut from a cell',
		(rows, pick, start, upper) => {
			const row = rows[pick % rows.length] as Row

			const text = String(row.name ?? row.code ?? 'x')

			const cut = text.slice(start % (text.length + 1), (start % (text.length + 1)) + 3)

			const query = upper ? cut.toUpperCase() : cut

			expect(searchRowIndices(rows, columns, query)).toEqual(engineSearch(rows, query))
		},
	)

	it('ignores the case and the accents', () => {
		const rows: Row[] = [
			{ name: 'Café', code: null, note: null },
			{ name: 'cafe\u0301', code: null, note: null },
			{ name: 'Tea', code: null, note: null },
		]

		expect(searchRowIndices(rows, columns, 'cafe')).toEqual([0, 1])

		expect(searchRowIndices(rows, columns, 'CAFÉ')).toEqual([0, 1])
	})

	it('keeps every row for a query that folds to no text', () => {
		const rows: Row[] = [{ name: 'Tea', code: null, note: null }]

		expect(searchRowIndices(rows, columns, '\u0301')).toEqual([0])
	})

	it('matches no text across two cells, with or without the separator in the query', () => {
		const rows: Row[] = [{ name: 'ab', code: null, note: null }]

		const split: Row[] = [{ name: 'a', code: 'b', note: null }]

		expect(searchRowIndices(split, columns, 'a#b')).toEqual([])

		expect(searchRowIndices(split, columns, 'a\u0000#b')).toEqual(engineSearch(split, 'a\u0000#b'))

		expect(searchRowIndices(rows, columns, 'ab')).toEqual([0])
	})

	it('ignores the case and the accents for a query that holds the separator', () => {
		const rows: Row[] = [{ name: 'Caf\u00c9\u0000Tea', code: null, note: null }]

		expect(searchRowIndices(rows, columns, 'caf\u00e9\u0000t')).toEqual([0])
	})

	it('keeps every row for a grid with no searched column', () => {
		const rows: Row[] = [
			{ name: 'a', code: 1, note: 'x' },
			{ name: 'b', code: 2, note: 'y' },
		]

		const plain: GridColumn<Row>[] = [{ id: 'note', title: 'Note' }]

		expect(searchRowIndices(rows, plain, 'zzz')).toEqual([0, 1])
	})
})

/** An active column filter: a query with one rule. */
const NAME_FILTER: GridColumnFilterState = {
	id: 'name',
	value: {
		id: 'root',
		type: 'group',
		children: [{ id: 'rule', type: 'rule', field: 'name', operator: 'contains', value: 'x' }],
	},
}

describe('resolveClientView', () => {
	const page = { pageIndex: 2, pageSize: 10 }

	const base = {
		paginated: false,
		paginationManual: false,
		pagination: page,
		filterManual: false,
		globalFiltered: true,
		globalFilter: 'ab',
		globalHighlights: false,
		columnFilters: [],
	}

	it.each([
		['a search', {}],
		['an active column filter', { columnFilters: [NAME_FILTER] }],
		[
			'a column filter next to a search that only marks',
			{ globalHighlights: true, columnFilters: [NAME_FILTER] },
		],
	])('filters the rows with %s', (_, change) => {
		expect(resolveClientView({ ...base, ...change }).filtered).toBe(true)
	})

	it.each([
		['an empty query', { globalFilter: '' }],
		['a search that only marks', { globalHighlights: true }],
		['a manual filter', { filterManual: true }],
		['a grid with no search', { globalFiltered: false }],
		['a manual column filter', { filterManual: true, columnFilters: [NAME_FILTER] }],
	])('filters no row with %s', (_, change) => {
		expect(resolveClientView({ ...base, ...change }).filtered).toBe(false)
	})

	it('slices the page of a client pagination only', () => {
		expect(resolveClientView(base).page).toBeNull()

		expect(resolveClientView({ ...base, paginated: true }).page).toBe(page)

		expect(resolveClientView({ ...base, paginated: true, paginationManual: true }).page).toBeNull()
	})
})
