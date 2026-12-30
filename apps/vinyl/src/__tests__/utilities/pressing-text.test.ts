import { formatDateText } from 'ui/server'
import { describe, expect, it } from 'vitest'
import {
	countryName,
	formatDiscs,
	formatGenres,
	formatLength,
	longestLength,
	pressingLines,
	releaseDateFormat,
	sortPressings,
	splitColor,
} from '../../utilities/pressing-text'
import { makePressing } from '../fixtures'

describe('countryName', () => {
	it.each([
		['US', 'United States'],
		['UK', 'United Kingdom'],
		['Europe', 'Europe'],
		[undefined, undefined],
	])('of %s is %s', (code, name) => {
		expect(countryName(code)).toBe(name)
	})
})

describe('splitColor', () => {
	it.each([
		['Red', { name: 'Red' }],
		[
			'Blue Lagoon (Transparent Light Blue With Transparent Dark Blue Marble)',
			{ name: 'Blue Lagoon', detail: 'Transparent Light Blue With Transparent Dark Blue Marble' },
		],
		['Red (Inferno), 180g', { name: 'Red, 180g', detail: 'Inferno' }],
		['Red (Side A), Blue (Side B)', { name: 'Red, Blue', detail: 'Side A, Side B' }],
		['Red, (Inferno), 180g', { name: 'Red, 180g', detail: 'Inferno' }],
		['Red; (Inferno); 180g', { name: 'Red; 180g', detail: 'Inferno' }],
		['Red, (Inferno)', { name: 'Red', detail: 'Inferno' }],
		['(Inferno), Red', { name: 'Red', detail: 'Inferno' }],
		['Red (Inferno) Marble', { name: 'Red Marble', detail: 'Inferno' }],
		['Red, (Inferno) (Side A), 180g', { name: 'Red, 180g', detail: 'Inferno, Side A' }],
		['Red (Inferno),', { name: 'Red', detail: 'Inferno' }],
		['Turquoise Marble [Tidal Wave]', { name: 'Turquoise Marble', detail: 'Tidal Wave' }],
		['Red [Side A], Blue (Side B)', { name: 'Red, Blue', detail: 'Side A, Side B' }],
		['[Clear Red]', { name: '[Clear Red]' }],
		['Red [Clear (Light)]', { name: 'Red [Clear (Light)]' }],
		['Red [Clear)', { name: 'Red [Clear)' }],
		['Red ()', { name: 'Red' }],
		['(Clear Red)', { name: '(Clear Red)' }],
		['Red (Clear (Light))', { name: 'Red (Clear (Light))' }],
		['Red (Clear', { name: 'Red (Clear' }],
	])('of %s', (color, parts) => {
		expect(splitColor(color)).toEqual(parts)
	})
})

describe('pressingLines', () => {
	it('starts with the note, which tells the pressing apart', () => {
		expect(pressingLines(makePressing())).toEqual([
			'United pressing',
			'United States, 2008',
			'TBD Records TBD0001',
		])
	})

	it.each([
		[{ id: 'xl', country: 'UK', releasedOn: '2007', label: 'XL' }, ['United Kingdom, 2007', 'XL']],
		[{ id: 'xl', country: 'UK' }, ['United Kingdom']],
		[{ id: 'xl', catalogNumber: 'XLLP324' }, ['XLLP324']],
		[{ id: 'xl' }, ['Unknown pressing']],
	])('leaves out what the catalog does not know of %j', (pressing, lines) => {
		expect(pressingLines(pressing)).toEqual(lines)
	})
})

it.each([
	['2008-01-01', 'Jan 1, 2008'],
	['2008-12', 'Dec 2008'],
	['2008', '2008'],
])('gives the format of %s, as in %s', (day, text) => {
	expect(formatDateText(day, releaseDateFormat(day))?.text).toBe(text)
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

	expect(formatGenres(['Alternative Rock', 'Art Rock'])).toBe('Alternative Rock, Art Rock')

	expect(formatLength(237)).toBe('3:57')

	expect(formatLength(65)).toBe('1:05')
})

it('finds the longest length of the tracks', () => {
	const makeTrack = (seconds?: number) => ({ position: '1', title: 'Song', seconds })

	expect(longestLength([makeTrack(237), makeTrack(), makeTrack(998), makeTrack(65)])).toBe('16:38')

	expect(longestLength([makeTrack(), makeTrack()])).toBeUndefined()
})
