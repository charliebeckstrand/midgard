'use client'

import { useHydrated } from '../../hooks/use-hydrated'
import { useLocale } from '../../providers/locale/context'
import { getOrCompute } from '../../utilities/get-or-compute'
import type { DateTimeProps } from './date-time'
import { DateTimeText } from './date-time-text'

/** Props for {@link DateTimeValue}: the props of `DateTime` with a raw `value`. */
type DateTimeValueProps = Omit<DateTimeProps, 'value'> & { value: Date | string | number }

/**
 * The formatter of each date text, by its locale, its zone, and its options. A
 * new `Intl.DateTimeFormat` costs much more than a call of `format`. A table
 * can show a raw value in each row of the server render and of the hydration
 * render, so this map keeps one formatter for each key.
 */
const formatters = new Map<string, Intl.DateTimeFormat>()

/** The formatter of `format` in `locale` and in `zone`, else in the zone of the runtime. */
function getFormatter(
	locale: string | undefined,
	format: Intl.DateTimeFormatOptions,
	zone: string | undefined,
): Intl.DateTimeFormat {
	return getOrCompute(
		formatters,
		JSON.stringify([locale, zone, format]),
		() => new Intl.DateTimeFormat(locale, { ...format, timeZone: zone }),
	)
}

/**
 * The client leaf of `DateTime` for a raw `value`. The locale and the zone of
 * the text follow the rules of `useDateFormat`. An invalid `value` renders an
 * empty `<span>`.
 *
 * When the provider sets the locale and a zone is set, the server writes the
 * date as the reader sees it, so the server render shows the text
 * (`DateTimeText`). Else the server does not know the locale or the zone of
 * the reader: the server render and the hydration render show a skeleton, and
 * the browser writes the text after hydration.
 *
 * @internal
 */
export function DateTimeValue({ value, format, className, ...props }: DateTimeValueProps) {
	const { locale, dateFormat, timeZone } = useLocale()

	const hydrated = useHydrated()

	const date = new Date(value)

	if (Number.isNaN(date.getTime())) {
		return <span data-slot="date-time" className={className} {...props} />
	}

	const resolved = format ?? dateFormat ?? {}

	const zone = resolved.timeZone ?? timeZone

	const text = getFormatter(locale, resolved, zone).format(date)

	const known = locale !== undefined && zone !== undefined

	return (
		<time data-slot="date-time" dateTime={date.toISOString()} className={className} {...props}>
			<DateTimeText pending={!known && !hydrated}>{text}</DateTimeText>
		</time>
	)
}
