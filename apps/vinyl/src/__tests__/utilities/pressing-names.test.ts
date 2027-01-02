import { describe, expect, it } from 'vitest'
import type { Pressing } from '../../types'
import { namePressings } from '../../utilities/pressing-names'
import { makePressing } from '../fixtures'

/** Names pressings that have the same country, year, label, and number, and no note. */
function nameAlike(...pressings: Partial<Pressing>[]) {
	const names = namePressings(
		pressings.map((pressing, index) =>
			makePressing({ id: String(index), note: undefined, ...pressing }),
		),
	)

	return [...names.values()].map(({ marks, newMarks }) => ({ marks, newMarks }))
}

describe('namePressings', () => {
	it('adds nothing to a name that one pressing has', () => {
		expect(
			nameAlike({ edition: ['Reissue'], owners: 5 }, { note: 'red', edition: ['LP'], owners: 9 }),
		).toEqual([
			{ marks: [], newMarks: [] },
			{ marks: [], newMarks: [] },
		])
	})

	it('adds the words of the edition that not all of them have', () => {
		expect(
			nameAlike(
				{ edition: ['LP', 'Album'], owners: 5 },
				{ edition: ['LP', 'Album', 'Reissue', 'Stereo'], owners: 9 },
			),
		).toEqual([
			{ marks: [], newMarks: [] },
			{ marks: ['Reissue, Stereo'], newMarks: ['Reissue, Stereo'] },
		])
	})

	it('adds another line that differs, and does not repeat it in the list', () => {
		expect(
			nameAlike({ catalogNumber: 'A1', owners: 5 }, { catalogNumber: 'B2', owners: 9 }),
		).toEqual([
			{ marks: ['TBD Records A1'], newMarks: [] },
			{ marks: ['TBD Records B2'], newMarks: [] },
		])
	})

	it('adds the number of owners only to those that no other fact tells apart', () => {
		expect(
			nameAlike(
				{ edition: ['LP'], owners: 1204 },
				{ edition: ['LP'], owners: 1 },
				{ edition: ['LP', 'Promo'], owners: 8 },
			).map(({ marks }) => marks),
		).toEqual([['1,204 owners'], ['1 owner'], ['Promo']])
	})
})
