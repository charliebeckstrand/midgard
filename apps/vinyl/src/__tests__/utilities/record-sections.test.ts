import { expect, it } from 'vitest'
import type { VinylRecord } from '../../types'
import { RECORD_SECTIONS } from '../../utilities/record-sections'
import type { SortKey } from '../../utilities/record-sort'
import { makeRecord } from '../fixtures'

it.each<[SortKey, Partial<VinylRecord>, string]>([
	['year', { releasedOn: '2012-11-12' }, '2010s'],
	['year', { releasedOn: undefined }, 'No year'],
	['rating', { rating: 4 }, '4 stars'],
	['rating', { rating: 1 }, '1 star'],
	['rating', { rating: 0 }, 'Not rated'],
	['format', { format: '7-inch' }, '7-inch'],
	['format', { format: undefined }, 'Other'],
	['condition', { mediaCondition: 'NM' }, 'Near mint'],
	['condition', { mediaCondition: undefined }, 'Not graded'],
])('puts the sort %s of %o under %s', (by, change, text) => {
	expect(RECORD_SECTIONS[by]?.(makeRecord(change))).toBe(text)
})

it('has subtitles for four sorts only', () => {
	expect(Object.keys(RECORD_SECTIONS).sort()).toEqual(['condition', 'format', 'rating', 'year'])
})
