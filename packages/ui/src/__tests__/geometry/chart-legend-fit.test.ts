// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { LegendEntryRect } from '../../modules/chart/engine/chart-legend/fit'
import {
	OVERFLOW_CHIP_RESERVE,
	legendColumnRanges,
	legendColumns,
	legendRanges,
	packLegendRow,
	visibleLegendCount,
} from '../../modules/chart/engine/chart-legend/fit'

/** Entries at ascending right edges on the given rows, in wrap order. */
function rects(...entries: [row: number, right: number][]): LegendEntryRect[] {
	return entries.map(([row, right]) => ({ row, right }))
}

const WIDTH = 400

describe('visibleLegendCount', () => {
	it.for<{ name: string; entries: LegendEntryRect[]; cap: number; count: number }>([
		{
			// Two rows of entries, cap of two: everything fits, so no chip and the full
			// count returns.
			name: 'shows every entry when none wrap past the cap',
			entries: rects([0, 120], [0, 250], [1, 130], [1, 260]),
			cap: 2,
			count: 4,
		},
		{
			// Five entries over three rows, cap two: the two on row 2 overflow. The last
			// visible sits on row 1 with room to spare, so the chip needs no trim.
			name: 'cuts at the cap when a later row overflows, chip room permitting',
			entries: rects([0, 120], [0, 250], [1, 130], [2, 120], [2, 250]),
			cap: 2,
			count: 3,
		},
		{
			// The last within-cap entry ends at 380 on the final capped row; the chip
			// needs 48 more, past the 400 edge, so it drops, and the chip takes its slot.
			name: 'trims the last visible entry when the chip would not fit beside it',
			entries: rects([0, 120], [1, 200], [1, 380], [2, 120]),
			cap: 2,
			count: 2,
		},
		{
			// Same shape, but the last entry ends at 300: the chip's 48 fits within 400,
			// so it stays.
			name: 'keeps the last visible entry when the chip fits beside it',
			entries: rects([0, 120], [1, 200], [1, 300], [2, 120]),
			cap: 2,
			count: 3,
		},
		{
			// Three entries pack the final row to its edge; the chip pushes the trim back
			// past all of them to the one that leaves room.
			// Rows: entry0 row0; entries 1-3 row1 (right 180/280/385); entry4 row2 spills.
			// The final row trims 385 (no room) and 280 (280+48=328 ≤ 400 → fits), so the
			// cut keeps entry0, entry1(180), entry2(280): three entries.
			name: 'cascades the trim across several tight entries on the final row',
			entries: rects([0, 300], [1, 180], [1, 280], [1, 385], [2, 120]),
			cap: 2,
			count: 3,
		},
		{
			name: 'shows nothing when the cap is zero',
			entries: rects([0, 120], [0, 250]),
			cap: 0,
			count: 0,
		},
	])('$name', ({ entries, cap, count }) => {
		expect(visibleLegendCount(entries, cap, WIDTH, OVERFLOW_CHIP_RESERVE)).toBe(count)
	})
})

describe('legendColumns', () => {
	// Entries of 24 px with a gap of 6 px: a pitch of 30 px.
	const ROW = 24

	const GAP = 6

	it.each([
		{
			name: 'fills one column while the entries fit',
			count: 3,
			height: 90,
			rows: 3,
			columns: 1,
			shown: 3,
		},
		{
			name: 'needs no gap under the last entry',
			count: 3,
			height: 84,
			rows: 3,
			columns: 1,
			shown: 3,
		},
		{
			name: 'opens a second column, and shares the entries',
			count: 5,
			height: 84,
			rows: 3,
			columns: 2,
			shown: 5,
		},
		{ name: 'balances two columns', count: 4, height: 84, rows: 2, columns: 2, shown: 4 },
		{
			name: 'folds the rest into the chip in the last cell',
			count: 9,
			height: 84,
			rows: 3,
			columns: 2,
			shown: 5,
		},
		{
			name: 'shows the chip alone when no entry fits',
			count: 3,
			height: 20,
			rows: 1,
			columns: 1,
			shown: 0,
		},
	])('$name', ({ count, height, rows, columns, shown }) => {
		expect(legendColumns(count, height, ROW, GAP)).toEqual({ rows, columns, shown })
	})

	it('keeps one column where the panel is too narrow for two', () => {
		expect(legendColumns(5, 84, ROW, GAP, 1)).toEqual({ rows: 3, columns: 1, shown: 2 })
	})

	it('shows each entry before the first measure', () => {
		expect(legendColumns(4, 0, 0, 0)).toEqual({ rows: 4, columns: 1, shown: 4 })
	})

	it('shows nothing for no entries', () => {
		expect(legendColumns(0, 100, ROW, GAP)).toEqual({ rows: 0, columns: 1, shown: 0 })
	})
})

