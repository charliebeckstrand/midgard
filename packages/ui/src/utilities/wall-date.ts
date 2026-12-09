// The wall-clock helpers use only the native `Date`. They are not in
// `core/iso-day.ts`, because that file loads `@internationalized/date`, and a
// unit that reads only a wall-clock time must not load the date library.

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
 * The UTC midnight of the local day of `date`. Text of the day in UTC then
 * names the local day in each time zone.
 *
 * @internal
 */
export function toUtcDay(date: Date): Date {
	return utcWallDate({ year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() })
}
