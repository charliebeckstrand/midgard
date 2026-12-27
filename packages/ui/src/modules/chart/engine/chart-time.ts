/**
 * The places of the rows on a date-keyed band axis ({@link timePlaces}), and
 * its time ticks: calendar-boundary ticks placed at their true position between
 * the row centers, formatted for the locale. The rows stay index-aligned on the
 * band scale, which takes their places. A date-keyed chart thus reuses every
 * mark, hit test, crosshair, and keyboard interaction unchanged.
 *
 * Boundary stepping goes through `@internationalized/date`'s calendar
 * arithmetic (DST- and month-length-safe) rather than raw millisecond math.
 * Only a tick's *position* interpolates on absolute time, between the finite
 * rows it falls among. Kept React- and style-free beside `chart-scale.ts` so
 * the tick math is unit-testable in isolation.
 */

import {
	CalendarDateTime,
	DateFormatter,
	fromDate,
	startOfWeek,
	toCalendarDateTime,
} from '@internationalized/date'
import { resolveLocale } from '../../../utilities/resolve-locale'
import { DAY, HOUR, MINUTE, MONTH, SECOND, WEEK, YEAR } from '../../../utilities/time-units'
import { localWallDate } from '../../../utilities/wall-date'
import type { ChartAxisTick } from './chart-axes/axis'
import { GUTTER_GAP, TICK_CHAR_WIDTH } from './chart-constants'
import type { BandScale } from './chart-scale'

/** A bare `YYYY-MM-DD`, `YYYY-MM`, or `YYYY` reads as a wall-clock day, not a UTC instant. @internal */
const DATE_ONLY = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/

/**
 * An ISO date and time with no offset, such as `2026-06-10T09:30` or
 * `2026-06-10 09:30:15.250`. It reads as a wall-clock time, as `Date.parse`
 * reads it, but in the zone of the chart.
 *
 * @internal
 */
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?$/

/**
 * A dotted numeric date: `10.06.2026` day-first, or `2026.06.10` after a
 * four-digit year. A time of day can follow, as in `10.06.2026, 09:30`.
 *
 * @internal
 */
