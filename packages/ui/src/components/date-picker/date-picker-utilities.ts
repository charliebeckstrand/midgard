import type { DateDuration } from '@internationalized/date'
import {
	DateFormatter,
	endOfMonth as calendarEndOfMonth,
	endOfYear as calendarEndOfYear,
	startOfMonth as calendarStartOfMonth,
	startOfYear as calendarStartOfYear,
} from '@internationalized/date'
import { fromCalendarDate, toCalendarDate } from '../../core/iso-day'
import type { DateText } from '../../server/date-text'
import { resolveLocale } from '../../utilities/resolve-locale'
import { resolveOption } from '../../utilities/resolve-option'
import { clampDay, sameDay, stepDay } from '../calendar/calendar-utilities'
import { standDayText, toUtcDay } from '../date-time/date-time-stand'
import type { DatePickerFooterOptions } from './date-picker'

/** The buttons of the footer that `footer` gives as `true`. */
const FOOTER_DEFAULTS: Required<DatePickerFooterOptions> = { today: true, clear: true }

/** The footer of no buttons, which `footer={false}` gives. */
const NO_FOOTER: Required<DatePickerFooterOptions> = { today: false, clear: false }

/**
 * Resolves the `footer` prop of a date picker to the buttons that the footer
 * can show. The footer is on by default.
 * @internal
 */
export function resolveFooter(
	footer: boolean | DatePickerFooterOptions | undefined,
): Required<DatePickerFooterOptions> {
	return resolveOption(footer ?? true, FOOTER_DEFAULTS) ?? NO_FOOTER
}

/**
 * Trigger label for a single date, in `locale`. That is the ambient
 * `<LocaleProvider>` tag at every call site. The trigger therefore reads the
 * same locale as the calendar beside it, not the runtime default.
 *
 * The calendar is always Gregorian, as in the grid. A locale such as `th-TH`
 * or `fa-IR` defaults to another calendar, and its year then disagrees with
 * the grid. The time zone is always the local one, as in the grid, so a
 * `timeZone` in `options` cannot move the label to another day.
 *
 * @internal
 */
export function formatDate(
	date: Date,
	locale?: string,
	options?: Intl.DateTimeFormatOptions,
): string {
	return dateFormatter(locale, options).format(date)
}

/**
 * Trigger label for a range, in the range form of `locale`. The locale sets the
 * separator and drops the fields that both endpoints share, as in "Jan 1 – 10,
 * 2024". A range of one day gives the label of that one date.
 *
 * @internal
 */
export function formatRange(
	start: Date,
	end: Date,
	locale?: string,
	options?: Intl.DateTimeFormatOptions,
): string {
	return dateFormatter(locale, options).formatRange(start, end)
}

/**
 * The text that gives the skeleton of the label of {@link formatDate} its
 * size, before hydration. The text of `Intl` waits for hydration, as in
 * `Calendar`, and the code writes this text without `Intl` (`standText`).
 *
 * @internal
 */
export function standDate(date: Date, options: Intl.DateTimeFormatOptions = {}): string {
	return standDayText(date, options)
}

/**
 * The text that gives the skeleton of the label of {@link formatRange} its
 * size, before hydration. A range of one day gives the text of that one date.
 * See {@link standDate}.
 *
 * @internal
 */
export function standRange(
	start: Date,
	end: Date,
	options: Intl.DateTimeFormatOptions = {},
): string {
	const from = standDayText(start, options)

	return sameDay(start, end) ? from : `${from} – ${standDayText(end, options)}`
}

/**
 * The label that a server wrote for the span from `from` to `to`, from the
 * `dateText` prop of a picker. A date is a span of one day. The server writes
 * a day in UTC, so a text applies only when its `at` and its `to` are the UTC
 * midnights of the two days. The label is then the same in the server render,
 * in the hydration render, and after, so the first paint is final (CONVENTIONS
 * §3.13). A span with no text gets its label from the browser.
 *
 * @param dateText - One `DateText`, or one for each span.
 * @returns The text, or `undefined` when no text names the span.
 * @internal
 */
export function serverLabel(
	dateText: DateText | readonly DateText[] | undefined,
	from: Date,
	to: Date,
): string | undefined {
	if (dateText === undefined) return undefined

	const start = toUtcDay(from).toISOString()

	const end = toUtcDay(to).toISOString()

	return [dateText].flat().find((text) => text.at === start && (text.to ?? text.at) === end)?.text
}

/**
 * Gregorian formatter for `locale`, shared by the single and range labels. A
 * picked date is local midnight, as the grid reads it, so the label reads it in
 * the local time zone too. A `timeZone` in `options` would move that midnight
 * to the day before or after, so it does not apply.
 */
function dateFormatter(locale?: string, options?: Intl.DateTimeFormatOptions): DateFormatter {
	return new DateFormatter(resolveLocale(locale), {
		...options,
		calendar: 'gregory',
		timeZone: undefined,
	})
}

/** Local midnight for a date, dropping the time of day. @internal */
export function startOfDay(date: Date): Date {
	return fromCalendarDate(toCalendarDate(date))
}

/**
 * Date moved by `step`, as {@link stepDay} moves a day. A step that leaves
 * years 1 to 9999 gives `date` itself, so a move at a limit stays put, as the
 * Calendar grid does.
 *
 * @internal
 */
export function stepDate(date: Date, step: DateDuration): Date {
	const moved = stepDay(toCalendarDate(date), step)

	return moved ? fromCalendarDate(moved) : date
}

/** Date confined to the inclusive `min`/`max` bounds (day resolution). @internal */
export function clampDate(date: Date, min?: Date, max?: Date): Date {
	return fromCalendarDate(clampDay(toCalendarDate(date), min, max))
}

/** Local-midnight first day of `date`'s month. @internal */
export function startOfMonth(date: Date): Date {
	return fromCalendarDate(calendarStartOfMonth(toCalendarDate(date)))
}

/** Local-midnight last day of `date`'s month (28–31). @internal */
export function endOfMonth(date: Date): Date {
	return fromCalendarDate(calendarEndOfMonth(toCalendarDate(date)))
}

/** Local-midnight January 1st of `date`'s year. @internal */
export function startOfYear(date: Date): Date {
	return fromCalendarDate(calendarStartOfYear(toCalendarDate(date)))
}

/** Local-midnight December 31st of `date`'s year. @internal */
export function endOfYear(date: Date): Date {
	return fromCalendarDate(calendarEndOfYear(toCalendarDate(date)))
}
