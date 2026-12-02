/**
 * The categories of a cartesian chart: the band-axis labels and their raw
 * forms. It holds no React, so the label resolution is
 * unit-testable in isolation.
 */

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
 * @param locale - BCP 47 tag from `<LocaleProvider>`; `undefined` falls back to
 * the runtime locale, which is what a chart outside a provider gets.
 * @param timeZone - IANA zone from `<LocaleProvider>` that the dates read in;
 * `undefined` falls back to the runtime zone, as with the locale.
 * @param times - The instant of each row on a time axis, which the readout
 * reads its time fields from. Absent off a time axis.
 * @internal
 */
export function resolveCategories<T>(
	data: T[],
	xKey: (keyof T & string) | undefined,
	timeAxis: boolean,
	formatCategory: ((value: unknown) => string) | undefined,
	locale: string | undefined,
	timeZone: string | undefined,
	times: readonly (number | null)[] = [],
): ResolvedCategories {
	const rawValues = xKey ? data.map((datum) => datum[xKey]) : []

	const categoryFormat =
		formatCategory ??
		(timeAxis
			? timeCategory(locale, times, timeZone)
			: (dateCategoryFormat(rawValues, undefined, locale, timeZone) ?? undefined))

	const rawCategories = rawValues.map(String)

	return {
		// Without a formatter the labels *are* the raw categories; one pass, one array.
		categories: categoryFormat ? rawValues.map(categoryFormat) : rawCategories,
		rawCategories,
	}
}
