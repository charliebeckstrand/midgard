/**
 * The categories of a cartesian chart: the band-axis labels and their raw
 * forms. It holds no React, so the label resolution is
 * unit-testable in isolation.
 */

import type { ChartLabelKind } from '../chart-label-fit'
import { dateCategoryFormat, timeCategory } from '../chart-time'

/** The category labels and their raw forms. @internal */
type ResolvedCategories = {
	/**
	 * The band-axis labels, which the tooltip and the data table also read:
	 * formatted when a formatter resolved, else raw.
	 */
	categories: string[]
	/** The raw `String`-coerced values, which the click callback keys off. */
	rawCategories: string[]
	/**
	 * The kind of the band labels: `'ordered'` on a time axis, or on a plain
	 * axis whose every value is a date or a number, else `'names'`. A reader
	 * can infer an ordered label between two others, so the axis can thin its
	 * labels. An explicit `formatCategory` does not change it.
	 */
	kind: ChartLabelKind
	/**
	 * Whether the labels are dates that wait for hydration. A label of an
	 * explicit format applies at once, but a time axis draws dates on its ticks.
	 */
	dates: boolean
}

/**
 * The locale and the zone of the date labels, from `<LocaleProvider>`. The room
 * that the labels take before the hydration has its own locale and year.
 *
 * @internal
 */
type CategoryDates = {
	/** BCP 47 tag; `undefined` falls back to the runtime locale, as outside a provider. */
	locale: string | undefined
	/** IANA zone that the dates read in; `undefined` falls back to the runtime zone. */
	timeZone: string | undefined
	/** `null` leaves the year out of each plain date; see {@link dateCategoryFormat}. */
	referenceYear?: null
}

/**
 * Resolves the band axis's category labels from the raw `xKey` values. The
 * tooltip and the data table read the same labels. An explicit `formatCategory` wins for both the labels and the
 * readout. With none set, a plain axis whose every value parses as a date
 * normalizes itself to the locale's numeric month/day order (see
 * {@link dateCategoryFormat}). A time axis writes its labels and its readout as
 * locale dates ({@link timeCategory}). It draws its own calendar ticks where
 * they fall inside the span, and the labels where they do not, as with a single
 * row. The labels then read as the readout does, never as the raw key (an ISO
 * string or an epoch number). The formatter resolves once over every
 * value, so a whole-dataset decision (the date normalization's year elision)
 * reads the same for every label.
 *
 * The date data of the server and of the browser can write different text for
 * one format, so a date label waits for hydration (CONVENTIONS §3.10). Until
 * then the labels that a reader sees take `null` for `dates`, and each label of
 * a date axis is blank. Only the room of a plain date reads a date text before
 * the hydration, and no reader sees that text. The raw key
 * is no fallback: `String` writes a `Date` in the runtime zone, which can
 * differ too. An explicit `formatCategory` belongs to the caller and applies at
 * once.
 *
 * @param dates - The locale and the zone of the date labels, or `null` for
 * blank labels while they wait for hydration.
 * @param times - The instant of each row on a time axis, which the readout
 * reads its time fields from. Absent off a time axis.
 * @internal
 */
export function resolveCategories<T>(
	data: T[],
	xKey: (keyof T & string) | undefined,
	timeAxis: boolean,
	formatCategory: ((value: unknown) => string) | undefined,
	dates: CategoryDates | null,
	times: readonly (number | null)[] = [],
): ResolvedCategories {
	const rawValues = xKey ? data.map((datum) => datum[xKey]) : []

	// A time axis is dated by its type, so only a plain axis reads its values.
	const plainDates = timeAxis
		? null
		: dateCategoryFormat(rawValues, dates?.referenceYear, dates?.locale, dates?.timeZone)

	const categoryFormat = formatCategory ?? dateFormat(timeAxis, plainDates, dates, times)

	const rawCategories = rawValues.map(String)

	return {
		// Without a formatter the labels *are* the raw categories; one pass, one array.
		categories: categoryFormat ? rawValues.map(categoryFormat) : rawCategories,
		rawCategories,
		kind: timeAxis ? 'ordered' : labelKind(rawValues, plainDates),
		dates: timeAxis || (plainDates !== null && formatCategory === undefined),
	}
}

/**
 * The kind of the labels of a run of raw categories: `'ordered'` where every
 * value is a date ({@link dateCategoryFormat}) or every value is a number
 * ({@link numeric}), else `'names'`. A reader can infer an ordered label
 * between two others, so an axis of ordered categories can thin its labels.
 *
 * @param dates - The date format of the values, where the caller has it.
 * @internal
 */
export function labelKind(
	values: unknown[],
	dates: ((value: unknown) => string) | null = dateCategoryFormat(values),
): ChartLabelKind {
	return dates !== null || values.every(numeric) ? 'ordered' : 'names'
}

/**
 * Whether a raw category is a number: a finite number, or a text that reads
 * as one, as a year from a CSV file does. A date text reads as a date
 * ({@link dateCategoryFormat}), so a number text reads as a number.
 *
 * @internal
 */
function numeric(value: unknown): boolean {
	if (typeof value === 'number') return Number.isFinite(value)

	return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))
}

/** The label of a date while the date text waits for hydration. @internal */
const blankLabel = () => ''

/**
 * The default formatter of the date labels: the readout dates of a time axis
 * ({@link timeCategory}), or the numeric dates of a plain axis whose every value
 * is a date (`plainDates`, from {@link dateCategoryFormat}). It is
 * {@link blankLabel} while `dates` is `null`. `undefined` leaves a plain axis
 * that is not a date axis its raw labels.
 *
 * @internal
 */
function dateFormat(
	timeAxis: boolean,
	plainDates: ((value: unknown) => string) | null,
	dates: CategoryDates | null,
	times: readonly (number | null)[],
): ((value: unknown) => string) | undefined {
	if (timeAxis) return dates ? timeCategory(dates.locale, times, dates.timeZone) : blankLabel

	if (plainDates === null) return undefined

	return dates ? plainDates : blankLabel
}