const DOTTED = /^(\d{1,4})\.(\d{1,2})\.(\d{1,4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/

/**
 * A day's worth of tick labels never share the axis, so cap the walk far above
 * any real count. At the 100-year step, the cap covers years 1 to 9999, the
 * full range of the date library.
 *
 * @internal
 */
const MAX_TICKS = 100

/** Roughly the widest tick label ("Jan 26", "Jan 5") in characters, for the fit estimate. @internal */
const LABEL_CHARS = 7

/** The days in each month of a common year, from January. @internal */
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const

/**
 * The `Date` of a wall-clock datetime in `timeZone`. With no zone, the datetime
 * is in the runtime zone, which the local getters of `Date` read. A wall time
 * in a daylight-saving gap resolves forward past the gap in both.
 *
 * @internal
 */
function wallDate(at: CalendarDateTime, timeZone: string | undefined): Date {
	return timeZone === undefined ? localWallDate(at) : at.toDate(timeZone)
}

/** The fields of a wall-clock date and time. A month counts from 1. @internal */
type WallFields = {
	year: number
	month: number
	day: number
	hour?: number
	minute?: number
	second?: number
	millisecond?: number
}

/**
 * The instant of a wall-clock date and time in `timeZone` (see
 * {@link wallDate}), or `null` when a field falls outside the calendar, as in
 * `2026-13` or `31.06.2026`. The check is arithmetic, because a date-keyed axis
 * parses each row.
 *
 * @internal
 */
function wallInstant(fields: WallFields, timeZone: string | undefined): number | null {
	const { year, month, day, hour = 0, minute = 0, second = 0, millisecond = 0 } = fields

	const leapFebruary = month === 2 && year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)

	const days = leapFebruary ? 29 : MONTH_DAYS[month - 1]

	if (days === undefined || day < 1 || day > days) return null

	// ECMAScript reads `24:00` as the end of the day: midnight of the next day.
	const endOfDay = hour === 24 && minute === 0 && second === 0 && millisecond === 0

	if ((hour > 23 && !endOfDay) || minute > 59 || second > 59) return null

	const at = new CalendarDateTime(
		year,
		month,
		day,
		endOfDay ? 0 : hour,
		minute,
		second,
		millisecond,
	)

	return wallDate(endOfDay ? at.add({ days: 1 }) : at, timeZone).getTime()
}

/**
 * The instant of a {@link DOTTED} match. A year of one or two digits reads as
 * `Date.parse` reads it: below 50 in the 2000s, else in the 1900s.
 *
 * @internal
 */
function dottedInstant(parts: RegExpExecArray, timeZone: string | undefined): number | null {
	const [, first = '', month, last = '', hour, minute, second] = parts

	const yearFirst = first.length === 4

	const yearText = yearFirst ? first : last

	const year = Number(yearText)

	const century = year < 50 ? 2000 : 1900

	return wallInstant(
		{
			year: yearText.length > 2 ? year : century + year,
			month: Number(month),
			day: Number(yearFirst ? last : first),
			hour: Number(hour ?? 0),
			minute: Number(minute ?? 0),
			second: Number(second ?? 0),
		},
		timeZone,
	)
}

/**
 * The instant of a {@link DATE_TIME} match. A fraction of a second reads to the
 * millisecond, as `Date.parse` reads it.
 *
 * @internal
 */
function dateTimeInstant(parts: RegExpExecArray, timeZone: string | undefined): number | null {
	const [, year, month, day, hour, minute, second = '0', fraction = ''] = parts

	return wallInstant(
		{
			year: Number(year),
			month: Number(month),
			day: Number(day),
			hour: Number(hour),
			minute: Number(minute),
			second: Number(second),
			millisecond: Number(fraction.slice(0, 3).padEnd(3, '0')),
		},
		timeZone,
	)
}

/**
 * A string that names its own offset, such as `Z`, `GMT+2`, `EST`, or `-05:00`
 * or `+00` after a time of day. A zone name in parentheses can follow, as `Date` writes it.
 *
 * @internal
 */
const OFFSET =
	/(?:[\d\s]Z|(?:UTC?|GMT)(?:[+-]\d{1,2}(?::?\d{2})?)?|[ECMP][SD]T|:\d.*[+-]\d{1,2}(?::?\d{2})?)(?:\s*\([^)]*\))?$/i

/** A month name, in English, as {@link DATE_SHAPED} reads one. @internal */
const MONTH_NAME = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i

/**
 * Whether a string names a month and a day but no year, such as `Jun 10` or
 * `10 June`: its only number has one or two digits. Such a string names no
 * instant. V8 gives it the year 2001, and Firefox and Safari refuse it, so it
 * is not a date in any engine. @internal
 */
function yearless(value: string): boolean {
	if (!MONTH_NAME.test(value)) return false

	const numbers = value.match(/\d+/g) ?? []

	return numbers.length === 1 && (numbers[0]?.length ?? 0) <= 2
}

/**
 * Parses a raw category value to an epoch-millisecond instant: a `Date`, a
 * number (already epoch ms), or a string. A bare `YYYY-MM-DD`, `YYYY-MM`, or
 * `YYYY` becomes midnight on its first day in `timeZone`. A key thus lands on
 * its wall-clock day and does not shift across the UTC boundary. An ISO date
 * and time with no offset reads as a wall-clock time in the same zone. A dotted
 * numeric date reads day-first, or year-first after a four-digit year, also as
 * a wall-clock date. `Date.parse` reads the dotted form month-first. A month
 * name with a day and no year, such as `Jun 10`, names no instant (see
 * {@link yearless}). Any other string goes through `Date.parse`, and one with no
 * offset, such as `06/10/2026`, also reads as a wall-clock time in `timeZone`. A string reads without its outer
 * whitespace, as the shape test of {@link dateCategoryFormat} does. Thus
 * ` 10.06.2026` reads day-first, and not month-first through `Date.parse`.
 *
 * @param timeZone - The IANA zone of a wall-clock string. With no zone, the
 * runtime zone.
 * @returns The instant, or `null` when the value holds no parseable date: the
 * row then anchors no tick and the axis falls back to plain labels.
 * @internal
 */
