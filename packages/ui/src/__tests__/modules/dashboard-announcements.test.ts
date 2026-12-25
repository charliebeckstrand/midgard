// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	describeDragAtStart,
	describeDragCancel,
	describeDragEnd,
	describeDragMove,
	describeDragStart,
	describeOthers,
	describeStackAtStart,
	describeStackCancel,
	describeStackEnd,
	describeStackMove,
	describeStackStart,
} from '../../modules/dashboard/engine/dashboard-announcements'
import type { DashboardCell } from '../../modules/dashboard/engine/dashboard-layout'
import { intlEn } from '../../primitives/intl/intl-catalog'

/** A tile at the third column of the second row, eight columns wide. */
const CELL: DashboardCell = { id: 'a', x: 2, y: 1, w: 8, h: 10, static: false }

describe('describeDragStart', () => {
	it('names the tile and its cell', () => {
		expect(describeDragStart(intlEn, 'Revenue', CELL, 24)).toBe(
			'Picked up Revenue at column 3 of 24, row 2, 8 columns wide.',
		)
	})
})

describe('describeDragMove', () => {
	it('says that a drop changes nothing when the preview has no cell or no change', () => {
		const blocked = 'Revenue cannot go here. A drop now changes nothing.'

		expect(describeDragMove(intlEn, 'Revenue', null, 24, null, null)).toBe(blocked)

		expect(describeDragMove(intlEn, 'Revenue', null, 24, 'move', null)).toBe(blocked)

		expect(describeDragMove(intlEn, 'Revenue', CELL, 24, null, null)).toBe(blocked)
	})

	it('names the partner of a swap', () => {
		expect(describeDragMove(intlEn, 'Revenue', CELL, 24, 'swap', 'Orders')).toBe(
			'Revenue swaps with Orders, to column 3 of 24, row 2, 8 columns wide.',
		)
	})

	it('names the partner of a shift', () => {
		expect(describeDragMove(intlEn, 'Revenue', CELL, 24, 'shift', 'Traffic')).toBe(
			'Revenue moves before or after Traffic, to column 3 of 24, row 2, 8 columns wide.',
		)
	})

	it('names only the cell of a move, or of a reorder with no partner', () => {
		const moved = 'Revenue moves to column 3 of 24, row 2, 8 columns wide.'

		expect(describeDragMove(intlEn, 'Revenue', CELL, 24, 'move', null)).toBe(moved)

		expect(describeDragMove(intlEn, 'Revenue', CELL, 24, 'swap', null)).toBe(moved)

		expect(describeDragMove(intlEn, 'Revenue', CELL, 24, 'shift', null)).toBe(moved)
	})
})

describe('describeDragAtStart', () => {
	it('names the start cell, where a drop changes nothing', () => {
		expect(describeDragAtStart(intlEn, 'Revenue', CELL, 24)).toBe(
			'Revenue is over its start place, column 3 of 24, row 2, 8 columns wide. A drop now changes nothing.',
		)
	})
})

describe('describeDragEnd', () => {
	it('names the cell of a drop that moved the tile', () => {
		expect(describeDragEnd(intlEn, 'Revenue', CELL, 24, true)).toBe(
			'Dropped Revenue at column 3 of 24, row 2, 8 columns wide.',
		)
	})

	it('says that a drop with no move left the board as it was', () => {
		expect(describeDragEnd(intlEn, 'Revenue', CELL, 24, false)).toBe(
			'Dropped Revenue. The board did not change.',
		)
	})
})

describe('describeOthers', () => {
	it('counts the other tiles that change with the tile', () => {
		const [b, c] = [
			{ ...CELL, id: 'b' },
			{ ...CELL, id: 'c' },
		]

		const say = (...after: DashboardCell[]) =>
			describeOthers(intlEn, 'Revenue moved.', 'a', [CELL, b, c], after)

		expect(say({ ...CELL, x: 9 }, b, c)).toBe('Revenue moved.')

		expect(say({ ...CELL, x: 9 }, { ...b, w: 4 }, c)).toBe('Revenue moved. 1 other tile changed.')

		expect(say(CELL, { ...b, w: 4 }, { ...c, y: 4 })).toBe('Revenue moved. 2 other tiles changed.')
	})
})

describe('describeDragCancel', () => {
	it('names the cell that the tile returned to', () => {
		expect(describeDragCancel(intlEn, 'Revenue', CELL, 24)).toBe(
			'Canceled. Revenue returned to column 3 of 24, row 2, 8 columns wide.',
		)
	})
})

describe('stack announcements', () => {
	const place = { position: 2, total: 5 }

	it('names the place of the tile in reading order', () => {
		expect(describeStackStart(intlEn, 'Revenue', place)).toBe('Picked up Revenue, position 2 of 5.')

		expect(describeStackMove(intlEn, 'Revenue', place)).toBe('Revenue moved to position 2 of 5.')

		expect(describeStackAtStart(intlEn, 'Revenue', place)).toBe(
			'Revenue is over its start place, position 2 of 5. A drop now changes nothing.',
		)

		expect(describeStackEnd(intlEn, 'Revenue', place)).toBe('Dropped Revenue, position 2 of 5.')

		expect(describeStackCancel(intlEn, 'Revenue', place)).toBe(
			'Returned Revenue to position 2 of 5.',
		)
	})
})
