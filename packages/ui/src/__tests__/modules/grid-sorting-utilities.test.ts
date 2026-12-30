// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import type { SmartSortField } from '../../modules/grid/engine/grid-sort/utilities'
import {
	cachedSortOrder,
	compareSmart,
	computeSortOrder,
	materializeSort,
	naturalCollator,
} from '../../modules/grid/engine/grid-sort/utilities'
import { mirrorSignature, sortSignature } from '../../modules/grid/engine/grid-table/client-view'
import { test } from '../helpers/property'

const collator = naturalCollator('en-US')

describe('compareSmart', () => {
	const asc = (values: unknown[]) => [...values].sort((a, b) => compareSmart(a, b, collator))

	it('orders money and comma-grouped numbers numerically, not lexically', () => {
		expect(asc(['$999', '$1,234', '$90'])).toEqual(['$90', '$999', '$1,234'])
	})

	it('sorts lists and long IDs as text, in natural order', () => {
		expect(asc(['1,2,3', '1,10', '200'])).toEqual(['200', '1,2,3', '1,10'])

		// As numbers, the two IDs are equal, and the sort keeps their old order.
		expect(asc(['90071992547409931', '90071992547409930'])).toEqual([
			'90071992547409930',
			'90071992547409931',
		])
	})

	it('natural-sorts numbers embedded in strings', () => {
		expect(asc(['Item 10', 'Item 2', 'Item 1'])).toEqual(['Item 1', 'Item 2', 'Item 10'])
	})

	it('sinks empty and nullish values to the end', () => {
		expect(asc(['b', '', 'a', null])).toEqual(['a', 'b', '', null])
	})

	it('groups parsed numbers ahead of non-numbers in a mixed column', () => {
		expect(asc(['z', '5', 'a', '100'])).toEqual(['5', '100', 'a', 'z'])
	})

	it('compares dates and booleans by their natural order', () => {
		expect(compareSmart(new Date(2020, 0, 1), new Date(2021, 0, 1), collator)).toBeLessThan(0)

		expect(compareSmart(true, false, collator)).toBeGreaterThan(0)

		expect(compareSmart(false, true, collator)).toBeLessThan(0)
	})

	it('ranks dates ahead of text, so a mixed column cannot cycle', () => {
		// `String(date)` opens with the weekday: 2020 starts on a Wednesday and
		// 2021 on a Friday. A collator over those strings puts 'Mon' between the
		// two, against the order the dates keep by time.
		const earlier = new Date(2020, 0, 1)

		const later = new Date(2021, 0, 1)

		expect(asc(['Mon', later, earlier])).toEqual([earlier, later, 'Mon'])

		expect(compareSmart(earlier, 'Mon', collator)).toBeLessThan(0)

		expect(compareSmart(later, 'Mon', collator)).toBeLessThan(0)
	})

	it('keeps numbers ahead of dates', () => {
		expect(compareSmart(5, new Date(2020, 0, 1), collator)).toBeLessThan(0)
	})

	it('sinks an invalid date and NaN with the empties, and orders the dates around them', () => {
		const invalid = new Date('not a date')

		const earlier = new Date(2020, 0, 1)

		const later = new Date(2021, 0, 1)

		expect(asc([later, invalid, earlier])).toEqual([earlier, later, invalid])

		expect(asc([3, Number.NaN, 1])).toEqual([1, 3, Number.NaN])

		expect(compareSmart(invalid, Number.NaN, collator)).toBe(0)
	})

	it('ranks the infinities as numbers', () => {
		expect(asc([Infinity, 5, 'a', -Infinity])).toEqual([-Infinity, 5, Infinity, 'a'])

		expect(compareSmart(Infinity, Infinity, collator)).toBe(0)

		expect(compareSmart(-Infinity, -Infinity, collator)).toBe(0)
	})

	it('treats equal values as equal', () => {
		expect(compareSmart('x', 'x', collator)).toBe(0)

		expect(compareSmart(5, 5, collator)).toBe(0)
	})
})

