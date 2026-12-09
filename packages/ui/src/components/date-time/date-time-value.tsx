'use client'

import { useLocale } from '../../providers/locale/context'
import { useDateFormat } from '../../providers/locale/use-date-format'
import { getOrCompute } from '../../utilities/get-or-compute'
import type { DateTimeProps } from './date-time'
import { DateTimePending } from './date-time-pending'

/** Props for {@link DateTimeValue}: the props of `DateTime` with a raw `value`. */
type DateTimeValueProps = Omit<DateTimeProps, 'value'> & { value: Date | string | number }

/**
 * The formatter of each skeleton text, by its locale, its zone, and its
 * options. A new `Intl.DateTimeFormat` costs much more than a call of `format`.
 * A table can show a raw value in each row of the server render and of the
 * hydration render, so this map keeps one formatter for each key.
 */
const pendingFormatters = new Map<string, Intl.DateTimeFormat>()

/**
 * The text of `date` in `locale`, in the zone of the format, else `timeZone`,
 * else the zone of the runtime. It gives the skeleton of a raw value its size.
 */
function pendingText(
	date: Date,
	locale: string | undefined,
	format: Intl.DateTimeFormatOptions,
	timeZone: string | undefined,
): string {
	const zone = format.timeZone ?? timeZone

	const key = JSON.stringify([locale, zone, format])

	return getOrCompute(
		pendingFormatters,
		key,
		() => new Intl.DateTimeFormat(locale, { ...format, timeZone: zone }),
	).format(date)
}

/**
 * The client leaf of `DateTime` for a raw `value`. The browser writes the text
 * after hydration, in the locale and the zone of `useDateFormat`. The server
 * render and the hydration render show a skeleton that holds the text of the
 * locale as text that does not show (`DateTimePending`). The server does not
 * know the zone of the reader, so the skeleton text can name another day or
 * hour, with about the same width. An invalid `value` renders an empty `<span>`.
 *
 * @internal
 */
export function DateTimeValue({ value, format, className, ...props }: DateTimeValueProps) {
	const formatter = useDateFormat(format)

	const { locale, dateFormat, timeZone } = useLocale()

	const date = new Date(value)

	if (Number.isNaN(date.getTime())) {
		return <span data-slot="date-time" className={className} {...props} />
	}

	return (
		<time data-slot="date-time" dateTime={date.toISOString()} className={className} {...props}>
			{formatter === undefined ? (
				<DateTimePending>
					{pendingText(date, locale, format ?? dateFormat ?? {}, timeZone)}
				</DateTimePending>
			) : (
				formatter.format(date)
			)}
		</time>
	)
}
