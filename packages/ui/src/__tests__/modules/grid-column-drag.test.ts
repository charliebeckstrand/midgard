// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
	draggedWidth,
	nudgedWidth,
	startColumnDrag,
} from '../../modules/grid/engine/grid-table/resize-view'

describe('draggedWidth', () => {
	it('adds the travel of the pointer to the width at the press', () => {
		expect(draggedWidth(120, 30)).toBe(150)

		expect(draggedWidth(120, -30)).toBe(90)
	})

	it('rounds the width to 0.01 px', () => {
		expect(draggedWidth(100, 10.123456)).toBe(110.12)
	})

	it('keeps a width above zero when the travel is more than the width', () => {
		const width = draggedWidth(100, -500)

		expect(width).toBeGreaterThanOrEqual(0)

		expect(width).toBeLessThan(0.01)
	})

	it('gives zero from a zero start', () => {
		expect(draggedWidth(0, 40)).toBe(0)
	})
})

describe('nudgedWidth', () => {
	it('moves the sized width by the delta', () => {
		expect(nudgedWidth({ size: 100 }, 140, 10, undefined)).toBe(150)
	})

	it('moves the declared width when the column holds no sized width', () => {
		expect(nudgedWidth({ size: 100 }, undefined, -10, undefined)).toBe(90)
	})

	it('holds the width to the measured floor and the maximum', () => {
		expect(nudgedWidth({ size: 100 }, 100, -60, 70)).toBe(70)

		expect(nudgedWidth({ size: 100, maxSize: 120 }, 100, 60, undefined)).toBe(120)
	})
})

describe('startColumnDrag', () => {
	let frames: Map<number, FrameRequestCallback>

	let next: number

	beforeEach(() => {
		frames = new Map()

		next = 0

		vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
			next += 1

			frames.set(next, callback)

			return next
		})

		vi.stubGlobal('cancelAnimationFrame', (id: number) => {
			frames.delete(id)
		})
	})

	const flush = () => {
		const pending = [...frames.values()]

		frames.clear()

		for (const callback of pending) callback(0)
	}

	const makeDrag = (sign: 1 | -1) => {
		const drags: (string | null)[] = []

		const widths: number[] = []

		const ends: number[] = []

		const restores: number[] = []

		const drag = startColumnDrag({
			column: 'name',
			start: 100,
			at: 50,
			sign,
			setResizing: (column) => drags.push(column),
			setWidth: (width) => widths.push(width),
			restore: (width) => restores.push(width),
			onEnd: (travel) => ends.push(travel),
		})

		return { drag, drags, widths, restores, ends }
	}

	it('holds the column that resizes from the press', () => {
		const { drags, widths } = makeDrag(1)

		expect(drags).toEqual(['name'])

		expect(widths).toEqual([])
	})

	it('writes the newest point of the pointer once in each frame', () => {
		const { drag, widths } = makeDrag(1)

		drag.move(60)

		drag.move(75)

		expect(frames.size).toBe(1)

		expect(widths).toEqual([])

		flush()

		expect(widths).toEqual([125])
	})

	it('turns the travel over for a right-to-left header', () => {
		const { drag, widths } = makeDrag(-1)

		drag.move(30)

		flush()

		expect(widths).toEqual([120])
	})

	it('writes the newest point at the end, and gives its travel', () => {
		const { drag, drags, widths, ends } = makeDrag(1)

		drag.move(70)

		drag.end()

		expect(frames.size).toBe(0)

		expect(widths).toEqual([120])

		expect(drags.at(-1)).toBeNull()

		expect(ends).toEqual([20])
	})

	it('gives the travel of the last frame when no move is pending at the end', () => {
		const { drag, widths, ends } = makeDrag(1)

		drag.move(80)

		flush()

		drag.end()

		expect(widths).toEqual([130])

		expect(ends).toEqual([30])
	})

	// The pointer goes away and comes back to the pixel of the press.
	it.each([
		['after the frame of the last move', true],
		['before the frame of the last move', false],
	])('ends as a cancel with no net travel, %s', (_, flushed) => {
		const { drag, drags, widths, restores, ends } = makeDrag(1)

		drag.move(80)

		flush()

		drag.move(50)

		if (flushed) flush()

		drag.end()

		expect(frames.size).toBe(0)

		expect(widths).toEqual(flushed ? [130, 100] : [130])

		expect(restores).toEqual([100])

		expect(drags.at(-1)).toBeNull()

		expect(ends).toEqual([0])
	})

	it('restores the width of the start at a cancel, drops the pending point, and gives no travel', () => {
		const { drag, drags, widths, restores, ends } = makeDrag(1)

		drag.move(80)

		flush()

		drag.move(90)

		drag.cancel()

		expect(frames.size).toBe(0)

		expect(widths).toEqual([130])

		expect(restores).toEqual([100])

		expect(drags.at(-1)).toBeNull()

		expect(ends).toEqual([0])
	})

	it('writes nothing at a cancel before a move wrote a width', () => {
		const { drag, drags, widths, restores, ends } = makeDrag(1)

		drag.move(90)

		drag.cancel()

		expect(frames.size).toBe(0)

		expect(widths).toEqual([])

		expect(restores).toEqual([])

		expect(drags.at(-1)).toBeNull()

		expect(ends).toEqual([0])
	})
})
