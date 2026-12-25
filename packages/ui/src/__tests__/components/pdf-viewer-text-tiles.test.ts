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

	it('stops each run at the nearest line above and below it', () => {
		const small = { ...run(60, 30, 30), height: 4 }

		const [high, low, below] = tile({ ...run(10, 20, 30), height: 20 }, small, run(10, 60, 80))

		expect(high).toEqual([20, 10, 10, 10])

		expect(low).toEqual([30, 10, 13, 10])

		expect(below).toEqual([10, 10, 130, 10])
	})

	it('grows along the text of a page that is written on its side', () => {
		// A quarter turn clockwise: the text goes down the page, and its lines go to the left.
		const turn = Math.PI / 2

		expect(tile(run(90, 20, 50, turn), run(90, 110, 40, turn))).toEqual([
			[10, 20, 80, 20],
			[10, 50, 80, 20],
		])
	})

	it('keeps the box of a run at a different angle, and stops at it', () => {
		const [, watermark, line] = tile(
			run(10, 20, 80),
			run(50, 80, 20, Math.PI / 2),
			run(10, 150, 80),
		)

		expect(watermark).toEqual([0, 0, 0, 0])

		expect(line).toEqual([25, 10, 40, 10])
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
