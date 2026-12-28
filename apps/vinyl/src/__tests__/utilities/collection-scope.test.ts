import { describe, expect, it } from 'vitest'
import { scopeRecords } from '../../utilities/collection-scope'
import { NO_FOLDER } from '../../utilities/folders'
import { FOLDERS, makeRecord } from '../fixtures'

const filed = makeRecord({ id: 'filed', folderId: 'office' })

const loose = makeRecord({ id: 'loose', artists: [{ id: 'nina', name: 'Nina Simone' }] })

const nothing = { artistId: null, folderId: null }

describe('scopeRecords', () => {
	it.each([
		['each record', nothing, ['filed', 'loose']],
		['those of a folder', { ...nothing, folderId: 'office' }, ['filed']],
		['those in no folder', { ...nothing, folderId: NO_FOLDER }, ['loose']],
		['those of an artist', { ...nothing, artistId: 'nina' }, ['loose']],
	])('finds %s', (_, asked, ids) => {
		const { records } = scopeRecords(asked, [filed, loose], FOLDERS)

		expect(records.map(({ id }) => id)).toEqual(ids)
	})

	it.each([
		['an artist', { ...nothing, artistId: 'gone' }, 'No records by this artist.'],
		['a folder', { ...nothing, folderId: 'living' }, 'This folder is empty.'],
		['a folder that is gone', { ...nothing, folderId: 'gone' }, 'Folder not found.'],
		['no folder', { ...nothing, folderId: NO_FOLDER }, 'Every record is in a folder.'],
	])('tells why there is no record for %s', (_, asked, text) => {
		expect(scopeRecords(asked, [filed], FOLDERS)).toEqual({ records: [], emptyText: text })
	})
})
