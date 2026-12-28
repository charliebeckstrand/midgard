import { describe, expect, it } from 'vitest'
import type { VinylRecord } from '../../types'
import { readCollectionFile } from '../../utilities/collection-file'
import { exportColumns } from '../../utilities/export-columns'
import { importDraft } from '../../utilities/import-records'
import { FOLDERS, makeRecord } from '../fixtures'

/** Writes rows as a CSV file. */
function writeCsv(rows: readonly (readonly unknown[])[]): string {
	return rows
		.map((row) => row.map((field) => `"${String(field ?? '').replaceAll('"', '""')}"`).join(','))
		.join('\r\n')
}

/** A row of a Discogs collection, by its titles. */
const RUMOURS = {
	'Catalog#': 'BSK 3010, BSK 3010',
	Artist: 'Fleetwood Mac',
	Title: 'Rumours',
	Label: 'Warner Bros. Records, Warner Bros. Records',
	Format: 'LP, Album, Jac',
	Rating: '4',
	Released: '1977',
	release_id: '1234',
	CollectionFolder: 'Living room',
	'Date Added': '2021-03-14 08:12:45',
	'Collection Media Condition': 'Near Mint (NM or M-)',
	'Collection Sleeve Condition': 'Very Good Plus (VG+)',
	'Collection Notes': 'A gift',
}

/** Reads a Discogs collection of one record, with the fields that a case needs. */
function readRow(row: Record<string, string> = {}) {
	const fields = { ...RUMOURS, ...row }

	return readCollectionFile(writeCsv([Object.keys(fields), Object.values(fields)]))
}

describe('a Discogs collection', () => {
	it('gives each field that the two have', () => {
		expect(readRow()).toEqual({
			records: [
				{
					own: {
						rating: 4,
						mediaCondition: 'NM',
						sleeveCondition: 'VG+',
						notes: 'A gift',
						createdAt: '2021-03-14T08:12:45.000Z',
					},
					catalog: {
						title: 'Rumours',
						discogsId: 1234,
						artist: 'Fleetwood Mac',
						label: 'Warner Bros. Records',
						catalogNumber: 'BSK 3010',
						releasedOn: '1977',
						format: '12-inch',
						discs: 1,
					},
					folder: 'Living room',
				},
			],
			others: 0,
		})
	})

	it.each([
		['2xLP, Album, RE', '12-inch', 2],
		['7", Single', '7-inch', 1],
		['2x10", EP', '10-inch', 2],
		['6"', 'other', 1],
		['Vinyl', undefined, 1],
		['LP, Album + CD, Album', '12-inch', 1],
		['LP, 10", Album', '10-inch', 1],
		['Lathe, 8"', 'other', 1],
		['Flexi, 7"', '7-inch', 1],
		['Box, Comp + 2xLP + 7"', '12-inch', 3],
	])('reads the size and the discs of %j', (format, size, discs) => {
		expect(readRow({ Format: format })?.records[0]?.catalog).toMatchObject({ format: size, discs })
	})

	it.each(['CD, Album', 'Laserdisc, 12", NTSC', 'Shellac, 10"'])(
		'counts a record that is not on vinyl, and leaves it out: %j',
		(format) => {
			expect(readRow({ Format: format })).toEqual({ records: [], others: 1 })
		},
	)

	it.each([
		['Television (2)', 'Television'],
		['Prince And The Revolution*', 'Prince And The Revolution'],
		['Various', 'Various Artists'],
	])('names the artist %j as MusicBrainz does', (artist, name) => {
		expect(readRow({ Artist: artist })?.records[0]?.catalog.artist).toBe(name)
	})

	it('takes no folder for the records that the user put in none', () => {
		expect(readRow({ CollectionFolder: 'Uncategorized' })?.records[0]).not.toHaveProperty(
			'folder',
			expect.anything(),
		)
	})

	it('adds a line to the notes for each field that the user added', () => {
		const row = { 'Collection Shelf': 'B2', 'Collection Store': '' }

		expect(readRow(row)?.records[0]?.own.notes).toBe('A gift\nShelf: B2')
	})

	it('cuts the notes and the name of a folder at the limits of Mimir', () => {
		const [record] =
			readRow({
				'Collection Notes': 'a'.repeat(1995),
				'Collection Shelf': 'B2',
				CollectionFolder: `${'b'.repeat(99)} ${'c'.repeat(20)}`,
			})?.records ?? []

		expect(record?.own.notes).toBe(`${'a'.repeat(1995)}\nShel`)

		expect(record?.folder).toBe('b'.repeat(99))
	})

	it('leaves out an emoji that a limit cuts in two', () => {
		const [record] =
			readRow({
				Title: `${'a'.repeat(1999)}😀`,
				'Collection Notes': `${'b'.repeat(1998)}😀`,
				'Collection Shelf': 'B2',
				CollectionFolder: `${'c'.repeat(99)}😀`,
			})?.records ?? []

		expect(record?.catalog.title).toBe('a'.repeat(1999))

		// The emoji that fits stays.
		expect(record?.own.notes).toBe(`${'b'.repeat(1998)}😀`)

		expect(record?.folder).toBe('c'.repeat(99))
	})

	it('leaves out a field that Mimir does not take', () => {
		const [record] =
			readRow({
				Released: 'Unknown',
				Rating: '',
				release_id: '0',
				'Date Added': 'soon',
				'Collection Media Condition': 'Not Graded',
			})?.records ?? []

		expect(record?.own).toMatchObject({
			rating: 0,
			createdAt: undefined,
			mediaCondition: undefined,
		})

		expect(record?.catalog).toMatchObject({ releasedOn: undefined, discogsId: undefined })
	})

	it('leaves out a row with no title', () => {
		expect(readRow({ Title: '' })).toEqual({ records: [], others: 0 })
	})
})