export function parseInstant(value: unknown, timeZone?: string): number | null {
	if (value instanceof Date) {
		const time = value.getTime()

		return Number.isNaN(time) ? null : time
	}

	if (typeof value === 'number') return Number.isFinite(value) ? value : null

	if (typeof value === 'string') return stringInstant(value.trim(), timeZone)

	return null
}

/** The instant of a category string, as {@link parseInstant} reads it. @internal */
function stringInstant(value: string, timeZone: string | undefined): number | null {
	const parts = DATE_ONLY.exec(value)

	if (parts) {
		const fields = {
			year: Number(parts[1]),
			month: Number(parts[2] ?? 1),
			day: Number(parts[3] ?? 1),
		}

		return wallInstant(fields, timeZone)
	}

	const dateTime = DATE_TIME.exec(value)

	if (dateTime) return dateTimeInstant(dateTime, timeZone)

	const dotted = DOTTED.exec(value)

	if (dotted) return dottedInstant(dotted, timeZone)

	if (yearless(value)) return null

	const time = Date.parse(value)

	if (Number.isNaN(time)) return null

	if (timeZone === undefined || OFFSET.test(value)) return time

	// `Date.parse` reads a string with no offset in the runtime zone, and moves a
	// time that this zone skips. Read as UTC, the string keeps its wall clock.
	const wall = Date.parse(`${value} UTC`)

	return Number.isNaN(wall) ? time : wallDate(wallClock(wall, 'UTC'), timeZone).getTime()
}

/** Zeroes a datetime's time-of-day, for a day-or-coarser boundary. @internal */
const ZERO = { hour: 0, minute: 0, second: 0, millisecond: 0 } as const

/** The first month of the quarter holding `month` (1-based): 1, 4, 7, or 10. @internal */
function quarterStart(month: number): number {
	return Math.floor((month - 1) / 3) * 3 + 1
}

/**
 * One nice tick interval: its approximate millisecond span (for matching the
 * target spacing), the boundary its ticks snap to, and how it advances. The
 * ladder runs from one second to one century, so a span of seconds or of
 * millennia lands clean calendar ticks.
 *
 * @internal
 */
type TimeInterval = {
	approx: number
	floor: (date: CalendarDateTime, locale: string) => CalendarDateTime
	next: (date: CalendarDateTime) => CalendarDateTime
}

/** Floors to a multiple of `seconds` in the minute. @internal */
const floorSeconds = (seconds: number) => (date: CalendarDateTime) =>
	date.set({ second: Math.floor(date.second / seconds) * seconds, millisecond: 0 })

/** Floors to a multiple of `minutes` in the hour, so a 15-minute step lands on the quarter hours. @internal */
const floorMinutes = (minutes: number) => (date: CalendarDateTime) =>
	date.set({ minute: Math.floor(date.minute / minutes) * minutes, second: 0, millisecond: 0 })

const floorHour = (date: CalendarDateTime) => date.set({ minute: 0, second: 0, millisecond: 0 })
const floorDay = (date: CalendarDateTime) => date.set(ZERO)
const floorWeek = (date: CalendarDateTime, locale: string) => startOfWeek(date.set(ZERO), locale)
const floorMonth = (date: CalendarDateTime) => date.set({ day: 1, ...ZERO })
const floorQuarter = (date: CalendarDateTime) =>
	date.set({ month: quarterStart(date.month), day: 1, ...ZERO })
const floorHalf = (date: CalendarDateTime) =>
	date.set({ month: date.month <= 6 ? 1 : 7, day: 1, ...ZERO })
const floorYear = (date: CalendarDateTime) => date.set({ month: 1, day: 1, ...ZERO })

/** Floors to a multiple of `hours` in the day, so a 12-hour step lands on midnight and noon. @internal */
const floorHours = (hours: number) => (date: CalendarDateTime) =>
	floorHour(date).set({ hour: Math.floor(date.hour / hours) * hours })

