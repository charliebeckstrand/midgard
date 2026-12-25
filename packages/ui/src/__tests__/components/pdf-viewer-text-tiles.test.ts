// @vitest-environment node

import { describe, expect, it } from 'vitest'
import type { TextRun } from '../../components/pdf-viewer/pdf-viewer-text-tiles'
import { tileRuns } from '../../components/pdf-viewer/pdf-viewer-text-tiles'

const run = (x: number, y: number, width: number, angle = 0): TextRun => ({
	x,
	y,
	width,
	height: 10,
	angle,
})

/** The padding of each run of a page of 100 by 200 points, in whole numbers. */
const tile = (...runs: TextRun[]) =>
	tileRuns(runs, 100, 200).map(({ left, top, right, bottom }) =>
		// `|| 0` turns a negative zero into zero.
		[top, right, bottom, left].map((size) => Math.round(size) || 0),
	)

describe('tileRuns', () => {
	it('gives the whole page to a single run', () => {
		expect(tile(run(20, 50, 30))).toEqual([[50, 50, 140, 20]])
	})

	it('halves the gap between two runs of a line, and between two lines', () => {
		expect(tile(run(10, 20, 20), run(50, 20, 40), run(10, 50, 80))).toEqual([
			[20, 10, 10, 10],
			[20, 10, 10, 10],
			[10, 10, 140, 10],
		])
	})

	it('leaves no space beside a line that is higher than its neighbor', () => {
		const small = { ...run(60, 30, 30), height: 4 }

		const [high, low, below] = tile({ ...run(10, 20, 30), height: 20 }, small, run(10, 60, 80))

		expect(high).toEqual([20, 10, 10, 10])

		// The space under the small run is all its own, down to the middle of the gap of the high one.
		expect(low).toEqual([30, 10, 16, 10])

		expect(below).toEqual([10, 10, 130, 10])
	})

	it('gives a blank line in one column to that column, and not to the text beside it', () => {
		const [left, above, below] = tile(run(10, 30, 30), run(60, 10, 30), run(60, 60, 30))

		// The two runs of the right column share its blank line, from 20 to 60.
		expect(above).toEqual([10, 10, 20, 10])

		expect(below).toEqual([20, 10, 130, 10])

		expect(left).toEqual([30, 10, 160, 10])
	})

	it('gives the empty cells of a column to their rows, and not to a cell far above them', () => {
		const rows = Array.from({ length: 8 }, (_, index) => run(10, 20 + index * 20, 30))

		const tiles = tile(run(60, 20, 30), ...rows)

		// The last row takes the space to the edge of the page.
		expect(tiles.at(-1)).toEqual([5, 60, 30, 10])

		// The one cell of the column stays off the rows from the third one down.
		expect(tiles[0]?.[2]).toBeLessThan(30)
	})

	it('grows along the text of a page that is written on its side', () => {
		// A quarter turn clockwise: the text goes down the page, and its lines go to the left.
		const turn = Math.PI / 2

		expect(tile(run(90, 20, 50, turn), run(90, 110, 40, turn))).toEqual([
			[10, 20, 80, 20],
			[10, 50, 80, 20],
		])
	})

	it('sees a high run that starts far above the line of a run beside it', () => {
		// The search stops at the lowest bottom of the runs above, and not at the first one.
		const high = { ...run(10, 20, 20), height: 100 }

		const [, , beside] = tile(high, run(60, 40, 30), run(60, 100, 30))

		// Half of the gap to the high run, which is 30 wide.
		expect(beside?.[3]).toBe(15)
	})

	it('grows no run on a page with too many of them', () => {
		const drawing = Array.from({ length: 3001 }, (_, index) => run(index % 90, index % 190, 1))

		expect(
			tile(...drawing)
				.flat()
				.every((size) => size === 0),
		).toBe(true)
	})

	it('keeps the box of a run at a different angle, and stops at it', () => {
		const [, watermark, line] = tile(
			run(10, 20, 80),
			run(50, 80, 20, Math.PI / 2),
			run(10, 150, 80),
		)

		expect(watermark).toEqual([0, 0, 0, 0])

		// The watermark takes none of the gap.
		expect(line).toEqual([50, 10, 40, 10])
	})

	it('grows both runs of a text that is drawn twice', () => {
		expect(tile(run(10, 20, 40), run(10.5, 20, 40))).toEqual([
			[20, 0, 170, 10],
			[20, 50, 170, 0],
		])
	})

	it('grows neither of two runs into the strip that they share', () => {
		expect(tile(run(10, 20, 40), run(45, 20, 45))).toEqual([
			[20, 0, 170, 10],
			[20, 10, 170, 0],
		])
	})
})
