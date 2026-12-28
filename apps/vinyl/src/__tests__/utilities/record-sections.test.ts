import { afterEach, expect, it, vi } from 'vitest'
import type { VinylRecord } from '../../types'
import { RECORD_SECTIONS } from '../../utilities/record-sections'
import type { SortKey } from '../../utilities/record-sort'
import { makeRecord } from '../fixtures'

afterEach(() => {
	vi.unstubAllEnvs()
})

it.each<[SortKey, Partial<VinylRecord>, string]>([
	['added', { createdAt: '2026-12-15T12:00:00.000Z' }, 'December 2026'],
	['year', { year: 1959 }, '1950s'],
	['year', { year: undefined, releasedOn: '2012-11-12' }, '2010s'],
	['year', { year: undefined, releasedOn: undefined }, 'No year'],
	['rating', { rating: 4.5 }, '4.5 stars'],
	['rating', { rating: 1 }, '1 star'],
	['rating', { rating: 0 }, 'Not rated'],
	['format', { format: '7-inch' }, '7-inch'],
	['format', { format: 'other' }, 'Other'],
	['format', { format: undefined }, 'Other'],
	['condition', { mediaCondition: 'NM' }, 'Near mint'],
	['condition', { mediaCondition: undefined }, 'Not graded'],
])('puts the sort %s of %o under %s', (by, change, text) => {
	expect(RECORD_SECTIONS[by]?.(makeRecord(change))).toBe(text)
})

it('has subtitles for five sorts only', () => {
	expect(Object.keys(RECORD_SECTIONS).sort()).toEqual([
		'added',
		'condition',
		'format',
		'rating',
		'year',
	])
})

it('has the same month in each zone, so that hydration moves no record', () => {
	vi.stubEnv('TZ', 'America/Los_Angeles')

	expect(RECORD_SECTIONS.added?.(makeRecord({ createdAt: '2026-12-01T03:00:00.000Z' }))).toBe(
		'December 2026',
	)
})
