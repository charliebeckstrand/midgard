import { describe, expect, it } from 'vitest'
import type { VinylRecord } from '../../types'
import type { RecordFilter } from '../../utilities/record-filter'
import {
	FILTERS,
	filterRecords,
	hasPicks,
	listPicks,
	readFilter,
} from '../../utilities/record-filter'
import { makeRecord } from '../fixtures'

const rumours = makeRecord({
	id: 'rumours',
	year: 1977,
	genres: ['rock', 'pop'],
	format: '12-inch',
	mediaCondition: 'NM',
	rating: 5,
})

const blues = makeRecord({
	id: 'blues',
	year: 1965,
	genres: ['jazz'],
	format: '7-inch',
	mediaCondition: 'VG',
	rating: 4.5,
})

/** A record with no facts but its title and its artist. */
const demo = makeRecord({ id: 'demo', genres: [], rating: 0 })

const records = [rumours, blues, demo]

const match = (filter: RecordFilter, from: VinylRecord[] = records) =>
	filterRecords(from, filter).map(({ id }) => id)

describe('filterRecords', () => {
	it.for<{ name: string; filter: RecordFilter; ids: string[] }>([
		{ name: 'no filter', filter: {}, ids: ['rumours', 'blues', 'demo'] },
		{ name: 'a decade', filter: { decade: ['1970'] }, ids: ['rumours'] },
		{ name: 'two decades', filter: { decade: ['1960', '1970'] }, ids: ['rumours', 'blues'] },
		{ name: 'one of the genres of a record', filter: { genre: ['pop'] }, ids: ['rumours'] },
		{ name: 'a format', filter: { format: ['7-inch'] }, ids: ['blues'] },
		{ name: 'a condition', filter: { condition: ['NM'] }, ids: ['rumours'] },
		{ name: 'five stars', filter: { rating: ['5'] }, ids: ['rumours'] },
		{ name: 'four stars and up', filter: { rating: ['4'] }, ids: ['rumours', 'blues'] },
		{ name: 'no rating', filter: { rating: ['0'] }, ids: ['demo'] },
		{ name: 'each key at once', filter: { decade: ['1960'], genre: ['rock'] }, ids: [] },
		{ name: 'a key with no pick', filter: { genre: [] }, ids: ['rumours', 'blues', 'demo'] },
	])('keeps the records that match $name', ({ filter, ids }) => {
		expect(match(filter)).toEqual(ids)
	})

	it('takes the decade of the pressing when the album has no year', () => {
		const pressing = makeRecord({ id: 'pressing', releasedOn: '1969-09-26' })

		expect(match({ decade: ['1960'] }, [pressing])).toEqual(['pressing'])
	})
})

describe('listPicks', () => {
	it('gives the picks of the records, each once and in order', () => {
		const later = makeRecord({ id: 'later', year: 1971, genres: ['jazz'], format: '10-inch' })

		const all = [...records, later]

		expect(listPicks('decade', all, {})).toEqual(['1970', '1960'])

		expect(listPicks('genre', all, {})).toEqual(['jazz', 'pop', 'rock'])

		expect(listPicks('format', all, {})).toEqual(['12-inch', '10-inch', '7-inch'])

		expect(listPicks('condition', all, {})).toEqual(['NM', 'VG'])

		expect(listPicks('rating', all, {})).toEqual(['5', '4', '3', '0'])
	})

	it('keeps a pick of the filter that no record matches', () => {
		expect(listPicks('decade', records, { decade: ['1950'] })).toEqual(['1970', '1960', '1950'])
	})
})

it('has a pick only while a key holds one', () => {
	expect(hasPicks({ genre: ['jazz'] })).toBe(true)

	expect(hasPicks({ genre: [], decade: undefined })).toBe(false)

	expect(hasPicks({})).toBe(false)
})

it('reads the filter of an address, and leaves out a word that is no pick', () => {
	const params = new URLSearchParams(
		'artist=radiohead&decade=1970&decade=soon&genre=jazz&genre=hip+hop&format=8-track&condition=VG%2B&rating=2',
	)

	expect(readFilter(params)).toEqual({
		decade: ['1970'],
		genre: ['jazz', 'hip hop'],
		condition: ['VG+'],
	})
})

it('names a pick', () => {
	expect(FILTERS.decade.toText('1970')).toBe('1970s')

	expect(FILTERS.genre.toText('hip hop')).toBe('Hip hop')

	expect(FILTERS.condition.toText('VG+')).toBe('Very good plus')

	expect(FILTERS.rating.toText('4')).toBe('4 stars and up')
})
