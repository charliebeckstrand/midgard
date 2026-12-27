// @vitest-environment node
import { resetLocalTimeZone, setLocalTimeZone } from '@internationalized/date'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GUTTER_GAP, TICK_CHAR_WIDTH } from '../../modules/chart/engine/chart-constants'
import { bandScale } from '../../modules/chart/engine/chart-scale'
import {
	dateCategoryFormat,
	parseInstant,
	timeCategory,
	timePlaces,
	timeTicks,
} from '../../modules/chart/engine/chart-time'

/** A band scale placing `count` rows evenly across `[0, length]`. */
function band(count: number, length = 600) {
	return bandScale({ count, range: [0, length] })
}

/** `count` consecutive daily instants (local midnight) from `2026-01-01`, in ms. */
function dailyTimes(count: number): number[] {
	const start = new Date(2026, 0, 1).getTime()

	return Array.from({ length: count }, (_, index) => start + index * 86_400_000)
}

describe('parseInstant', () => {
	it('reads Dates, epoch numbers, and ISO strings', () => {
		const date = new Date(2026, 2, 15, 9, 30)

		expect(parseInstant(date)).toBe(date.getTime())

		expect(parseInstant(1_700_000_000_000)).toBe(1_700_000_000_000)

		expect(parseInstant('2026-03-15T09:30:00Z')).toBe(Date.parse('2026-03-15T09:30:00Z'))
	})

	it('reads a bare YYYY-MM-DD as a local wall-clock day', () => {
		// Local midnight, not the UTC instant, so a daily key lands on its own day
		// regardless of the runtime timezone.
		expect(parseInstant('2026-03-15')).toBe(new Date(2026, 2, 15).getTime())
	})

	it('reads a dotted numeric date day-first, or year-first after a four-digit year', () => {
		// `Date.parse` reads `10.06.2026` month-first, as October 6.
		expect(parseInstant('10.06.2026')).toBe(new Date(2026, 5, 10).getTime())

		expect(parseInstant('13.06.2026')).toBe(new Date(2026, 5, 13).getTime())

		expect(parseInstant('2026.06.10')).toBe(new Date(2026, 5, 10).getTime())

		expect(parseInstant('10.06.26')).toBe(new Date(2026, 5, 10).getTime())

		expect(parseInstant('10.06.2026, 09:30')).toBe(new Date(2026, 5, 10, 9, 30).getTime())
	})

	it('returns null for a month and a day with no year', () => {
		// V8 fills the year with 2001, and Firefox and Safari refuse the string.
		for (const value of ['Jun 10', '10 June', 'June 10th', 'Jun. 10']) {
			expect(parseInstant(value)).toBeNull()
		}

		// A year, alone or after the day, still reads.
		expect(parseInstant('Jun 2026')).toBe(Date.parse('Jun 2026'))

		expect(parseInstant('10 June 2026')).toBe(Date.parse('10 June 2026'))
	})

	it('reads a string padded with whitespace as the same date', () => {
		// `Date.parse` reads ` 10.06.2026` month-first, as October 6.
		expect(parseInstant(' 10.06.2026 ')).toBe(new Date(2026, 5, 10).getTime())

		expect(parseInstant(' 2026-06-10\t')).toBe(new Date(2026, 5, 10).getTime())

		expect(parseInstant(' Jun 10 ')).toBeNull()
	})

	it('returns null for a dotted date outside the calendar', () => {
		expect(parseInstant('10.13.2026')).toBeNull()

		expect(parseInstant('31.06.2026')).toBeNull()
	})

	it('keeps the slash form month-first', () => {
		expect(parseInstant('06/10/2026')).toBe(new Date(2026, 5, 10).getTime())
	})

	it('returns null for unparseable or non-date values', () => {
		expect(parseInstant('not a date')).toBeNull()

		expect(parseInstant(new Date('nope'))).toBeNull()

		expect(parseInstant(Number.NaN)).toBeNull()

		expect(parseInstant(null)).toBeNull()

		expect(parseInstant({})).toBeNull()
	})
})

