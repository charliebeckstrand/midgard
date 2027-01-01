import { afterEach, expect, it, vi } from 'vitest'
import type { VinylRecord } from '../../types'
import { RECORD_SECTIONS } from '../../utilities/record-sections'
import type { SortKey } from '../../utilities/record-sort'
import { makeRecord } from '../fixtures'

afterEach(() => {
	vi.unstubAllEnvs()
})

it.each<[SortKey, Partial<VinylRecord>, string]>([
	['added', { createdAt: '2026-12-15T12:00:00.000Z' }, '2026'],
	['added', { createdAt: '2023-12-31T23:30:00-01:00' }, '2024'],
	['added', { createdAt: 'invalid' }, ''],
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

it('has subtitles for five sorts only', () => {
	expect(Object.keys(RECORD_SECTIONS).sort()).toEqual([
		'added',
		'condition',
		'format',
		'rating',
		'year',
	])
})

it('has the same year in each zone, so that hydration moves no record', () => {
	vi.stubEnv('TZ', 'America/Los_Angeles')

	expect(RECORD_SECTIONS.added?.(makeRecord({ createdAt: '2027-01-01T03:00:00.000Z' }))).toBe(
		'2027',
	)
})
