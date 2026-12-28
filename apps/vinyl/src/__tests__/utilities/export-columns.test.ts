import { expect, it } from 'vitest'
import { exportColumns } from '../../utilities/export-columns'
import { FOLDERS, makeRecord } from '../fixtures'

/** The title of each column, and its value for a record. */
const row = (record: Parameters<typeof makeRecord>[0]) =>
	exportColumns(FOLDERS).map(({ title, value }) => [title, value?.(makeRecord(record))])

it('gives each field of a record, with the names that the app shows', () => {
	expect(
		row({
			year: 2007,
			releasedOn: '2008-01-01',
			country: 'XE',
			label: 'TBD Records',
			catalogNumber: 'TBD0001',
			barcode: '0880882162313',
			format: 'other',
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
			notes: 'A gift.',
			discogsId: 1234,
		}),
	).toEqual([
		['Title', 'In Rainbows'],
		['Artist', 'Radiohead'],
		['Year', 2007],
		['Released', '2008-01-01'],
		['Country', 'Europe'],
		['Label', 'TBD Records'],
		['Number', 'TBD0001'],
		['Barcode', '0880882162313'],
		['Format', 'Other'],
		['Discs', 2],
		['Color', 'Red marble'],
		['Note', 'Record Store Day'],
		['Genres', 'Alternative rock, art rock'],
		['Folder', 'Office'],
		['Record condition', 'Near mint'],
		['Sleeve condition', 'Very good plus'],
		['Purchased', '2026-12-24'],
		['Price', 18.5],
		['Currency', 'CAD'],
		['Store', 'Zia'],
		['Rating', 4.5],
		['Your notes', 'A gift.'],
		['Date added', '2026-12-27T20:00:00.000Z'],
		['MusicBrainz release', 'united'],
		['Discogs release', 1234],
	])
})

it('leaves a field with no value empty, and a rating of 0', () => {
	const filled = row({ genres: [], releaseId: undefined }).filter(([, value]) => value)

	expect(filled.map(([title]) => title)).toEqual(['Title', 'Artist', 'Date added'])
})
