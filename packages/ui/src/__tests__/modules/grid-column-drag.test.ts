// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ColumnDragState } from '../../modules/grid/engine/grid-table/resize-view'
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

	const start = (sign: 1 | -1) => {
		const drags: (ColumnDragState | null)[] = []

		const widths: number[] = []

		const ends: number[] = []

		const drag = startColumnDrag({
			column: 'name',
			start: 100,
			at: 50,
			sign,
			setDrag: (state) => drags.push(state),
			setWidth: (width) => widths.push(width),
			onEnd: (travel) => ends.push(travel),
		})

		return { drag, drags, widths, ends }
	}

	it('holds the column in the drag state from the press', () => {
		const { drags, widths } = start(1)

		expect(drags).toEqual([{ column: 'name', travel: 0 }])

		expect(widths).toEqual([])
	})

	it('writes the newest point of the pointer once in each frame', () => {
		const { drag, drags, widths } = start(1)

		drag.move(60)

		drag.move(75)

		expect(frames.size).toBe(1)

		expect(widths).toEqual([])

		flush()

		expect(widths).toEqual([125])

		expect(drags.at(-1)).toEqual({ column: 'name', travel: 25 })
	})

	it('turns the travel over for a right-to-left header', () => {
		const { drag, widths } = start(-1)

		drag.move(30)

		flush()

		expect(widths).toEqual([120])
	})

	it('writes the newest point at the end, and gives its travel', () => {
		const { drag, drags, widths, ends } = start(1)

		drag.move(70)

		drag.end()

		expect(frames.size).toBe(0)

		expect(widths).toEqual([120])

		expect(drags.at(-1)).toBeNull()

		expect(ends).toEqual([20])
	})

	it('gives the travel of the last frame when no move is pending at the end', () => {
		const { drag, widths, ends } = start(1)

		drag.move(80)

		flush()

		drag.end()

		expect(widths).toEqual([130])

		expect(ends).toEqual([30])
	})
})