/** Floors to a multiple of `years`, so a 10-year step lands on the decades. @internal */
const floorYears = (years: number) => (date: CalendarDateTime) =>
	floorYear(date).set({ year: Math.floor(date.year / years) * years })

const INTERVALS: readonly TimeInterval[] = [
	{ approx: SECOND, floor: floorSeconds(1), next: (d) => d.add({ seconds: 1 }) },
	{ approx: 5 * SECOND, floor: floorSeconds(5), next: (d) => d.add({ seconds: 5 }) },
	{ approx: 15 * SECOND, floor: floorSeconds(15), next: (d) => d.add({ seconds: 15 }) },
	{ approx: 30 * SECOND, floor: floorSeconds(30), next: (d) => d.add({ seconds: 30 }) },
	{ approx: MINUTE, floor: floorMinutes(1), next: (d) => d.add({ minutes: 1 }) },
	{ approx: 5 * MINUTE, floor: floorMinutes(5), next: (d) => d.add({ minutes: 5 }) },
	{ approx: 15 * MINUTE, floor: floorMinutes(15), next: (d) => d.add({ minutes: 15 }) },
	{ approx: 30 * MINUTE, floor: floorMinutes(30), next: (d) => d.add({ minutes: 30 }) },
	{ approx: HOUR, floor: floorHour, next: (d) => d.add({ hours: 1 }) },
	{ approx: 3 * HOUR, floor: floorHours(3), next: (d) => d.add({ hours: 3 }) },
	{ approx: 6 * HOUR, floor: floorHours(6), next: (d) => d.add({ hours: 6 }) },
	{ approx: 12 * HOUR, floor: floorHours(12), next: (d) => d.add({ hours: 12 }) },
	{ approx: DAY, floor: floorDay, next: (d) => d.add({ days: 1 }) },
	{ approx: 2 * DAY, floor: floorDay, next: (d) => d.add({ days: 2 }) },
	{ approx: WEEK, floor: floorWeek, next: (d) => d.add({ weeks: 1 }) },
	{ approx: MONTH, floor: floorMonth, next: (d) => d.add({ months: 1 }) },
	{ approx: 3 * MONTH, floor: floorQuarter, next: (d) => d.add({ months: 3 }) },
	{ approx: 6 * MONTH, floor: floorHalf, next: (d) => d.add({ months: 6 }) },
	{ approx: YEAR, floor: floorYear, next: (d) => d.add({ years: 1 }) },
	{ approx: 2 * YEAR, floor: floorYears(2), next: (d) => d.add({ years: 2 }) },
	{ approx: 5 * YEAR, floor: floorYears(5), next: (d) => d.add({ years: 5 }) },
	{ approx: 10 * YEAR, floor: floorYears(10), next: (d) => d.add({ years: 10 }) },
	{ approx: 25 * YEAR, floor: floorYears(25), next: (d) => d.add({ years: 25 }) },
	{ approx: 50 * YEAR, floor: floorYears(50), next: (d) => d.add({ years: 50 }) },
	{ approx: 100 * YEAR, floor: floorYears(100), next: (d) => d.add({ years: 100 }) },
]

/**
 * The wall-clock datetime of an instant in `timeZone`. With no zone, it is in
 * the runtime zone, which the local getters of `Date` read. `parseInstant` and
 * the tick labels use the same zone. The local zone of
 * `@internationalized/date` can differ from the runtime zone: an app can set it
 * with `setLocalTimeZone`, and the library keeps the zone of its first read.
 *
 * @internal
 */
function wallClock(time: number, timeZone: string | undefined): CalendarDateTime {
	if (timeZone !== undefined) return toCalendarDateTime(fromDate(new Date(time), timeZone))

	const date = new Date(time)

	return new CalendarDateTime(
		date.getFullYear(),
		date.getMonth() + 1,
		date.getDate(),
		date.getHours(),
		date.getMinutes(),
		date.getSeconds(),
		date.getMilliseconds(),
	)
}

/** Formats one tick from its local wall-clock boundary and its instant. @internal */
type TickLabel = (at: CalendarDateTime, date: Date) => string

