import { expect, it } from 'vitest'
import { recordDraft } from '../../utilities/record-draft'
import { makeRecord } from '../fixtures'

const photo = { key: 'one', url: 'https://photos.test/one', originalUrl: 'https://photos.test/one' }

it('names a photo and a photo cover by the key, and leaves out what Mimir sets', () => {
	const { id, createdAt, ...fields } = makeRecord({ notes: 'A gift' })

	expect(
		recordDraft({
			...fields,
			id,
			createdAt,
			folderId: 'living-room',
			cover: { kind: 'photo', ...photo },
			photos: [photo],
		}),
	).toEqual({ ...fields, cover: { kind: 'photo', key: 'one' }, photos: ['one'] })
})

it('keeps a cover of the archive', () => {
	const cover = { kind: 'release', id: 'united' } as const

	expect(recordDraft(makeRecord({ cover })).cover).toEqual(cover)
})