describe('packLegendRow', () => {
	it('wraps an entry that does not fit the room that its row leaves', () => {
		expect(packLegendRow([100, 150, 120], 300)).toEqual(rects([0, 100], [0, 250], [1, 120]))
	})

	it('keeps an entry on its row when it fits the room exactly', () => {
		expect(packLegendRow([100, 200], 300)).toEqual(rects([0, 100], [0, 300]))
	})

	it('gives an entry wider than the row the width of the row, on a row of its own', () => {
		expect(packLegendRow([100, 500, 50], 300)).toEqual(rects([0, 100], [1, 300], [2, 50]))
	})
})

describe('legendRanges', () => {
	const ONE_ROW = () => 1

	it('starts a range at each width at which the cut changes', () => {
		// One row. Below 148 px, the chip shows alone. The chip fits beside the
		// first entry from 148 px. The two entries fit with no chip from 250 px.
		expect(legendRanges([100, 150], 2, ONE_ROW, [], OVERFLOW_CHIP_RESERVE)).toEqual([
			{ from: 0, rows: 1, shown: 0 },
			{ from: 148, rows: 1, shown: 1 },
			{ from: 250, rows: 1, shown: 2 },
		])
	})

	it('gives each width the cut that the fit gives it', () => {
		const widths = [64.78125, 137.90625, 99.1875, 128.4375, 53.46875]

		const rowsAt = (width: number) => (width >= 383.5 ? 2 : 1)

		const ranges = legendRanges(widths, widths.length, rowsAt, [383.5], OVERFLOW_CHIP_RESERVE)

		for (let width = 0.25; width <= 600; width += 0.25) {
			const range = ranges.findLast((candidate) => candidate.from <= width)

			const rows = rowsAt(width)

			expect(range, `${width} px`).toEqual(
				expect.objectContaining({
					rows,
					shown: visibleLegendCount(
						packLegendRow(widths, width),
						rows,
						width,
						OVERFLOW_CHIP_RESERVE,
					),
				}),
			)
		}
	})

	it('changes only the rows when the widths are not known', () => {
		expect(legendRanges(null, 4, (width) => (width >= 383.5 ? 2 : 1), [383.5], 48)).toEqual([
			{ from: 0, rows: 1, shown: 4 },
			{ from: 383.5, rows: 2, shown: 4 },
		])
	})
})

describe('legendColumnRanges', () => {
	it('starts a range at each height at which one more row fits', () => {
		// Five entries of 32 px in one column: the chip alone up to two rows, as
		// the chip takes the last cell, then a cut until all five fit.
		expect(legendColumnRanges(5, 32, 0, 1)).toEqual([
			{ from: 0, fit: 0, rows: 1, columns: 1, shown: 0 },
			{ from: 64, fit: 2, rows: 2, columns: 1, shown: 1 },
			{ from: 96, fit: 3, rows: 3, columns: 1, shown: 2 },
			{ from: 128, fit: 4, rows: 4, columns: 1, shown: 3 },
			{ from: 160, fit: 5, rows: 5, columns: 1, shown: 5 },
		])
	})

	it('gives each height the grid that the fit gives it', () => {
		for (const gap of [0, 12]) {
			for (const columns of [1, 2]) {
				const ranges = legendColumnRanges(9, 32, gap, columns)

				for (let height = 0; height <= 500; height += 0.25) {
					const range = ranges.findLast((candidate) => candidate.from <= height)

					expect(range, `${height} px, gap ${gap}, ${columns} columns`).toEqual(
						expect.objectContaining(legendColumns(9, height, 32, gap, columns)),
					)
				}
			}
		}
	})
})