/** The time fields of a tick under a day at `approx` spacing. @internal */
function timeFields(approx: number): Intl.DateTimeFormatOptions {
	if (approx >= HOUR) return { hour: 'numeric' }

	if (approx >= MINUTE) return { hour: 'numeric', minute: '2-digit' }

	return { minute: '2-digit', second: '2-digit' }
}

/**
 * The label of each tick at `approx` spacing: the multi-format of a time axis.
 * Each tick reads the coarsest calendar unit whose boundary it sits on. An
 * hourly tick at midnight reads the date, a daily tick on the first of a month
 * reads the month, and a tick on 1 January reads the year. Other ticks read
 * their own unit. The axis thus carries the date across midnight and the year
 * across January, and no label joins a month to a two-digit year, which reads
 * as a day too.
 *
 * @internal
 */
function tickLabel(approx: number, locale: string, timeZone: string | undefined): TickLabel {
	// Each formatter builds on its first tick, so a run that never reaches a
	// coarser boundary never pays for its `Intl` formatter.
	const formatter = (options: Intl.DateTimeFormatOptions) => {
		let format: DateFormatter | null = null

		return (date: Date) => {
			format ??= new DateFormatter(locale, { ...options, timeZone })

			return format.format(date)
		}
	}

	const year = formatter({ year: 'numeric' })

	if (approx >= YEAR) return (_, date) => year(date)

	const month = formatter({ month: 'short' })

	const calendar = (at: CalendarDateTime, date: Date) => (at.month === 1 ? year(date) : month(date))

	if (approx >= MONTH) return calendar

	const day = formatter({ month: 'short', day: 'numeric' })

	if (approx >= DAY) return (at, date) => (at.day === 1 ? calendar(at, date) : day(date))

	const time = formatter(timeFields(approx))

	return (at, date) =>
		at.hour === 0 && at.minute === 0 && at.second === 0 ? day(date) : time(date)
}

/** A finite row instant paired with the row index whose band center anchors it. @internal */
type Anchor = { index: number; time: number }

/**
 * A function that positions an instant on the band axis. It locates the instant
 * among the anchor rows and interpolates between their band centers. The tick
 * lands at its true fraction of the way from one dated row to the next, clamped
 * to the ends. The anchors must be in ascending time order.
 *
 * The function keeps a cursor that moves forward through the anchors and never
 * back. Thus each call must pass an instant at or after the instant before it.
 *
 * @internal
 */
function positioner(anchors: Anchor[], band: BandScale): (time: number) => number {
	const first = anchors[0] as Anchor
	const last = anchors.at(-1) as Anchor

	let low = 0

	return (time) => {
		if (time <= first.time) return band.center(first.index)

		if (time >= last.time) return band.center(last.index)

		while (low < anchors.length - 1 && (anchors[low + 1] as Anchor).time <= time) low++

		const a = anchors[low] as Anchor
		const b = anchors[low + 1] as Anchor

		const fraction = b.time === a.time ? 0 : (time - a.time) / (b.time - a.time)

		return band.center(a.index) + fraction * (band.center(b.index) - band.center(a.index))
	}
}

/**
 * The finite row instants in time order, not row order. Newest-first rows, or
 * a table sorted by another column, thus still give the true extent and a
 * position between neighbors in time. Rows that already ascend skip the sort.
 *
 * @internal
 */
function buildAnchors(times: (number | null)[]): Anchor[] {
	const anchors: Anchor[] = []

	let ascending = true

	let prev = Number.NEGATIVE_INFINITY

	for (let index = 0; index < times.length; index++) {
		const time = times[index]

		if (time == null || !Number.isFinite(time)) continue

		if (time < prev) ascending = false

		prev = time

		anchors.push({ index, time })
	}

	if (!ascending) anchors.sort((a, b) => a.time - b.time)

	return anchors
}