describe('computeSortOrder', () => {
	type Row = { id: string; amount?: unknown; group?: unknown; flag?: boolean }

	/** A smart field over a row key, ascending unless `descending`. */
	const field = (key: keyof Row, descending = false): SmartSortField<Row> => ({
		descending,
		accessor: (row) => row[key],
		compare: null,
	})

	/** The resulting id order. */
	const order = (rows: Row[], fields: SmartSortField<Row>[]) =>
		computeSortOrder(rows, fields, collator).map((index) => rows[index]?.id)

	it('orders one column by the smart comparator, not lexically', () => {
		const rows: Row[] = [
			{ id: 'a', amount: '$999' },
			{ id: 'b', amount: '$1,234' },
			{ id: 'c', amount: '$90' },
		]

		expect(order(rows, [field('amount')])).toEqual(['c', 'a', 'b'])
	})

	it('sinks empties last under both directions', () => {
		const rows: Row[] = [
			{ id: 'a', amount: 2 },
			{ id: 'empty', amount: null },
			{ id: 'b', amount: 1 },
		]

		expect(order(rows, [field('amount')])).toEqual(['b', 'a', 'empty'])

		// Descending flips the non-empty pair but keeps the empty at the end.
		expect(order(rows, [field('amount', true)])).toEqual(['a', 'b', 'empty'])
	})

	it('breaks ties by the next field in priority order', () => {
		const rows: Row[] = [
			{ id: 'a', group: 'x', amount: 2 },
			{ id: 'b', group: 'x', amount: 1 },
			{ id: 'c', group: 'y', amount: 5 },
		]

		expect(order(rows, [field('group'), field('amount', true)])).toEqual(['a', 'b', 'c'])
	})

	it('is stable: equal rows hold their original order', () => {
		const rows: Row[] = [
			{ id: 'a', group: 'same' },
			{ id: 'b', group: 'same' },
			{ id: 'c', group: 'same' },
		]

		expect(order(rows, [field('group')])).toEqual(['a', 'b', 'c'])
	})

	it('honors a custom compare, negated for descending', () => {
		const rows: Row[] = [{ id: 'a' }, { id: 'bb' }, { id: 'ccc' }]

		const byLength: SmartSortField<Row> = {
			descending: true,
			accessor: (row) => row.id,
			compare: (x, y) => x.id.length - y.id.length,
		}

		expect(order(rows, [byLength])).toEqual(['ccc', 'bb', 'a'])
	})

	it('orders rows with equal infinities by the next field', () => {
		const rows: Row[] = [
			{ id: 'a', amount: Infinity, group: 2 },
			{ id: 'b', amount: Infinity, group: 1 },
		]

		expect(order(rows, [field('amount'), field('group')])).toEqual(['b', 'a'])
	})

	it('keys each row at its original index, not its sorted position', () => {
		const rows: Row[] = [
			{ id: 'a', amount: 3 },
			{ id: 'b', amount: 1 },
			{ id: 'c', amount: 2 },
		]

		const keyedByIndex = (row: Row, index: number) => `${row.id}@${index}`

		const { keys } = materializeSort(
			rows,
			computeSortOrder(rows, [field('amount')], collator),
			keyedByIndex,
		)

		// Sorted order is b, c, a, but each key carries the row's *source* index.
		expect(keys).toEqual(['b@1', 'c@2', 'a@0'])
	})

	describe('computeSortOrder / materializeSort split', () => {
		it('re-materializes a reused permutation with a different getKey', () => {
			const rows: Row[] = [
				{ id: 'a', amount: 3 },
				{ id: 'b', amount: 1 },
				{ id: 'c', amount: 2 },
			]

			// The permutation is computed once; the cache reuses it across renders
			// whose getKey identity differs. Both projections must key correctly off
			// the row's *original* index, never drift with the sorted position.
			const permutation = computeSortOrder(rows, [field('amount')], collator)

			expect(materializeSort(rows, permutation, (row) => row.id).keys).toEqual(['b', 'c', 'a'])

			expect(materializeSort(rows, permutation, (row, index) => `${row.id}@${index}`).keys).toEqual(
				['b@1', 'c@2', 'a@0'],
			)
		})

		it('reversing direction is a distinct permutation, empties still last', () => {
			const rows: Row[] = [
				{ id: 'a', amount: 2 },
				{ id: 'empty', amount: null },
				{ id: 'b', amount: 1 },
			]

			const asc = computeSortOrder(rows, [field('amount')], collator)

			const desc = computeSortOrder(rows, [field('amount', true)], collator)

			expect(asc).toEqual([2, 0, 1])

			expect(desc).toEqual([0, 2, 1])
		})
	})
})

// The tables above hold the documented examples. The properties below read the
// same comparator and sorter over generated rows, so a stability break shrinks
// to the smallest set of rows that shows it.

/** A row the generated fields read: an original index, and two cells. */
type PropertyRow = { id: number; a: unknown; b: unknown }

// Values of every kind the comparator branches on, drawn from a small pool so
// ties are common. Stability is a claim about ties, and a wide pool never makes
// one.
const plainCell = () =>
	fc.oneof(
		fc.constantFrom(null, undefined, '', 'Item 2', 'Item 10', 'alpha', 'Beta'),
		fc.integer({ min: -20, max: 20 }),
		fc.integer({ min: -20, max: 20 }).map((amount) => `$${amount}`),
		fc.boolean(),
	)

