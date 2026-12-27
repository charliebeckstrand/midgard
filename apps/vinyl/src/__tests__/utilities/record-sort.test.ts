import { expect, it } from 'vitest'
import type { VinylRecord } from '../../types'
import type { RecordSort } from '../../utilities/record-sort'
import { recordYear, sortRecords } from '../../utilities/record-sort'
import { makeRecord } from '../fixtures'

const early = makeRecord({
	id: 'early',
	createdAt: '2026-01-01T00:00:00.000Z',
	title: 'Abbey Road',
	artist: 'The Beatles',
	artistSort: 'Beatles, The',
	year: 1969,
	releasedOn: '2012-11-12',
	label: 'Apple',
	catalogNumber: 'PCS 7088',
	format: '12-inch',
	mediaCondition: 'VG',
	price: { amount: 9, currency: 'USD' },
	rating: 4.5,
})

const late = makeRecord({
	id: 'late',
	createdAt: '2026-03-01T00:00:00.000Z',
	title: 'élan',
	artist: 'Air',
	releasedOn: '1998-01',
	label: 'virgin',
	catalogNumber: 'PCS 899',
	format: '7-inch',
	mediaCondition: 'NM',
	price: { amount: 30, currency: 'EUR' },
	rating: 2,
})

/** A record that has nothing but what each record has. */
const bare = makeRecord({
	id: 'bare',
	createdAt: '2026-02-01T00:00:00.000Z',
	title: 'Zuma',
	artist: 'Neil Young',
	artistSort: undefined,
	year: undefined,
	releasedOn: undefined,
	label: undefined,
	catalogNumber: undefined,
	format: 'other',
	mediaCondition: undefined,
	price: undefined,
	rating: 0,
})

const ids = (records: VinylRecord[]) => records.map(({ id }) => id)

it.each<[RecordSort['by'], string[], string[]]>([
	['added', ['early', 'bare', 'late'], ['late', 'bare', 'early']],
	['title', ['early', 'late', 'bare'], ['bare', 'late', 'early']],
	['artist', ['late', 'early', 'bare'], ['bare', 'early', 'late']],
	['year', ['early', 'late', 'bare'], ['late', 'early', 'bare']],
	['label', ['early', 'late', 'bare'], ['late', 'early', 'bare']],
	['number', ['late', 'early', 'bare'], ['early', 'late', 'bare']],
	['format', ['late', 'early', 'bare'], ['early', 'late', 'bare']],
	['condition', ['early', 'late', 'bare'], ['late', 'early', 'bare']],
	['paid', ['early', 'late', 'bare'], ['late', 'early', 'bare']],
	['rating', ['late', 'early', 'bare'], ['early', 'late', 'bare']],
])('sorts by %s in each direction, and puts a record with none last', (by, up, down) => {
	const records = [bare, late, early]

	expect(ids(sortRecords(records, { by, direction: 'asc' }))).toEqual(up)

	expect(ids(sortRecords(records, { by, direction: 'desc' }))).toEqual(down)
})

it('puts equal records in the order of the artist, and then of the title', () => {
	const kid = makeRecord({ id: 'kid', title: 'Kid A', year: 2000 })

	const amnesiac = makeRecord({ id: 'amnesiac', title: 'Amnesiac', year: 2000 })

	const air = makeRecord({ id: 'air', title: 'Moon Safari', artist: 'Air', year: 2000 })

	expect(ids(sortRecords([kid, amnesiac, air], { by: 'year', direction: 'desc' }))).toEqual([
		'air',
		'amnesiac',
		'kid',
	])
})

it('takes the year of the album before that of the pressing', () => {
	expect(recordYear(early)).toBe(1969)

	expect(recordYear(late)).toBe(1998)

	expect(recordYear(bare)).toBeUndefined()
})