/**
 * The place of each row in time, from 0 at the first row to 1 at the last, for
 * the `places` of a band scale. Rows that run from the newest to the oldest keep
 * that direction, so the first row is at 0 there too.
 *
 * A wall-clock value reads in UTC here, not in the zone of the chart. The
 * places thus do not depend on the zone of the runtime, so the server and the
 * browser draw one line. A `Date` or an epoch number is an instant, so it keeps
 * its own time. Each wall-clock day is also as long as the next, with no short
 * day at a change to daylight saving time.
 *
 * @param values - The raw `xKey` value of each row, in row order.
 * @returns The places, or `undefined` for rows that time cannot place: a row holds no
 * date, the rows are not in time order, or they span no time. The rows then
 * stay evenly spaced.
 * @internal
 */
export function timePlaces(values: readonly unknown[]): number[] | undefined {
	const times: number[] = []

	for (const value of values) {
		const time = parseInstant(value, 'UTC')

		if (time === null) return undefined

		times.push(time)
	}

	const first = times[0] ?? 0

	const span = (times.at(-1) ?? 0) - first

	if (span === 0) return undefined

	const places = times.map((time) => (time - first) / span)

	return places.every((place, index) => index === 0 || place >= (places[index - 1] as number))
		? places
		: undefined
}

/**
 * The index in {@link INTERVALS} of the interval whose spacing is the smallest
 * that meets the ideal step.
 *
 * @internal
 */
function intervalIndex(idealStep: number): number {
	const index = INTERVALS.findIndex((interval) => interval.approx >= idealStep)

	return index < 0 ? INTERVALS.length - 1 : index
}

/** What {@link boundaryTicks} walks. @internal */
type BoundaryWalk = {
	/** The dated rows in time order, at least two. */
	anchors: Anchor[]
	band: BandScale
	locale: string
	timeZone: string | undefined
}

/** A tick at each boundary of `interval` from the first anchor to the last. @internal */
function boundaryTicks(
	interval: TimeInterval,
	{ anchors, band, locale, timeZone }: BoundaryWalk,
): ChartAxisTick[] {
	const first = anchors[0] as Anchor
	const last = anchors.at(-1) as Anchor

	const label = tickLabel(interval.approx, locale, timeZone)

	const ticks: ChartAxisTick[] = []

	// The ticks ascend, so one forward pass through the anchors places them all.
	const place = positioner(anchors, band)

	// The first row as a wall-clock datetime, so the floor reads calendar days.
	let cursor = interval.floor(wallClock(first.time, timeZone), locale)

	let prevTime = Number.NEGATIVE_INFINITY

	for (let guard = 0; guard < MAX_TICKS; guard++) {
		const date = wallDate(cursor, timeZone)

		const time = date.getTime()

		if (time > last.time) break

		// Keyed by the instant, not the mapped `at`: distinct per calendar boundary
		// and stable across resizes, where `at` can collapse onto one coordinate.
		// A wall time in a daylight-saving gap resolves forward past the gap, to
		// an instant that the walk reaches again. Thus a time at or before the
		// last tick is skipped.
		if (time >= first.time && time > prevTime) {
			ticks.push({ at: place(time), label: label(cursor, date), key: time })

			prevTime = time
		}

		cursor = interval.next(cursor)
	}

	return ticks
}

/** Options for {@link timeTicks}. @internal */
export type TimeTicksOptions = {
	/** Each row's instant as epoch ms, in row order; `null` for an unparseable row. */
	times: (number | null)[]
	/** The band scale placing the rows: ticks interpolate between its centers. */
	band: BandScale
	/** Tick count to aim for; the interval ladder lands near it, not exactly on it. */
	tickTarget: number
	/** Band-axis length in `viewBox` units, capping how many labels fit without collision. */
	axisLength: number
	/** BCP 47 locale for the tick labels; defaults to the runtime locale. */
	locale?: string
	/** IANA zone of the tick boundaries and labels; defaults to the runtime zone. */
	timeZone?: string
}

