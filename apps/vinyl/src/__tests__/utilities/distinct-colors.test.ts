import { expect, it } from 'vitest'
import { distinctColors } from '../../utilities/distinct-colors'
import { makeRecord } from '../fixtures'

const red = makeRecord({ id: 'red', color: 'Red' })

const blue = makeRecord({ id: 'blue', color: 'Blue' })

const plain = makeRecord({ id: 'plain' })

const other = makeRecord({ id: 'other', albumId: 'other', color: 'Green' })

it.each([
	['two colors', [red, blue, other], { red: 'Red', blue: 'Blue' }],
	['a color and none', [red, plain], { red: 'Red' }],
	['one color two times', [red, { ...red, id: 'again' }], {}],
	[
		'one color two times and another',
		[red, { ...red, id: 'again' }, blue],
		{ red: 'Red', again: 'Red', blue: 'Blue' },
	],
	['no color', [plain, { ...plain, id: 'again' }], {}],
	['one copy', [red, other], {}],
])('gives the colors of an album with %s', (_, records, colors) => {
	expect(Object.fromEntries(distinctColors(records))).toEqual(colors)
})
