import { describe, expect, it } from 'vitest'
import {
	countryName,
	formatDiscs,
	formatGenres,
	formatLength,
	pressingDetail,
	pressingSummary,
	pressingTitle,
	sortPressings,
} from '../../utilities/pressing-text'
import { makePressing } from '../fixtures'

describe('countryName', () => {
	it.each([
		['US', 'United States'],
		['XE', 'Europe'],
		['XW', 'Worldwide'],
		['SU', 'Soviet Union'],
		['ZZZ', undefined],
		['QQ', undefined],
		[undefined, undefined],
	])('of %s is %s', (code, name) => {
		expect(countryName(code)).toBe(name)
	})
})

describe('the text of a pressing', () => {
	it('gives the year and the country, then the label, the number, and the note', () => {
		const pressing = makePressing()

		expect(pressingTitle(pressing)).toBe('2008 · United States')

		expect(pressingDetail(pressing)).toBe('TBD Records TBD0001 · United pressing')

		expect(pressingSummary(pressing)).toBe('2008 · United States · TBD Records')
	})

	it('leaves out what the catalog does not know', () => {
		const pressing = { id: 'united' }

		expect(pressingTitle(pressing)).toBe('Undated')

		expect(pressingDetail(pressing)).toBe('')

		expect(pressingSummary(pressing)).toBe('Undated')
	})
})

it('sorts the pressings by the country of the reader, then by date, with the undated ones last', () => {
	const pressings = [
		makePressing({ id: 'undated', country: 'GB', releasedOn: undefined }),
		makePressing({ id: 'gb', country: 'GB', releasedOn: '2007' }),
		makePressing({ id: 'us-late', releasedOn: '2016' }),
		makePressing({ id: 'us', releasedOn: '2008-01-01' }),
	]

	const ids = (country?: string) => sortPressings(pressings, country).map(({ id }) => id)

	expect(ids('US')).toEqual(['us', 'us-late', 'gb', 'undated'])

	expect(ids('FR')).toEqual(['gb', 'us', 'us-late', 'undated'])
})

it('formats the discs, the genres, and the length of a track', () => {
	expect(formatDiscs('12-inch')).toBe('12-inch')

	expect(formatDiscs('12-inch', 2)).toBe('2 × 12-inch')

	expect(formatDiscs(undefined, 2)).toBeUndefined()

	expect(formatGenres(['alternative rock', 'art rock'])).toBe('Alternative rock, art rock')

	expect(formatLength(237)).toBe('3:57')

	expect(formatLength(65)).toBe('1:05')
})
