import { CalendarDate, GregorianCalendar, parseDate, toCalendar } from '@internationalized/date'

/**
 * The ISO date (`YYYY-MM-DD`) of the local day of `date`. A day key in this
 * form sorts as text in the order of the days, and a URL or a `Set` can hold it.
 *
 * @remarks It reads the local parts of `date`, so the key is the day that the
 * reader sees, not the UTC day. The year has four digits, also below 1000.
 *
 * An ISO date in this form holds the years 1 to 9999. A `CalendarDate` clamps a
 * year outside them, so two days would share one key. Thus a year outside them
 * throws.
 * @param date - The day to read.
 * @returns The ISO date of the day.
 * @throws A `RangeError` when the year of `date` is not in 1 to 9999, or
 * `date` is not a valid date.
 * @example
 *   toIsoDay(new Date(2026, 10, 3)) // '2026-11-03'
 */
export function toIsoDay(date: Date): string {
	const year = date.getFullYear()

	if (!(year >= 1 && year <= 9999)) throw new RangeError(`No ISO day for the year ${year}`)

	return toCalendarDate(date).toString()
}

/**
 * The fields of a wall-clock datetime. A month counts from 1. A Gregorian
 * `CalendarDate` or `CalendarDateTime` fits this type.
 *
 * @internal
 */
type WallClock = {
	era?: string
	year: number
	month: number
	day: number
	hour?: number
	minute?: number
	second?: number
	millisecond?: number
}

/**
 * The local `Date` of a wall-clock datetime in the runtime zone. A time that
 * is not set is 0.
 *
 * @remarks An `era` of `'BC'` counts `year` back from 1 BC, which is the year
 * 0 of `setFullYear`. `setFullYear` sets the day, because the
 * `Date(year, month, day)` constructor reads the years 0 to 99 as 1900 to
 * 1999. A wall time in a daylight-saving gap resolves forward past the gap.
 * @param fields - The wall-clock fields.
 * @returns The local `Date` of the fields.
 * @internal
 */
export function localWallDate({
	era,
	year,
	month,
	day,
	hour = 0,
	minute = 0,
	second = 0,
	millisecond = 0,
}: WallClock): Date {
	const local = new Date(0)

	local.setFullYear(era === 'BC' ? 1 - year : year, month - 1, day)

	local.setHours(hour, minute, second, millisecond)

	return local
}

/**
 * Converts a native `Date` to a timezone-free `CalendarDate` using its local
 * year/month/day. This mirrors the wall-clock-day semantics the calendar uses
 * everywhere (`getFullYear`/`getMonth`/`getDate`) and sidesteps the DST and
 * timezone pitfalls of comparing `Date` instances by their millisecond value.
 *
 * @internal
 */
export function toCalendarDate(date: Date): CalendarDate {
	return new CalendarDate(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

// The Gregorian calendar that `fromCalendarDate` reads each day in.
const GREGORIAN_CALENDAR = new GregorianCalendar()

/**
 * Inverse of `toCalendarDate`: a local-midnight `Date` for the calendar day.
 * Local midnight is in the runtime zone, which the local getters of `Date`
 * read. The zone of `@internationalized/date` can differ: an app can set it
 * with `setLocalTimeZone`, and the library keeps the zone of its first read.
 *
 * @internal
 */
export function fromCalendarDate(date: CalendarDate): Date {
	return localWallDate(toCalendar(date, GREGORIAN_CALENDAR))
}

/**
 * The UTC `Date` of a wall-clock datetime, read as a UTC time. A time that is
 * not set is 0. It is the UTC form of {@link localWallDate}, with the same
 * rules for `era` and for the years 0 to 99.
 *
 * @remarks `setUTCFullYear` sets the day, because `Date.UTC` reads the years 0
 * to 99 as 1900 to 1999. A day out of range rolls over into the next or the
 * previous month, so day 0 is the last day of the month before.
 * @param fields - The wall-clock fields.
 * @returns The UTC `Date` of the fields.
 * @internal
 */
export function utcWallDate({
	era,
	year,
	month,
	day,
	hour = 0,
	minute = 0,
	second = 0,
	millisecond = 0,
}: WallClock): Date {
	const utc = new Date(0)

	utc.setUTCFullYear(era === 'BC' ? 1 - year : year, month - 1, day)

	utc.setUTCHours(hour, minute, second, millisecond)

	return utc
}

/**
 * The local midnight of the day of an ISO date. It is the inverse of
 * {@link toIsoDay}.
 *
 * @param iso - An ISO date, `YYYY-MM-DD`.
 * @returns The local-midnight `Date` of the day.
 * @throws When `iso` is not a valid ISO date.
 */
export function fromIsoDay(iso: string): Date {
	return localWallDate(parseDate(iso))
}
