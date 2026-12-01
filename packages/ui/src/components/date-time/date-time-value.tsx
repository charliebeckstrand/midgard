'use client'

import { useLocale } from '../../providers/locale/context'
import { useDateFormat } from '../../providers/locale/use-date-format'
import type { DateTimeProps } from './date-time'
import { DateTimePending } from './date-time-pending'
import { standText } from './date-time-stand'

/** Props for {@link DateTimeValue}: the props of `DateTime` with a raw `value`. */
type DateTimeValueProps = Omit<DateTimeProps, 'value'> & { value: Date | string | number }

/**
 * The client leaf of `DateTime` for a raw `value`. The browser writes the text
 * after hydration, in the locale and the zone of `useDateFormat`. The server
 * render and the hydration render show a skeleton that holds `standText` as
 * text that does not show. An invalid `value` renders an empty `<span>`.
 *
 * @internal
 */
export function DateTimeValue({ value, format, className, ...props }: DateTimeValueProps) {
	const formatter = useDateFormat(format)

	const { dateFormat } = useLocale()

	const date = new Date(value)

	if (Number.isNaN(date.getTime())) {
		return <span data-slot="date-time" className={className} {...props} />
	}

	return (
		<time data-slot="date-time" dateTime={date.toISOString()} className={className} {...props}>
			{formatter === undefined ? (
				<DateTimePending>{standText(date, format ?? dateFormat ?? {})}</DateTimePending>
			) : (
				formatter.format(date)
			)}
		</time>
	)
}
