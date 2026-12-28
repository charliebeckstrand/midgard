import { describe, expect, it } from 'vitest'
import type { ImportedRecord } from '../../types'
import type { FileRecord } from '../../utilities/collection-file'
import {
	importDraft,
	leaveOutHeld,
	leaveOutKnown,
	matchQuery,
	splitImport,
} from '../../utilities/import-records'
import { makeRecord } from '../fixtures'

/** A record of a file, with the fields that a case needs. */
function makeFileRecord(
	catalog: Partial<ImportedRecord> = {},
	own: Partial<ImportedRecord> = {},
): FileRecord {
	return { row: 0, own, catalog: { title: 'In Rainbows', artist: 'Radiohead', ...catalog } }
}

/** Whether the collection already has the record of a file. */
function isHeld(record: FileRecord, held: Parameters<typeof makeRecord>[0]) {
	return (
		leaveOutHeld([{ record, match: null }], [makeRecord({ releaseId: undefined, ...held })])
			.length === 0
	)
}

it('asks the catalog for a record by its names and its ids', () => {
	expect(matchQuery(makeFileRecord({ label: 'XL', discogsId: 7 }, { notes: 'Mine' }))).toEqual({
		title: 'In Rainbows',
		artist: 'Radiohead',
		discogsId: 7,
		releaseId: undefined,
	})
})

it('asks the catalog for a record that only its name finds in the collection', () => {
	const records = [makeFileRecord({ discogsId: 7 }), makeFileRecord({ discogsId: 8 })]

	expect(leaveOutKnown(records, [makeRecord({ discogsId: 7 }), makeRecord()])).toEqual([records[1]])
})

describe('leaveOutHeld', () => {
	it('tells a record by its id, whatever its names are', () => {
		const record = makeFileRecord({ title: 'In Rainbows (Reissue)', discogsId: 7 })

		expect(isHeld(record, { discogsId: 7 })).toBe(true)

		expect(isHeld(makeFileRecord({ discogsId: 7 }), { discogsId: 8 })).toBe(false)
	})

	it('tells a record with no common id by its names, unless its catalog number is another one', () => {
		const record = makeFileRecord({ title: 'IN RAINBOWS', catalogNumber: 'tbd-0001' })

		expect(isHeld(record, { catalogNumber: 'TBD 0001' })).toBe(true)

		expect(isHeld(record, { catalogNumber: undefined })).toBe(true)

		expect(isHeld(record, { catalogNumber: 'XLLP 324' })).toBe(false)

		expect(isHeld(record, { artist: 'Radio Head Tribute' })).toBe(false)
	})

	it('tells a record by the release that the catalog finds for it', () => {
		const record = makeFileRecord({ catalogNumber: 'TBD0001, XURBIA0001', discogsId: 7 })

		const held = [makeRecord({ releaseId: 'united', catalogNumber: 'TBD0001' })]

		const leaveOut = (releaseId: string) =>
			leaveOutHeld([{ record, match: { releaseId } }], held).length

		expect(leaveOut('united')).toBe(0)

		expect(leaveOut('europe')).toBe(1)
	})

	it('pairs a record by its id before one of the same name', () => {
		const entries = ['europe', 'united'].map((releaseId, row) => ({
			record: { ...makeFileRecord({ discogsId: row + 1 }), row },
			match: releaseId === 'united' ? { releaseId } : null,
		}))

		expect(leaveOutHeld(entries, [makeRecord({ releaseId: 'united' })])).toEqual([entries[0]])
	})

	it('pairs a record by its catalog number before one that has none', () => {
		const entries = [undefined, 'TBD0001'].map((catalogNumber, row) => ({
			record: { ...makeFileRecord({ catalogNumber }), row },
			match: null,
		}))

		const held = [makeRecord({ releaseId: undefined, catalogNumber: 'TBD0001' })]

		expect(leaveOutHeld(entries, held)).toEqual([entries[0]])
	})

	it('tells two titles of only signs apart', () => {
		const record = makeFileRecord({ title: '=' })

		expect(isHeld(record, { title: '÷' })).toBe(false)

		expect(isHeld(record, { title: '=' })).toBe(true)
	})

	it('keeps the second copy of a record when the collection has one', () => {
		const copies = [0, 1].map((row) => ({ record: { ...makeFileRecord(), row }, match: null }))

		expect(leaveOutHeld(copies, [makeRecord()])).toEqual([copies[1]])
	})
})

describe('importDraft', () => {
	it('takes what the user wrote, then the catalog, then the file', () => {
		const record = makeFileRecord(
			{ label: 'XL', catalogNumber: 'XLLP 324' },
			{ rating: 4, notes: 'Mine', store: undefined },
		)

		const match = { title: 'In Rainbows', label: 'XL Recordings', rating: 0, genres: ['rock'] }

		expect(importDraft({ record, match })).toEqual({
			title: 'In Rainbows',
			artist: 'Radiohead',
			label: 'XL Recordings',
			catalogNumber: 'XLLP 324',
			genres: ['rock'],
			tracks: [],
			photos: [],
			rating: 4,
			notes: 'Mine',
		})
	})

	it('keeps a field that the user cleared, and the artists that the credit of the user still names', () => {
		const match = {
			artist: 'David Bowie & Queen',
			artistSort: 'Bowie, David & Queen',
			artists: [
				{ id: 'bowie', name: 'David Bowie' },
				{ id: 'queen', name: 'Queen' },
			],
			color: 'Red',
		}

		const record = makeFileRecord({}, { artist: 'Queen', color: undefined })

		expect(importDraft({ record, match })).toMatchObject({
			artist: 'Queen',
			artistSort: undefined,
			artists: [{ id: 'queen', name: 'Queen' }],
			color: undefined,
		})
	})

	it('keeps the sort name and the artists of a credit that the user did not change', () => {
		const match = {
			artist: 'Radiohead',
			artistSort: 'Radiohead',
			artists: [{ id: 'r', name: 'R' }],
		}

		const record = makeFileRecord({}, { artist: 'Radiohead' })

		expect(importDraft({ record, match })).toMatchObject(match)
	})
})

describe('splitImport', () => {
	it('fills each request up to the limit of the gateway, in order', () => {
		// Each character of the notes takes three bytes.
		const records = Array.from({ length: 100 }, (_, index) =>
			importDraft({
				record: makeFileRecord({ discogsId: index + 1 }, { notes: '盤'.repeat(2000) }),
				match: null,
			}),
		)

		const parts = splitImport(records)

		expect(parts.flat()).toEqual(records)

		expect(parts).toHaveLength(4)

		for (const part of parts) {
			expect(new Blob([JSON.stringify({ records: part })]).size).toBeLessThan(256_000)
		}
	})

	it('sends nothing for no record', () => {
		expect(splitImport([])).toEqual([])
	})
})
