import { getOrCompute } from './get-or-compute'

const formatters = new Map<string, Intl.DateTimeFormat>()

/**
 * The formatter of a locale and a format, made one time for each pair. A new
 * `Intl.DateTimeFormat` costs much more than a call of `format`, and a page can
 * write many dates in one format.
 *
 * @internal
 */
export function dateFormatter(
	locale: string | undefined,
	format: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
	return getOrCompute(
		formatters,
		JSON.stringify([locale, format]),
		() => new Intl.DateTimeFormat(locale, format),
	)
}
