// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { fromIsoDay, localWallDate, toIsoDay } from '../../utilities/iso-day'

describe('toIsoDay', () => {
	it('gives the ISO date of the local day', () => {
		expect(toIsoDay(new Date(2026, 10, 3))).toBe('2026-11-03')

		expect(toIsoDay(new Date(2026, 0, 9, 23, 59))).toBe('2026-01-09')
	})

	it('gives a year below 1000 four digits', () => {
		const day = new Date(0)

		day.setFullYear(42, 0, 1)

		expect(toIsoDay(day)).toBe('0042-01-01')
	})

	it('throws for a year outside 1 to 9999, so that no two days share a key', () => {
		const day = new Date(0)

		day.setFullYear(0, 5, 15)

		expect(() => toIsoDay(day)).toThrow(RangeError)

		day.setFullYear(10000, 0, 1)

		expect(() => toIsoDay(day)).toThrow(RangeError)

		expect(() => toIsoDay(new Date(Number.NaN))).toThrow(RangeError)
	})
})

describe('fromIsoDay', () => {
	it('gives the local midnight of the day', () => {
		const day = fromIsoDay('2026-11-03')

		expect([day.getFullYear(), day.getMonth(), day.getDate(), day.getHours()]).toEqual([
			2026, 10, 3, 0,
		])
	})

	it('reads a year below 100 as that year', () => {
		expect(fromIsoDay('0042-01-01').getFullYear()).toBe(42)
	})

	it('is the inverse of toIsoDay', () => {
		expect(toIsoDay(fromIsoDay('2024-02-29'))).toBe('2024-02-29')
	})

	it('throws on a string that is not an ISO date', () => {
		expect(() => fromIsoDay('11/03/2026')).toThrow()
	})
})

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