describe('a file of this app', () => {
	/** Writes records as the export does. */
	function exportFile(records: readonly VinylRecord[]) {
		const columns = exportColumns(FOLDERS)

		return writeCsv([
			columns.map(({ title }) => title),
			...records.map((record) => columns.map(({ value }) => value?.(record))),
		])
	}

	it('gives back each field that the user wrote', () => {
		const record = makeRecord({
			artists: undefined,
			releaseGroupId: undefined,
			tracks: [],
			year: 2007,
			releasedOn: '2008-01-01',
			label: 'TBD Records',
			catalogNumber: 'TBD0001',
			barcode: '0880882162313',
			format: '12-inch',
			discs: 2,
			color: 'Red marble',
			pressing: 'Record Store Day',
			genres: ['alternative rock', 'art rock'],
			folderId: 'office',
			mediaCondition: 'NM',
			sleeveCondition: 'VG+',
			purchasedOn: '2026-12-24',
			price: { amount: 18.5, currency: 'CAD' },
			store: 'Zia',
			rating: 4.5,
			notes: 'A "gift",\nwith a line',
			releaseId: 'cd061329-348f-46f7-b6c1-7460a88e5edb',
			discogsId: 1234,
		})

		const [read] = readCollectionFile(exportFile([record]))?.records ?? []

		expect(read?.folder).toBe('Office')

		const { id: _id, folderId: _folderId, ...fields } = record

		expect(read && importDraft({ record: read, match: null })).toEqual(
			JSON.parse(JSON.stringify(fields)),
		)
	})

	it('takes the genres that Mimir does', () => {
		const genres = Array.from({ length: 31 }, (_, index) => `genre ${index}`)

		const [read] = readCollectionFile(exportFile([makeRecord({ genres })]))?.records ?? []

		expect(read?.own.genres).toEqual(genres.slice(0, 30))
	})

	it('reads a text that a spreadsheet would take for a formula', () => {
		const file = writeCsv([
			['Title', 'Artist', 'MusicBrainz release'],
			["'=", 'Ed Sheeran', ''],
			["'74 Jailbreak", 'AC/DC', ''],
		])

		expect(readCollectionFile(file)?.records.map(({ own }) => own.title)).toEqual([
			'=',
			"'74 Jailbreak",
		])
	})
})

it.each([
	['a text that is not CSV', 'Title,"Artist'],
	['an empty file', ''],
	['another CSV file', 'Name,Phone\nSam,1'],
	['a Discogs file with no folder, such as the wants', 'Title,Artist,release_id\nBlue,Joni,1'],
])('refuses %s', (_, text) => {
	expect(readCollectionFile(text)).toBeUndefined()
})
