import { expect, it } from 'vitest'
import { splitDiscs } from '../../utilities/record-sides'

/** The positions on each side of each disc. */
const split = (...positions: string[]) =>
	splitDiscs(positions.map((position) => ({ position, title: 'Song' }))).map(({ sides }) =>
		sides.map(({ name, tracks }) => [name, ...tracks.map(({ position }) => position)]),
	)

it.each([
	[
		'a disc with two sides',
		['A1', 'A2', 'B1'],
		[
			[
				['A', 'A1', 'A2'],
				['B', 'B1'],
			],
		],
	],
	[
		'a single with one track on each side',
		['A', 'B'],
		[
			[
				['A', 'A'],
				['B', 'B'],
			],
		],
	],
	[
		'a single with two front sides',
		['A', 'AA'],
		[
			[
				['A', 'A'],
				['AA', 'AA'],
			],
		],
	],
	[
		'an album of two discs',
		['A1', 'B1', 'C1', 'D1'],
		[
			[
				['A', 'A1'],
				['B', 'B1'],
			],
			[
				['C', 'C1'],
				['D', 'D1'],
			],
		],
	],
	[
		'a last disc with one side',
		['A1', 'B1', 'C1'],
		[
			[
				['A', 'A1'],
				['B', 'B1'],
			],
			[['C', 'C1']],
		],
	],
	[
		'discs whose letters start again',
		['1-A1', '1-B1', '2-A1'],
		[
			[
				['A', '1-A1'],
				['B', '1-B1'],
			],
			[['A', '2-A1']],
		],
	],
	[
		'the number of a disc with its name',
		['LP1-A1', 'LP2-C1'],
		[[['A', 'LP1-A1']], [['C', 'LP2-C1']]],
	],
	[
		'a part with no position',
		['A1', '', 'B1'],
		[
			[
				['A', 'A1', ''],
				['B', 'B1'],
			],
		],
	],
	['parts of one track', ['A1.a', 'A1.b'], [[['A', 'A1.a', 'A1.b']]]],
	[
		'a small letter',
		['a1', 'b1'],
		[
			[
				['A', 'a1'],
				['B', 'b1'],
			],
		],
	],
])('splits %s', (_, positions, discs) => {
	expect(split(...positions)).toEqual(discs)
})

it.each([
	['numbers', ['1', '2', '3']],
	['the tracks of a CD beside the vinyl', ['A1', 'B1', 'CD1-1']],
	['a first track with no position', ['', 'A1']],
])('keeps %s on one disc with no side', (_, positions) => {
	expect(split(...positions)).toEqual([[[undefined, ...positions]]])
})

it('has one disc with no side for an album with no tracks', () => {
	expect(splitDiscs([])).toEqual([{ sides: [] }])
})
