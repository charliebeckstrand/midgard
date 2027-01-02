import { expect, it } from 'vitest'
import type { VinylRecord } from '../../types'
import type { RecordSort } from '../../utilities/record-sort'
import { pressingYear, recordYear, sortRecords } from '../../utilities/record-sort'
import { makeRecord } from '../fixtures'

const early = makeRecord({
	id: 'early',
	createdAt: '2026-01-01T00:00:00.000Z',
	title: 'Abbey Road',
	artist: 'The Beatles',
	releasedOn: '1969-09-26',
	label: 'Apple',
	catalogNumber: 'PCS 7088',
	format: '12-inch',
	mediaCondition: 'VG',
	rating: 4,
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
	rating: 2,
})

/** A record that has nothing but what each record has. */
const bare = makeRecord({
	id: 'bare',
	createdAt: '2026-02-01T00:00:00.000Z',
	title: 'Zuma',
	artist: 'Neil Young',
	releasedOn: undefined,
	label: undefined,
	catalogNumber: undefined,
	format: undefined,
	mediaCondition: undefined,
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
	['rating', ['late', 'early', 'bare'], ['early', 'late', 'bare']],
])('sorts by %s in each direction, and puts a record with none last', (by, up, down) => {
	const records = [bare, late, early]

	expect(ids(sortRecords(records, { by, direction: 'asc' }))).toEqual(up)

	expect(ids(sortRecords(records, { by, direction: 'desc' }))).toEqual(down)
})

it('puts equal records in the order of the artist, and then of the title', () => {
	const kid = makeRecord({ id: 'kid', title: 'Kid A', releasedOn: '2000' })

	const amnesiac = makeRecord({ id: 'amnesiac', title: 'Amnesiac', releasedOn: '2000' })

	const air = makeRecord({ id: 'air', title: 'Moon Safari', artist: 'Air', releasedOn: '2000' })

	expect(ids(sortRecords([kid, amnesiac, air], { by: 'year', direction: 'desc' }))).toEqual([
		'air',
		'amnesiac',
		'kid',
	])
})

it('orders additions by millisecond and breaks ties by artist and title in both directions', () => {
	const createdAt = '2026-12-31T23:59:59.009Z'

	const records = [
		makeRecord({ id: 'kid', createdAt, title: 'Kid A' }),
		makeRecord({ id: 'later', createdAt: '2026-12-31T23:59:59.010Z', artist: 'Air' }),
		makeRecord({ id: 'air', createdAt, artist: 'Air' }),
		makeRecord({ id: 'amnesiac', createdAt, title: 'Amnesiac' }),
	]

	const tied = ['air', 'amnesiac', 'kid']

	expect(ids(sortRecords(records, { by: 'added', direction: 'asc' }))).toEqual([...tied, 'later'])

	expect(ids(sortRecords(records, { by: 'added', direction: 'desc' }))).toEqual(['later', ...tied])
})

it('reads the year of a day', () => {
	expect(recordYear(early)).toBe(1969)

	expect(recordYear(late)).toBe(1998)

	expect(recordYear(bare)).toBeUndefined()
})

it.each<[string, VinylRecord['albumYear'], number]>([
	['the album', 1969, 1969],
	['the pressing, for an album with none', null, 2019],
	['the pressing, until the server reads the album', undefined, 2019],
])('has the year of %s', (_, albumYear, year) => {
	const record = makeRecord({ releasedOn: '2019', albumYear })

	expect(recordYear(record)).toBe(year)

	expect(pressingYear(record)).toBe(2019)
})
