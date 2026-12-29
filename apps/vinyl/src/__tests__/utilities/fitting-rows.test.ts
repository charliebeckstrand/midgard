import { describe, expect, it } from 'vitest'
import { fittingRows, spreadRows } from '../../utilities/fitting-rows'

const lines = (count: number) => Array.from({ length: count }, () => 32)

it.for<{ name: string; heights: number[]; room: number; count: number }>([
	{ name: 'each row when they end at the room', heights: lines(10), room: 320, count: 10 },
	{ name: 'each row when they end before the room', heights: lines(3), room: 320, count: 3 },
	{
		name: 'one row less than the room has, which the button takes',
		heights: lines(11),
		room: 320,
		count: 9,
	},
	{
		name: 'the rows before a high one that does not fit',
		heights: [32, 32, 56, 32],
		room: 144,
		count: 2,
	},
	{
		name: 'each row when only a high last one does not fit',
		heights: [32, 32, 32, 56],
		room: 128,
		count: 4,
	},
	{ name: 'each of two rows when the room has none', heights: lines(2), room: 20, count: 2 },
	{
		name: 'as many high rows as the button leaves room for',
		heights: [56, 56, 56, 56, 56, 56],
		room: 277,
		count: 4,
	},
	{ name: 'one row when the room has none', heights: lines(4), room: 20, count: 1 },
	{ name: 'no row of an empty list', heights: [], room: 320, count: 0 },
])('gives $name', ({ heights, room, count }) => {
	expect(fittingRows(heights, room, 32)).toBe(count)
})

describe('spreadRows', () => {
	/** The room that `count` lines of 20 px take with `pad` on each side of each divider of 1 px. */
	const roomFor = (count: number, pad: number) => count * 20 + (count - 1) * (2 * pad + 1)

	const facts = (count: number) => Array.from({ length: count }, () => 20)

	it.for<{ name: string; heights: number[]; room: number; count: number; pad?: number }>([
		{
			name: 'large gaps to a short list',
			heights: facts(5),
			room: roomFor(5, 20),
			count: 5,
			pad: 20,
		},
		{ name: 'small gaps to a long list', heights: facts(9), room: roomFor(9, 4), count: 9, pad: 4 },
		{ name: 'the gaps of the list to four rows', heights: facts(4), room: 320, count: 4 },
		{
			name: 'the last line to the button, with two rows behind it at least',
			heights: facts(9),
			room: roomFor(9, 3.9),
			count: 7,
			pad: (roomFor(9, 3.9) - 40 - 7 * 20 - 6) / 12,
		},
		{
			name: 'only the rows that fit over the button',
			heights: facts(12),
			room: roomFor(8, 4) + 40,
			count: 8,
			pad: 4,
		},
		{
			name: 'the least gap to two high rows that go past the room',
			heights: [200, 200, 20, 20, 20],
			room: 320,
			count: 2,
			pad: 4,
		},
	])('gives $name', ({ heights, room, count, pad }) => {
		const spread = spreadRows(heights, room, 40)

		expect(spread.count).toBe(count)

		if (pad === undefined) expect(spread.pad).toBeUndefined()
		else expect(spread.pad).toBeCloseTo(pad)
	})
})
