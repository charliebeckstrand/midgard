import { describe, expect, it } from 'vitest'
import { Loading } from '../../../components/loading'
import { scale } from '../../../recipes/kata/loading'
import { getSlot, renderUI } from '../../helpers'

/**
 * The gaps between the cells of the loading grid. The browser snaps a
 * fractional edge to the pixel grid, so a gap of 2.5px paints as 3px on one side
 * of a cell and as 2px on the other. Each cell and each gap is thus a whole
 * number of pixels.
 */

/** The [start, end] of each of the three columns, or of the three rows, from the edge of the box. */
function tracks(root: HTMLElement, axis: 'x' | 'y') {
	const cells = [...root.querySelectorAll('[data-slot="loading-cell"]')].map((cell) =>
		cell.getBoundingClientRect(),
	)

	const box = root.getBoundingClientRect()

	return axis === 'x'
		? cells.slice(0, 3).map((cell) => [cell.left - box.left, cell.right - box.left] as const)
		: [0, 3, 6].map((index) => {
				const cell = cells[index] as DOMRect

				return [cell.top - box.top, cell.bottom - box.top] as const
			})
}

function pitch(root: HTMLElement, axis: 'x' | 'y') {
	const [first, second, third] = tracks(root, axis) as [
		readonly [number, number],
		readonly [number, number],
		readonly [number, number],
	]

	return {
		cells: [first, second, third].map(([start, end]) => end - start),
		gaps: [second[0] - first[1], third[0] - second[1]],
		// The space outside the cells, at the start and at the end.
		inset: [first[0], root.getBoundingClientRect().width - third[1]],
	}
}

/** The whole-pixel cell and gap of each step. */
const PITCH = {
	xs: { cell: 4, gap: 2 },
	sm: { cell: 4, gap: 3 },
	md: { cell: 5, gap: 2 },
	lg: { cell: 5, gap: 3 },
	xl: { cell: 6, gap: 3 },
} as const

describe('the pitch of the loading grid (real browser)', () => {
	it.each(scale)('gives whole and equal cells and gaps on both axes at %s', (size) => {
		const root = getSlot(renderUI(<Loading variant="grid" size={size} />).container, 'loading-grid')

		const { cell, gap } = PITCH[size]

		for (const axis of ['x', 'y'] as const) {
			const { cells, gaps, inset } = pitch(root, axis)

			expect(cells).toEqual([cell, cell, cell])

			expect(gaps).toEqual([gap, gap])

			// The cells stay inside the box, in its center.
			expect(inset[0]).toBeGreaterThanOrEqual(0)

			expect(inset[0]).toBe(inset[1])
		}
	})

	it('grows with the box of a consumer class', () => {
		const root = getSlot(
			renderUI(<Loading variant="grid" className="size-10" />).container,
			'loading-grid',
		)

		expect(pitch(root, 'x')).toEqual({ cells: [10, 10, 10], gaps: [5, 5], inset: [0, 0] })
	})
})