const dateCell = () =>
	fc.oneof(
		fc.constantFrom(null, undefined, ''),
		fc.integer({ min: 0, max: 6 }).map((day) => new Date(2026, 0, 1 + day)),
	)

/**
 * Cells of any kind, mixed in one column.
 *
 * A mix of `Date` values and strings once made three values cycle: two dates
 * compared by time, and a date against a string fell to the collator over
 * `String(date)`. A date now ranks ahead of every other non-number, so the mix
 * is a true order too.
 */
const orderableRows = () =>
	makeRows(fc.oneof(plainCell(), dateCell())).filter((rows) => rows.length > 0)

/** Rows built from a cell generator, each carrying its original index. */
function makeRows(cell: fc.Arbitrary<unknown>) {
	return fc
		.array(fc.tuple(cell, cell), { minLength: 1, maxLength: 12 })
		.map((pairs) => pairs.map(([a, b], id) => ({ id, a, b }) as PropertyRow))
}

/** Cells of any kind, including the mix the ordering properties leave out. */
const anyRows = () => makeRows(fc.oneof(plainCell(), dateCell()))

/** One smart field over a named cell. */
function field(key: 'a' | 'b', descending: boolean): SmartSortField<PropertyRow> {
	return { descending, accessor: (row) => row[key], compare: null }
}

// A key that reads both arguments. A key built from the row alone cannot tell
// the original index from the sorted position, which is the whole claim.
const rowKey = (row: PropertyRow, index: number) => `${row.id}@${index}`

/** Whether a cell sinks to the end, in the comparator's own reading. */
function isEmpty(value: unknown): boolean {
	return value == null || value === ''
}

describe('compareSmart · properties', () => {
	test.prop([plainCell()])('reads a value as equal to itself', (value) => {
		expect(compareSmart(value, value, collator)).toBe(0)
	})

	// Compared as a boolean rather than through `toBe`, which parts `-0` from
	// `0` and reads a tie as a break.
	test.prop([plainCell(), plainCell()])('reverses its sign when the sides swap', (a, b) => {
		expect(
			Math.sign(compareSmart(a, b, collator)) === -Math.sign(compareSmart(b, a, collator)),
		).toBe(true)
	})

	test.prop([orderableRows()])('orders a mixed column transitively', (rows) => {
		const cells = rows.map((row) => row.a)

		for (const a of cells) {
			for (const b of cells) {
				if (compareSmart(a, b, collator) > 0) continue

				for (const c of cells) {
					if (compareSmart(b, c, collator) > 0) continue

					expect(compareSmart(a, c, collator)).toBeLessThanOrEqual(0)
				}
			}
		}
	})
})

describe('computeSortOrder · properties', () => {
	test.prop([anyRows(), fc.boolean()])('returns every row once', (rows, descending) => {
		const order = computeSortOrder(rows, [field('a', descending)], collator)

		expect([...order].sort((x, y) => x - y)).toEqual(rows.map((_, index) => index))
	})

	// Stability is the tie-break the engine's `sortIndex` supplies: rows the
	// fields cannot part hold the order they arrived in.
	test.prop([anyRows(), fc.boolean()])('holds the order of tied rows', (rows, descending) => {
		const order = computeSortOrder(rows, [field('a', descending)], collator)

		for (let at = 0; at + 1 < order.length; at++) {
			const before = (rows[order[at] as number] as PropertyRow).a

			const after = (rows[order[at + 1] as number] as PropertyRow).a

			if (compareSmart(before, after, collator) === 0) {
				expect(order[at] as number).toBeLessThan(order[at + 1] as number)
			}
		}
	})

	test.prop([orderableRows()])('leaves an ascending run non-decreasing', (rows) => {
		const order = computeSortOrder(rows, [field('a', false)], collator)

		for (let at = 0; at + 1 < order.length; at++) {
			const before = (rows[order[at] as number] as PropertyRow).a

			const after = (rows[order[at + 1] as number] as PropertyRow).a

			if (isEmpty(before) || isEmpty(after)) continue

			expect(compareSmart(before, after, collator)).toBeLessThanOrEqual(0)
		}
	})

	test.prop([orderableRows()])('leaves a descending run non-increasing', (rows) => {
		const order = computeSortOrder(rows, [field('a', true)], collator)

		for (let at = 0; at + 1 < order.length; at++) {
			const before = (rows[order[at] as number] as PropertyRow).a

			const after = (rows[order[at + 1] as number] as PropertyRow).a

			if (isEmpty(before) || isEmpty(after)) continue

			expect(compareSmart(before, after, collator)).toBeGreaterThanOrEqual(0)
		}
	})

	test.prop([anyRows(), fc.boolean()])('sinks empties last either way', (rows, descending) => {
		const order = computeSortOrder(rows, [field('a', descending)], collator)

		const empties = order.map((index) => isEmpty((rows[index] as PropertyRow).a))

		expect(empties).toEqual([...empties].sort((a, b) => Number(a) - Number(b)))
	})

	// The second field only parts rows the first cannot.
	test.prop([anyRows(), fc.boolean(), fc.boolean()])(
		'consults the second field on a tie alone',
		(rows, first, second) => {
			const order = computeSortOrder(rows, [field('a', first), field('b', second)], collator)

			for (let at = 0; at + 1 < order.length; at++) {
				const before = rows[order[at] as number] as PropertyRow

				const after = rows[order[at + 1] as number] as PropertyRow

				if (compareSmart(before.a, after.a, collator) !== 0) continue

				if (isEmpty(before.b) || isEmpty(after.b)) continue

				const ordered = compareSmart(before.b, after.b, collator)

				expect(second ? ordered >= 0 : ordered <= 0).toBe(true)
			}
		},
	)
})

