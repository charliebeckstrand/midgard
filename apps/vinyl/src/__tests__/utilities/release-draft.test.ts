import { expect, it } from 'vitest'
import { releaseDraft } from '../../utilities/release-draft'
import { makeRelease } from '../fixtures'

it('takes what the catalog tells about the pressing, and nothing about the copy', () => {
	const cover = { kind: 'release', id: 'united' } as const

	expect(releaseDraft(makeRelease({ cover, barcode: '880882162313' }))).toEqual({
		title: 'In Rainbows',
		artist: 'Radiohead',
		artistSort: 'Radiohead',
		artists: [{ id: 'radiohead', name: 'Radiohead' }],
		year: 2007,
		releasedOn: '2008-01-01',
		country: 'US',
		label: 'TBD Records',
		catalogNumber: 'TBD0001',
		barcode: '880882162313',
		format: '12-inch',
		discs: 1,
		pressing: 'United pressing',
		genres: ['alternative rock', 'art rock'],
		tracks: [
			{ position: 'A1', title: '15 Step', seconds: 237 },
			{ position: 'A2', title: 'Bodysnatchers' },
		],
		cover,
		releaseId: 'united',
		releaseGroupId: 'in-rainbows',
		rating: 0,
		photos: [],
	})
})

it('keeps a note that names a color as the color of the vinyl', () => {
	const draft = releaseDraft(makeRelease({ note: 'transparent red' }))

	expect(draft.color).toBe('Transparent red')

	expect(draft.pressing).toBeUndefined()
})