/**
 * Calendar-boundary ticks for a date-keyed band axis. When the interval nearest
 * the target gives fewer than two ticks, the next finer interval gives them.
 *
 * @returns The ticks, each with its position and formatted label, or `null`
 * when no tick falls inside the span. That is the result when fewer than two
 * rows carry a parseable, spanning date. It is also the result when the span
 * crosses no boundary of these intervals, as a span inside one second
 * does. The caller then falls back to the category labels, which a time axis
 * writes as its readout does ({@link timeCategory}).
 * @internal
 */
export function timeTicks(options: TimeTicksOptions): ChartAxisTick[] | null {
	const { times, band, tickTarget, axisLength, timeZone } = options

	const anchors = buildAnchors(times)

	if (anchors.length < 2) return null

	const first = anchors[0] as Anchor
	const last = anchors.at(-1) as Anchor

	const spanMs = last.time - first.time

	if (spanMs <= 0) return null

	const locale = resolveLocale(options.locale)

	const slot = LABEL_CHARS * TICK_CHAR_WIDTH + GUTTER_GAP

	const maxFit = Math.max(1, Math.floor(axisLength / slot))

	const target = Math.max(1, Math.min(tickTarget, maxFit))

	const walk: BoundaryWalk = { anchors, band, locale, timeZone }

	const index = intervalIndex(spanMs / target)

	const chosen = boundaryTicks(INTERVALS[index] as TimeInterval, walk)

	const finer = INTERVALS[index - 1]

	// The span can hold few steps of the chosen interval, and one tick does not
	// show the order of the axis. The span is longer than `target` steps of the
	// next finer interval.
	const ticks = chosen.length < 2 && finer ? boundaryTicks(finer, walk) : chosen

	if (ticks.length === 0) return null

	// The interval targets the fit, but uneven calendar steps can overshoot it;
	// thin to every nth, then by the placed spacing.
	const nth = Math.ceil(ticks.length / maxFit)

	return spaced(
		ticks.filter((_, index) => index % nth === 0),
		slot,
	)
}

/**
 * Drops each tick that sits closer than `slot` to a tick that it keeps, so
 * that no two labels collide. A count alone does not separate them: the
 * boundaries in a long time gap between two rows all interpolate into the one
 * band step between those rows.
 *
 * @internal
 */
function spaced(ticks: ChartAxisTick[], slot: number): ChartAxisTick[] {
	const kept: ChartAxisTick[] = []

	for (const tick of ticks) {
		if (kept.every((other) => Math.abs(other.at - tick.at) >= slot)) kept.push(tick)
	}

	return kept
}

/**
 * The shapes of a date category string. ISO: `2026-06-10`, `2026-06`,
 * `2026-06-10T09:00`. Numeric with slashes or dots: `06/10/2026`, `10.06.2026`.
 * A month name beside a day or year: `Jun 2026`, `10 June 2026`. A month and a
 * day with no year match the shape, but {@link parseInstant} refuses them.
 * `Date.parse` accepts much more than this: it reads a bare number ("95190")
 * as a year and "Region 3" as March 2001.
 *
 * @internal
 */
const DATE_SHAPED =
	/^\d{4}-\d{2}(-\d{2})?([T ]\d|$)|^\d{1,4}[/.]\d{1,2}[/.]\d{1,4}\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+\d|\b\d{1,2}\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i

/**
 * A numeric date formatter for a plain category axis. When *every* category
 * value parses as a date, it labels them with the locale's own two-digit
 * month/day order. The label gains the year once any of them falls outside
 * `referenceYear` (the current year by default). A cross-year span thus keeps
 * the year, and a single-year one drops it. Returns `null` when any value is
 * not a date, leaving a non-date axis its raw labels. The same formatter labels
 * the axis ticks, tooltip, and data table. Bare numeric strings never count as
 * dates: `Date.parse('95190')` accepts them as a year, which turned an axis
 * of NMFC codes into `01-01-95190` ticks. Numbers and strings without a date
 * shape ("Region 3") do not count either.
 *
 * @param values - Each row's raw `xKey` value, in row order.
 * @param referenceYear - The year that reads without a suffix; defaults to the
 * current calendar year in `timeZone`. With `null`, no label takes a year, so
 * the length of the labels reads neither the clock nor the zone.
 * @param locale - BCP 47 tag; defaults to the runtime locale, as
 * {@link timeCategory} does.
 * @param timeZone - IANA zone of the dates; defaults to the runtime zone, as
 * {@link timeCategory} does.
 * @internal
 */
