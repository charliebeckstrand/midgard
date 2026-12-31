import { toIsoDay } from 'ui/core'
import { describe, expect, it } from 'vitest'
import { filterParams, presets, readFilter } from '../components/level-view/filters'

describe('election date filters', () => {
	it('uses full calendar periods across the end of the year', () => {
		const now = new Date(2027, 0, 1, 15)
		expect(
			presets.map(({ label, resolve }) => {
				const { from, to } = resolve(now)
				return [label, toIsoDay(from), toIsoDay(to)]
			}),
		).toEqual([
			['This week', '2026-12-27', '2027-01-02'],
			['This month', '2027-01-01', '2027-01-31'],
			['Last month', '2026-12-01', '2026-12-31'],
			['This year', '2027-01-01', '2027-12-31'],
			['Last year', '2026-01-01', '2026-12-31'],
		])
	})

	it('keeps a single day compact and reads old year links', () => {
		const params = (query: string) => filterParams(readFilter(new URLSearchParams(query)))
		expect(params('date=2024-02-29&through=2024-02-29')).toMatchObject({
			date: '2024-02-29',
			through: null,
		})

		expect(params('year=2024')).toMatchObject({ date: '2024-01-01', through: '2024-12-31' })

		expect(params('date=2026-02-30&country=us')).toMatchObject({ date: null, country: 'us' })

		expect(params('date=2026-11-03&through=2026-10-04').date).toBeNull()
	})
})