describe('timeTicks', () => {
	it('needs at least two spanning instants', () => {
		const scale = band(1)

		expect(
			timeTicks({ times: [dailyTimes(1)[0] ?? 0], band: scale, tickTarget: 4, axisLength: 600 }),
		).toBeNull()

		expect(
			timeTicks({ times: [null, null], band: scale, tickTarget: 4, axisLength: 600 }),
		).toBeNull()

		// Two rows on the same instant span nothing.
		const t = dailyTimes(1)[0] ?? 0

		expect(timeTicks({ times: [t, t], band: band(2), tickTarget: 4, axisLength: 600 })).toBeNull()
	})

	it('lines a quarter of daily rows with month-start ticks', () => {
		// 2026-01-01 through 2026-03-31: the interval lands on month boundaries.
		const scale = band(90)

		const ticks = timeTicks({
			times: dailyTimes(90),
			band: scale,
			tickTarget: 4,
			axisLength: 600,
			locale: 'en-US',
		})

		// The tick on 1 January names the year, the coarser unit it starts.
		expect(ticks?.map((tick) => tick.label)).toEqual(['2026', 'Feb', 'Mar'])

		// Each month-start falls on its own daily row, so the tick sits on that band center.
		expect(ticks?.[0]?.at).toBeCloseTo(scale.center(0))

		expect(ticks?.[1]?.at).toBeCloseTo(scale.center(31))

		expect(ticks?.[2]?.at).toBeCloseTo(scale.center(59))
	})

	it('interpolates a boundary that lands between rows', () => {
		// Mid-month samples: the month-start ticks fall between the dated rows.
		const times = [
			new Date(2026, 0, 15).getTime(),
			new Date(2026, 1, 15).getTime(),
			new Date(2026, 2, 15).getTime(),
		]

		const scale = band(3)

		const ticks = timeTicks({ times, band: scale, tickTarget: 4, axisLength: 600, locale: 'en-US' })

		expect(ticks?.map((tick) => tick.label)).toEqual(['Feb', 'Mar'])

		// Feb 1 sits between Jan 15 (row 0) and Feb 15 (row 1), Mar 1 between rows 1 and 2.
		const feb = ticks?.[0]?.at ?? 0
		const mar = ticks?.[1]?.at ?? 0

		expect(feb).toBeGreaterThan(scale.center(0))

		expect(feb).toBeLessThan(scale.center(1))

		expect(mar).toBeGreaterThan(scale.center(1))

		expect(mar).toBeLessThan(scale.center(2))
	})

	it('drops the boundaries that a long gap between two rows crowds into one step', () => {
		// Nine daily rows in January, then 31 December. Apr, Jul, and Oct all fall in
		// the gap, so they interpolate into the one 60px step between rows 8 and 9.
		const times = [
			...Array.from({ length: 9 }, (_, index) => new Date(2026, 0, 1 + index).getTime()),
			new Date(2026, 11, 31).getTime(),
		]

		const ticks =
			timeTicks({ times, band: band(10), tickTarget: 8, axisLength: 600, locale: 'en-US' }) ?? []

		expect(ticks.map((tick) => tick.label)).toEqual(['2026', 'Apr'])

		const slot = 7 * TICK_CHAR_WIDTH + GUTTER_GAP

		for (const [index, tick] of ticks.slice(1).entries()) {
			expect(tick.at - (ticks[index]?.at ?? 0)).toBeGreaterThanOrEqual(slot)
		}
	})

	it('labels multi-year spans with the year and steps to a coarser interval', () => {
		// Four years of month-start rows: the axis reads years, not months.
		const times = Array.from({ length: 48 }, (_, index) =>
			new Date(2024 + Math.floor(index / 12), index % 12, 1).getTime(),
		)

		const ticks = timeTicks({
			times,
			band: band(48),
			tickTarget: 4,
			axisLength: 600,
			locale: 'en-US',
		})

		expect(ticks?.map((tick) => tick.label)).toEqual(['2024', '2025', '2026', '2027'])
	})

	it('names the date on an hourly tick at midnight', () => {
		// Hourly rows from 01:00 on 1 June, over two days. Before, every tick read
		// an hour, so the axis carried no date across midnight.
		const start = new Date(2026, 5, 1, 1).getTime()

		const times = Array.from({ length: 48 }, (_, index) => start + index * 3_600_000)

		const labels = (
			timeTicks({ times, band: band(48), tickTarget: 5, axisLength: 600, locale: 'en-US' }) ?? []
		).map((tick) => tick.label)

		expect(labels).toEqual(['12 PM', 'Jun 2', '12 PM', 'Jun 3'])
	})

	it('names the year on a January month tick, never a two-digit year', () => {
		// Monthly rows from July 2023 to June 2025. Before, a tick read `Jan 24`,
		// which reads as 24 January as well as January 2024.
		const times = Array.from({ length: 24 }, (_, index) => new Date(2023, 6 + index, 1).getTime())

		const labels = (
			timeTicks({ times, band: band(24), tickTarget: 8, axisLength: 800, locale: 'en-US' }) ?? []
		).map((tick) => tick.label)

		expect(labels).toContain('2024')

		expect(labels).toContain('2025')

		expect(labels.every((label) => /^(\d{4}|[A-Z][a-z]{2})$/.test(label))).toBe(true)
	})

	it('draws calendar ticks for rows in newest-first order', () => {
		const times = dailyTimes(30).reverse()

		expect(
			timeTicks({ times, band: band(30), tickTarget: 5, axisLength: 600, locale: 'en-US' }),
		).not.toBeNull()
	})

	it('lands a decade interval on decade years', () => {
		// Yearly rows from 2003 to 2042. A 40-year span at 5 ticks takes the 10-year step.
		const times = Array.from({ length: 40 }, (_, index) => new Date(2003 + index, 0, 1).getTime())

		const labels = (
			timeTicks({ times, band: band(40), tickTarget: 5, axisLength: 600, locale: 'en-US' }) ?? []
		).map((tick) => tick.label)

		expect(labels.length).toBeGreaterThan(0)

		expect(labels.every((label) => Number(label) % 10 === 0)).toBe(true)
	})

	it('steps in minutes when the span crosses no hour', () => {
		// Twelve rows four minutes apart, from 10:01 to 10:45.
		const start = new Date(2026, 5, 1, 10, 1).getTime()

		const times = Array.from({ length: 12 }, (_, index) => start + index * 240_000)

		const ticks =
			timeTicks({ times, band: band(12), tickTarget: 5, axisLength: 600, locale: 'en-US' }) ?? []

		expect(ticks.map((tick) => tick.key)).toEqual([
			new Date(2026, 5, 1, 10, 15).getTime(),
			new Date(2026, 5, 1, 10, 30).getTime(),
			new Date(2026, 5, 1, 10, 45).getTime(),
		])

		expect(ticks[0]?.label).toMatch(/^10:15\sAM$/)
	})

	it('steps in seconds when the span crosses no minute', () => {
		// Twelve rows five seconds apart, from 10:00:01 to 10:00:56.
		const start = new Date(2026, 5, 1, 10, 0, 1).getTime()

		const times = Array.from({ length: 12 }, (_, index) => start + index * 5_000)

		const ticks = timeTicks({
			times,
			band: band(12),
			tickTarget: 5,
			axisLength: 600,
			locale: 'en-US',
		})

		expect(ticks?.map((tick) => tick.label)).toEqual(['00:15', '00:30', '00:45'])
	})

	it('steps in the next finer interval when the span crosses one boundary', () => {
		// Forty days from 2 June cross one month start, and hold a Sunday each week.
		const times = Array.from({ length: 40 }, (_, index) => new Date(2026, 5, 2 + index).getTime())

		const ticks = timeTicks({
			times,
			band: band(40),
			tickTarget: 3,
			axisLength: 600,
			locale: 'en-US',
		})

		expect(ticks?.map((tick) => tick.label)).toEqual([
			'Jun 7',
			'Jun 14',
			'Jun 21',
			'Jun 28',
			'Jul 5',
		])
	})

	it('steps down until an interval gives two ticks', () => {
		// The quarter gives no tick from 1 July 06:00 to 31 August, and the month
		// gives 1 August alone. The week gives a tick each Sunday.
		const start = new Date(2026, 6, 1, 6).getTime()

		const times = Array.from({ length: 247 }, (_, index) => start + index * 21_600_000)

		const ticks = timeTicks({
			times,
			band: band(247, 160),
			tickTarget: 2,
			axisLength: 160,
			locale: 'en-US',
		})

		expect(ticks?.map((tick) => tick.label)).toEqual(['Jul 5', 'Aug 9'])
	})

	it('steps down to seconds, the finest interval', () => {
		// Only 10:00:05 is on a step of five seconds from 10:00:01 to 10:00:06.
		const start = new Date(2026, 5, 1, 10, 0, 1).getTime()

		const ticks = timeTicks({
			times: [start, start + 5_000],
			band: band(2),
			tickTarget: 2,
			axisLength: 600,
			locale: 'en-US',
		})

		expect(ticks?.map((tick) => tick.label)).toEqual(['00:01', '00:03', '00:05'])
	})

	it('returns null when no calendar boundary falls inside the span', () => {
		// Three rows inside one second cross no second boundary.
		const start = new Date(2026, 5, 1, 10, 0, 0, 100).getTime()

		expect(
			timeTicks({
				times: [start, start + 300, start + 600],
				band: band(3),
				tickTarget: 5,
				axisLength: 600,
			}),
		).toBeNull()
	})

	it('steps in centuries across a span of more than a thousand years', () => {
		// A row each century from 1000 to 2500. A 10-year step runs out of ticks at 1990.
		const times = Array.from({ length: 16 }, (_, index) =>
			new Date(1000 + index * 100, 0, 1).getTime(),
		)

		const ticks = timeTicks({
			times,
			band: band(16),
			tickTarget: 5,
			axisLength: 600,
			locale: 'en-US',
		})

		expect(ticks?.map((tick) => tick.label)).toEqual([
			'1000',
			'1200',
			'1400',
			'1600',
			'1800',
			'2000',
			'2200',
			'2400',
		])
	})

	it('never packs more ticks than the axis fits', () => {
		const ticks = timeTicks({
			times: dailyTimes(365),
			band: band(365),
			tickTarget: 12,
			axisLength: 240,
			locale: 'en-US',
		})

		const maxFit = Math.max(1, Math.floor(240 / (7 * TICK_CHAR_WIDTH + GUTTER_GAP)))

		expect(ticks?.length).toBeLessThanOrEqual(maxFit)
	})
})