export function dateCategoryFormat(
	values: unknown[],
	referenceYear?: number | null,
	locale?: string,
	timeZone?: string,
): ((value: unknown) => string) | null {
	if (values.length === 0) return null

	const reference =
		referenceYear === undefined ? wallClock(Date.now(), timeZone).year : referenceYear

	// One pass with an early exit: the usual non-date axis fails on its first
	// value, so detection costs one parse instead of one per row (`Date.parse`
	// on an arbitrary string is expensive, and a mapped-then-checked pass paid
	// it for the whole dataset before answering "not dates").
	let withYear = false

	for (const value of values) {
		// A number category is an identifier or a year, never an epoch instant: a
		// time axis reads epoch numbers, a plain axis keeps them as written.
		if (typeof value === 'number') return null

		if (typeof value === 'string' && !DATE_SHAPED.test(value.trim())) return null

		const time = parseInstant(value, timeZone)

		if (time === null) return null

		if (reference !== null && wallClock(time, timeZone).year !== reference) withYear = true
	}

	// One formatter across the rows, holding the locale's own field order
	// (`MM/DD` in en-US, `DD.MM.` in de-DE) rather than a fixed month-first one.
	//
	// `format()` per value, not a hand-assembly from `formatToParts`: reading the
	// token sequence once and filling it from a `Date` takes only field order and
	// separators from the locale, and silently drops the rest. It emits ASCII
	// digits for the Arabic-Indic and Bengali numbering systems, and Gregorian
	// fields under the Persian, Buddhist, and Japanese calendars: all of them
	// defaults for their locale, reachable from a browser language setting with
	// no `-u-` extension. The per-row cost belongs to `resolveCategories`, which
	// memoizes this whole derivation.
	const format = new DateFormatter(resolveLocale(locale), {
		month: '2-digit',
		day: '2-digit',
		...(withYear && { year: 'numeric' }),
		timeZone,
	})

	return (value) => {
		const time = parseInstant(value, timeZone)

		if (time === null) return String(value)

		return format.format(new Date(time))
	}
}

/**
 * The time-of-day fields that a time-axis readout needs for `times`. They are
 * none when every row sits at midnight in `timeZone`, the hour and minute when a
 * row carries a time of day, and the second too when a row carries seconds.
 * Rows within one day thus read apart, as the hour and minute ticks of the axis
 * do.
 *
 * @internal
 */
function timeOfDay(
	times: readonly (number | null)[],
	timeZone: string | undefined,
): Intl.DateTimeFormatOptions {
	let minutes = false

	for (const time of times) {
		if (time === null) continue

		const at = wallClock(time, timeZone)

		if (at.second !== 0) return { hour: 'numeric', minute: '2-digit', second: '2-digit' }

		minutes ||= at.hour !== 0 || at.minute !== 0
	}

	return minutes ? { hour: 'numeric', minute: '2-digit' } : {}
}

/**
 * A category formatter for a time axis: each row's raw `xKey` value as a medium
 * locale date, with the time of day when a row carries one (see
 * {@link timeOfDay}). The tooltip and data table thus read the same instants
 * the axis labels do. An unparseable value falls back to its string form. Holds
 * one formatter across the rows.
 *
 * @param locale - BCP 47 tag; defaults to the runtime locale.
 * @param times - The instant of each row (see {@link parseInstant}), which
 * decides the time fields.
 * @param timeZone - IANA zone of the dates; defaults to the runtime zone.
 * @internal
 */
export function timeCategory(
	locale: string | undefined,
	times: readonly (number | null)[],
	timeZone?: string,
): (value: unknown) => string {
	const format = new DateFormatter(resolveLocale(locale), {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		...timeOfDay(times, timeZone),
		timeZone,
	})

	return (value) => {
		const time = parseInstant(value, timeZone)

		return time === null ? String(value) : format.format(new Date(time))
	}
}
