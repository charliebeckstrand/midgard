import { CalendarDate, GregorianCalendar, parseDate, toCalendar } from '@internationalized/date'
import { localWallDate } from '../utilities/wall-date'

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
