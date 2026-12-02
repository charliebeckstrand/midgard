// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { localWallDate, utcWallDate } from '../../utilities/wall-date'

describe('localWallDate', () => {
	const fields = (date: Date) => [
		date.getFullYear(),
		date.getMonth(),
		date.getDate(),
		date.getHours(),
		date.getMinutes(),
		date.getSeconds(),
		date.getMilliseconds(),
	]

	it('gives the local date and time of the fields, with the month from 1', () => {
		const date = localWallDate({ year: 2026, month: 11, day: 3, hour: 9, minute: 30, second: 5 })

		expect(fields(date)).toEqual([2026, 10, 3, 9, 30, 5, 0])

		expect(fields(localWallDate({ year: 2026, month: 1, day: 9 }))).toEqual([
			2026, 0, 9, 0, 0, 0, 0,
		])
	})

	it('reads a year from 0 to 99 as that year, not as a year in the 1900s', () => {
		for (const year of [0, 1, 42, 99]) {
			const date = localWallDate({ year, month: 6, day: 15, hour: 12, millisecond: 250 })

			expect(fields(date)).toEqual([year, 5, 15, 12, 0, 0, 250])
		}
	})

	it('counts a BC year back from 1 BC, which is the year 0', () => {
		expect(localWallDate({ era: 'BC', year: 1, month: 1, day: 1 }).getFullYear()).toBe(0)

		expect(localWallDate({ era: 'BC', year: 5, month: 1, day: 1 }).getFullYear()).toBe(-4)
	})
})

describe('utcWallDate', () => {
	it('gives the UTC date and time of the fields, with the month from 1', () => {
		const date = utcWallDate({ year: 2026, month: 11, day: 3, hour: 9, minute: 30, second: 5 })

		expect(date.toISOString()).toBe('2026-11-03T09:30:05.000Z')
	})

	it('reads a year from 0 to 99 as that year, not as a year in the 1900s', () => {
		for (const year of [0, 1, 42, 99]) {
			expect(utcWallDate({ year, month: 6, day: 15 }).getUTCFullYear()).toBe(year)
		}
	})

	it('counts a BC year back from 1 BC, which is the year 0', () => {
		expect(utcWallDate({ era: 'BC', year: 5, month: 1, day: 1 }).getUTCFullYear()).toBe(-4)
	})

	it('rolls day 0 over to the last day of the month before', () => {
		expect(utcWallDate({ year: 2024, month: 3, day: 0 }).toISOString()).toBe(
			'2024-02-29T00:00:00.000Z',
		)
	})
})
