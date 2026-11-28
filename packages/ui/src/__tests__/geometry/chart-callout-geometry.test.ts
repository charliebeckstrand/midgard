// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { CALLOUT_GAP, CALLOUT_HEIGHT } from '../../modules/chart/engine/chart-constants'
import { placeCallouts } from '../../modules/chart/engine/chart-geometry/callout'

/**
 * The placement of a callout badge. What a chart draws from it is in
 * `modules/chart-callout.test.tsx`.
 */

const FRAME = { x: 0, y: 0, width: 400, height: 200 }

const WIDTH = 36

const item = (row: number, index = row) => ({ index, row, text: 'Up', width: WIDTH })

describe('placeCallouts', () => {
	it('sits over a rising bar, centered on the band, with its bottom edge the gap over the bar end', () => {
		const [callout] = placeCallouts(
			[item(0)],
			{ bandPositions: [100], points: [[80]], baseline: 180 },
			'vertical',
			FRAME,
		)

		expect(callout?.box).toEqual({
			x0: 100 - WIDTH / 2,
			x1: 100 + WIDTH / 2,
			y0: 80 - CALLOUT_GAP - CALLOUT_HEIGHT,
			y1: 80 - CALLOUT_GAP,
		})

		// The badge anchors at the middle of its bottom edge.
		expect([callout?.x, callout?.y, callout?.align]).toEqual([100, 80 - CALLOUT_GAP, [0.5, 1]])
	})

	it('reads the outermost mark of a group, and sits under a falling bar', () => {
		const [up] = placeCallouts(
			[item(0)],
			{ bandPositions: [100], points: [[120, 60, 90]], baseline: 180 },
			'vertical',
			FRAME,
		)

		expect(up?.box.y1).toBe(60 - CALLOUT_GAP)

		const [down] = placeCallouts(
			[item(0)],
			{ bandPositions: [100], points: [[150]], baseline: 100 },
			'vertical',
			FRAME,
		)

		expect(down?.box.y0).toBe(150 + CALLOUT_GAP)

		expect([down?.y, down?.align]).toEqual([150 + CALLOUT_GAP, [0.5, 0]])
	})

	it('sits right of a horizontal bar, level with the band', () => {
		const [callout] = placeCallouts(
			[item(0)],
			{ bandPositions: [50], points: [[200]], baseline: 0 },
			'horizontal',
			FRAME,
		)

		expect(callout?.box.x0).toBe(200 + CALLOUT_GAP)

		expect([callout?.x, callout?.y, callout?.align]).toEqual([200 + CALLOUT_GAP, 50, [0, 0.5]])
	})

	it('sits left of a horizontal bar that falls, anchored at its right edge', () => {
		const [callout] = placeCallouts(
			[item(0)],
			{ bandPositions: [50], points: [[120]], baseline: 200 },
			'horizontal',
			FRAME,
		)

		expect(callout?.box.x1).toBe(120 - CALLOUT_GAP)

		expect([callout?.x, callout?.align]).toEqual([120 - CALLOUT_GAP, [1, 0.5]])
	})

	it('stays inside the frame', () => {
		const [callout] = placeCallouts(
			[item(0)],
			{ bandPositions: [4], points: [[10]], baseline: 180 },
			'vertical',
			FRAME,
		)

		expect(callout?.box.x0).toBe(0)

		expect(callout?.box.y0).toBe(0)
	})

	it('skips a category with no mark, and drops the later of two badges that overlap', () => {
		const placed = placeCallouts(
			[item(0), item(1), item(2)],
			{ bandPositions: [100, 110, 300], points: [[80], [80], []], baseline: 180 },
			'vertical',
			FRAME,
		)

		expect(placed.map((callout) => callout.index)).toEqual([0])
	})
})