describe('timeTicks with a library zone that differs from the system zone', () => {
	// The suite pins the system zone to UTC. An app can set the zone of the date
	// library to another zone with `setLocalTimeZone`.
	beforeAll(() => setLocalTimeZone('Asia/Tokyo'))

	afterAll(() => resetLocalTimeZone())

	it('puts each daily tick on a row day and labels it with that day', () => {
		const times = Array.from({ length: 6 }, (_, index) => new Date(2026, 0, 2 + index).getTime())

		const ticks =
			timeTicks({ times, band: band(6, 800), tickTarget: 5, axisLength: 800, locale: 'en-US' }) ??
			[]

		expect(ticks.length).toBeGreaterThan(0)

		for (const tick of ticks) expect(times).toContain(tick.key)

		expect(ticks.map((tick) => tick.label)).toEqual(
			ticks.map((tick) =>
				new Date(tick.key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
			),
		)
	})
})

describe('timeCategory', () => {
	it('formats a row value as a medium locale date', () => {
		const format = timeCategory('en-US', [])

		expect(format('2026-01-05')).toBe('Jan 5, 2026')

		expect(format(new Date(2026, 0, 5))).toBe('Jan 5, 2026')
	})

	it('falls back to the string form of an unparseable value', () => {
		expect(timeCategory('en-US', [])('Q1')).toBe('Q1')
	})

	it('adds the time of day when a row carries one', () => {
		const rows = ['2026-06-01T10:00', '2026-06-01T10:30']

		const format = timeCategory(
			'en-US',
			rows.map((row) => parseInstant(row)),
		)

		expect(rows.map(format)).toEqual(['Jun 1, 2026, 10:00 AM', 'Jun 1, 2026, 10:30 AM'])
	})

	it('adds the seconds when a row carries them', () => {
		expect(
			timeCategory('en-US', [parseInstant('2026-06-01T10:00:15')])('2026-06-01T10:00:15'),
		).toBe('Jun 1, 2026, 10:00:15 AM')
	})

	it('keeps the date alone when every row sits at midnight', () => {
		expect(
			timeCategory(
				'en-US',
				['2026-06-01', '2026-06-02'].map((row) => parseInstant(row)),
			)('2026-06-01'),
		).toBe('Jun 1, 2026')
	})
})

describe('dateCategoryFormat', () => {
	it('keeps the raw labels of month-and-day values with no year', () => {
		expect(dateCategoryFormat(['Jun 10', 'Jun 11', 'Jun 12'], 2026, 'en-US')).toBeNull()

		expect(timeCategory('en-US', [])('Jun 10')).toBe('Jun 10')
	})

	it('labels a single-year span month/day, dropping the reference year', () => {
		const format = dateCategoryFormat(['2026-06-10', '2026-07-04', '2026-12-31'], 2026, 'en-US')

		expect(format).not.toBeNull()

		expect(format?.('2026-06-10')).toBe('06/10')

		expect(format?.('2026-12-31')).toBe('12/31')
	})

	it('keeps the year once any value falls outside the reference year', () => {
		const format = dateCategoryFormat(['2025-12-30', '2026-01-02'], 2026, 'en-US')

		expect(format?.('2025-12-30')).toBe('12/30/2025')

		expect(format?.('2026-01-02')).toBe('01/02/2026')
	})

	it("reads the locale's own field order, not a fixed month-first one", () => {
		const single = dateCategoryFormat(['2026-06-10', '2026-07-04'], 2026, 'de-DE')

		// de-DE writes day-first with a trailing separator; en-GB day-first with a slash.
		expect(single?.('2026-06-10')).toBe('10.06.')

		expect(dateCategoryFormat(['2026-06-10'], 2026, 'en-GB')?.('2026-06-10')).toBe('10/06')

		const crossYear = dateCategoryFormat(['2025-12-30', '2026-01-02'], 2026, 'de-DE')

		expect(crossYear?.('2025-12-30')).toBe('30.12.2025')
	})

	it('reads Dates, not just ISO strings', () => {
		const format = dateCategoryFormat([new Date(2026, 5, 10), new Date(2026, 6, 4)], 2026, 'en-US')

		expect(format?.(new Date(2026, 5, 10))).toBe('06/10')
	})

	it.for<[string, (string | number)[], string?]>([
		[
			'returns null when any value is not a date, so a plain axis keeps its labels',
			['2026-06-10', 'Q3'],
		],
		['returns null when any value is not a date, so a plain axis keeps its labels', []],
		// An axis of NMFC codes rendered as 01-01-95190 ticks (live 2026-07-17).
		[
			'never treats bare numeric strings as dates, because Date.parse reads "95190" as year 95190',
			['95190', '133300', '156600'],
		],
		[
			'never treats bare numeric strings as dates, because Date.parse reads "95190" as year 95190',
			['2026-06-10', '95190'],
		],
		// A bar chart with a numeric `year` key.
		[
			'returns null for numeric categories, so a year axis keeps its labels',
			[2021, 2022, 2023],
			'en-US',
		],
		[
			'returns null for bare years, so a year axis keeps its labels',
			['2019', '2020', '2021'],
			'en-US',
		],
		[
			'returns null for "<word> <n>" labels, so a plain axis keeps its labels',
			['Week 1', 'Week 2', 'Week 3', 'Week 4'],
			'en-US',
		],
	])('%s: %j', ([, values, locale]) => {
		expect(dateCategoryFormat(values, 2026, locale)).toBeNull()
	})

	it('reads a de-DE dotted axis day-first', () => {
		const format = dateCategoryFormat(['10.06.2026', '11.06.2026', '13.06.2026'], 2026, 'de-DE')

		expect(format?.('10.06.2026')).toBe('10.06.')

		expect(format?.('13.06.2026')).toBe('13.06.')
	})

	it('labels a padded dotted axis day-first, as the unpadded one', () => {
		const format = dateCategoryFormat([' 10.06.2026', '11.06.2026 '], 2026, 'en-US')

		expect(format?.(' 10.06.2026')).toBe('06/10')

		expect(format?.('11.06.2026 ')).toBe('06/11')
	})
})

describe('chart-time in a set zone', () => {
	/** Nine hours east of UTC, with no daylight saving. The suite runs in UTC. */
	const TOKYO = 'Asia/Tokyo'

	const HOUR_MS = 3_600_000

	const DAY_MS = 24 * HOUR_MS

	it('reads a wall-clock string in the zone, and an instant as written', () => {
		expect(parseInstant('2026-03-15', TOKYO)).toBe(Date.UTC(2026, 2, 14, 15))

		expect(parseInstant('2026-03-15T09:30', TOKYO)).toBe(Date.UTC(2026, 2, 15, 0, 30))

		expect(parseInstant('2026-03-15 09:30:15.250', TOKYO)).toBe(
			Date.UTC(2026, 2, 15, 0, 30, 15, 250),
		)

		expect(parseInstant('15.03.2026', TOKYO)).toBe(Date.UTC(2026, 2, 14, 15))

		expect(parseInstant('2026-03-15T09:30:00Z', TOKYO)).toBe(Date.UTC(2026, 2, 15, 9, 30))

		expect(parseInstant(Date.UTC(2026, 2, 15), TOKYO)).toBe(Date.UTC(2026, 2, 15))
	})

	it('reads a wall-clock ISO time with no zone in the runtime zone, as Date.parse does', () => {
		expect(parseInstant('2026-03-15T09:30:15.250')).toBe(Date.parse('2026-03-15T09:30:15.250'))
	})

	it('reads 24:00 as midnight of the next day, as Date.parse does', () => {
		for (const value of ['2026-06-10T24:00', '2026-06-10T24:00:00', '2026-06-10 24:00']) {
			expect(parseInstant(value)).toBe(Date.parse('2026-06-11T00:00'))
		}

		expect(parseInstant('2026-06-30T24:00', TOKYO)).toBe(Date.UTC(2026, 5, 30, 15))

		expect(parseInstant('2026-06-10T24:01')).toBeNull()
	})

	it('writes an instant as its date and time in the zone', () => {
		// 20:00 UTC on 31 January is 05:00 on 1 February in Tokyo.
		const time = Date.UTC(2026, 0, 31, 20)

		expect(timeCategory('en-US', [time], TOKYO)(time)).toMatch(/^Feb 1, 2026, 5:00\sAM$/)
	})

	it('puts each tick on a calendar boundary of the zone', () => {
		// A week of Tokyo midnights across the turn of the month.
		const start = Date.UTC(2026, 0, 27, 15)

		const times = Array.from({ length: 7 }, (_, index) => start + index * DAY_MS)

		const ticks =
			timeTicks({
				times,
				band: band(7),
				tickTarget: 7,
				axisLength: 600,
				locale: 'en-US',
				timeZone: TOKYO,
			}) ?? []

		expect(ticks.length).toBeGreaterThan(1)

		for (const tick of ticks) expect((Number(tick.key) + 9 * HOUR_MS) % DAY_MS).toBe(0)

		expect(ticks.find((tick) => tick.key === Date.UTC(2026, 0, 31, 15))?.label).toBe('Feb')
	})

	it('reads the day and the year of a date in the zone', () => {
		// 20:00 UTC on 31 December 2025 is 1 January 2026 in Tokyo.
		const date = new Date(Date.UTC(2025, 11, 31, 20))

		expect(dateCategoryFormat([date], 2026, 'en-US', TOKYO)?.(date)).toBe('01/01')
	})
})

describe('timePlaces', () => {
	it('gives each row its share of the time between the first row and the last', () => {
		expect(timePlaces(['2026-01-01', '2026-01-02', '2026-01-11'])).toEqual([0, 0.1, 1])

		expect(timePlaces(['2026-01-11', '2026-01-02', '2026-01-01'])).toEqual([
			expect.closeTo(0),
			0.9,
			1,
		])
	})

	it('gives two rows at one instant one place', () => {
		expect(timePlaces(['2026-01-01', '2026-01-02', '2026-01-02', '2026-01-03'])).toEqual([
			0, 0.5, 0.5, 1,
		])
	})

	it('returns nothing for rows that time cannot place', () => {
		// No row, one row, and rows of one instant.
		expect(timePlaces([])).toBeUndefined()

		expect(timePlaces(['2026-01-01'])).toBeUndefined()

		expect(timePlaces(['2026-01-01', '2026-01-01'])).toBeUndefined()

		// A row with no date.
		expect(timePlaces(['2026-01-01', null, '2026-01-03'])).toBeUndefined()

		// Rows out of order, inside the ends and past them.
		expect(timePlaces(['2026-01-01', '2026-01-05', '2026-01-03', '2026-01-09'])).toBeUndefined()

		expect(timePlaces(['2026-01-02', '2026-01-01', '2026-01-03'])).toBeUndefined()
	})
})
