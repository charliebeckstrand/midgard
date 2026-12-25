import { describe, expect, it, vi } from 'vitest'
import { bandScale } from '../../modules/chart/engine/chart-scale'
import {
	dateCategoryFormat,
	parseInstant,
	timeCategory,
	timePlaces,
	timeTicks,
} from '../../modules/chart/engine/chart-time'

/**
 * The partial ISO forms of a date key, in a zone west of UTC. The suite pins
 * UTC, where local midnight and UTC midnight are the same instant. The shift
 * that these cases catch thus needs another zone.
 *
 * A worker thread keeps the zone that it started with, and a write to
 * `process.env.TZ` there has no effect. This suite sits in `boundary/`, which
 * the `integration` project runs on forks. A fork reads a new `TZ` at once.
 */

/** Moves the process to New York for the case. The setup restores the zone after it. */
const inNewYork = vi.defineHelper(() => {
	vi.stubEnv('TZ', 'America/New_York')

	// A case that runs in UTC passes on the defect, so it must fail here.
	expect(new Date(2026, 0, 1).getTimezoneOffset(), 'the zone change took no effect').toBe(300)
})

describe('chart-time partial ISO dates west of UTC', () => {
	it('reads YYYY-MM and YYYY as local midnight on the first day', () => {
		inNewYork()

		// `Date.parse` reads both as UTC midnight, the evening before in New York.
		expect(parseInstant('2026-01')).toBe(new Date(2026, 0, 1).getTime())

		expect(parseInstant('2026')).toBe(new Date(2026, 0, 1).getTime())
	})

	it('labels a YYYY-MM category axis on the first of each month', () => {
		inNewYork()

		const values = ['2026-01', '2026-02', '2026-03']

		const format = dateCategoryFormat(values, 2026, 'en-US')

		expect(values.map((value) => format?.(value))).toEqual(['01/01', '02/01', '03/01'])
	})

	it('reads a YYYY-MM tooltip date in its own month', () => {
		inNewYork()

		expect(timeCategory('en-US', [])('2026-01')).toBe('Jan 1, 2026')
	})
})

describe('chart-time ticks over the spring daylight-saving gap', () => {
	it('keeps one tick for each distinct instant', () => {
		inNewYork()

		// 2026-03-08 02:00 does not exist in New York.
		const start = new Date(2026, 2, 8, 0, 0).getTime()

		const times = Array.from({ length: 7 }, (_, index) => start + index * 3_600_000)

		const ticks =
			timeTicks({
				times,
				band: bandScale({ count: 7, range: [0, 800] }),
				tickTarget: 10,
				axisLength: 800,
				locale: 'en-US',
			}) ?? []

		const keys = ticks.map((tick) => tick.key)

		expect(keys.length).toBeGreaterThan(1)

		expect(new Set(keys).size).toBe(keys.length)
	})
})

describe('chart-time places over a daylight-saving change', () => {
	it('gives the days one length, whatever the zone of the runtime', () => {
		inNewYork()

		// 2026-03-08 has 23 hours in New York.
		const days = ['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10', '2026-03-11']

		expect(timePlaces(days)).toEqual([0, 0.25, 0.5, 0.75, 1])
	})
})