describe('cachedSortOrder · properties', () => {
	// A first flip turns the cached order of the other direction around, and
	// sorts nothing. It must give the order that a sort from scratch gives.
	test.prop([anyRows(), fc.boolean()])(
		'turns a cached order around to the fresh order of the other direction',
		(rows, descending) => {
			const columns = {}

			cachedSortOrder(
				rows,
				columns,
				`a:${descending}`,
				[field('a', descending)],
				undefined,
				'en-US',
			)

			const flipped = cachedSortOrder(
				rows,
				columns,
				`a:${!descending}`,
				[field('a', !descending)],
				`a:${descending}`,
				'en-US',
			)

			expect(flipped).toEqual(computeSortOrder(rows, [field('a', !descending)], collator))
		},
	)

	test.prop([anyRows()])('sorts from scratch for more than one field', (rows) => {
		const columns = {}

		const fields = (descending: boolean) => [field('a', descending), field('b', false)]

		cachedSortOrder(rows, columns, 'asc', fields(false), undefined, 'en-US')

		expect(cachedSortOrder(rows, columns, 'desc', fields(true), 'asc', 'en-US')).toEqual(
			computeSortOrder(rows, fields(true), collator),
		)
	})
})

describe('cachedSortOrder', () => {
	it('keeps an order for each locale', () => {
		const rows = [{ name: 'z' }, { name: 'ö' }]

		const columns = {}

		const byName: SmartSortField<(typeof rows)[number]> = {
			descending: false,
			accessor: (row) => row.name,
			compare: null,
		}

		// Swedish puts `ö` after `z`, and English puts it with `o`.
		expect(cachedSortOrder(rows, columns, 'name', [byName], undefined, 'sv')).toEqual([0, 1])

		expect(cachedSortOrder(rows, columns, 'name', [byName], undefined, 'en')).toEqual([1, 0])
	})
})

describe('mirrorSignature', () => {
	// The key that a flip reads its cached order under, so a flip of one column
	// sorts nothing.
	it('names the sort of the one column in the other direction', () => {
		expect(mirrorSignature([{ column: 'a', direction: 'asc' }])).toBe(
			sortSignature([{ column: 'a', direction: 'desc' }]),
		)

		expect(mirrorSignature([{ column: 'a', direction: 'desc' }])).toBe(
			sortSignature([{ column: 'a', direction: 'asc' }]),
		)
	})

	// The tie-break of the second column is not in the order of the first.
	it('names no mirror for a sort of two columns that starts with the same column', () => {
		expect(
			mirrorSignature([
				{ column: 'a', direction: 'asc' },
				{ column: 'b', direction: 'asc' },
			]),
		).toBeUndefined()

		expect(mirrorSignature([])).toBeUndefined()
	})
})

describe('materializeSort · properties', () => {
	// A key is read at the row's original index, so it matches the engine path's
	// `rowKeys` whatever the sort did with the row.
	test.prop([anyRows(), fc.boolean()])('keys a row at its original index', (rows, descending) => {
		const fields = [field('a', descending)]

		const order = computeSortOrder(rows, fields, collator)

		const { rows: sorted, keys } = materializeSort(rows, order, rowKey)

		order.forEach((index, at) => {
			expect(sorted[at]).toBe(rows[index])

			expect(keys[at]).toBe(rowKey(rows[index] as PropertyRow, index))
		})
	})

	test.prop([anyRows()])('leaves the rows it was handed untouched', (rows) => {
		const before = [...rows]

		materializeSort(rows, computeSortOrder(rows, [field('a', false)], collator), rowKey)

		expect(rows).toEqual(before)
	})
})
