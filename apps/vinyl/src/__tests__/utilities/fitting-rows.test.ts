import { expect, it } from 'vitest'
import { fittingRows } from '../../utilities/fitting-rows'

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
