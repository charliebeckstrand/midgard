import type { ComponentProps } from 'react'
import type { DateText } from '../../server/date-text'
import { DateTimeValue } from './date-time-value'

/** Whether `value` is the text that a server wrote. */
function isDateText(value: DateTimeProps['value']): value is DateText {
	return typeof value === 'object' && !(value instanceof Date)
}

/** Props for {@link DateTime}: the `value` to show and its `format`, over the `<time>` surface. */
export type DateTimeProps = Omit<ComponentProps<'time'>, 'dateTime' | 'children'> & {
	/**
	 * The instant to show: a `Date`, an ISO string, or a timestamp in
	 * milliseconds. A `DateText` from `formatDateText` in `ui/server` gives the
	 * text that the server wrote, and the component shows that text in each
	 * render.
	 */
	value: Date | string | number | DateText
	/**
	 * `Intl.DateTimeFormat` options. A `timeZone` here sets the zone for all
	 * renders.
	 *
	 * @defaultValue The `dateFormat` of the enclosing `LocaleProvider`, or the `Intl` default without one.
	 */
	format?: Intl.DateTimeFormatOptions
}

/**
 * A date or a time, written in the locale of the nearest `LocaleProvider`. It
 * renders a `<time>` element.
 *
 * A `DateText` value from `formatDateText` in `ui/server` shows the text that
 * the server wrote, in each render, with no skeleton, and `format` does not
 * apply. This branch reads no context, so the text is in the first paint and
 * its width does not change after hydration.
 *
 * A raw value follows the rules of `useDateFormat`: a `timeZone` in `format`,
 * else the zone of the provider, else the zone of the reader. When the provider
 * sets the `locale` and a zone is set, the server render shows the text. Else
 * the server does not know the locale or the zone of the reader: the server
 * render and the hydration render put a skeleton in the `<time>`, and the
 * browser writes the text after hydration. An invalid raw value renders an empty
 * `<span>`.
 *
 * @remarks Static leaf: renders in React Server Components. The raw value
 * branch is a client leaf, so a server page shows a date with no client
 * wrapper of its own.
 *
 * The text of `Intl` comes from the date data of the JavaScript engine, and
 * two engines can write different text for one format, such as Node on the
 * server and Safari in the browser. The `<time>` of a raw value keeps the text
 * of the server through hydration, so React does not render the tree again,
 * and the text stays until the value or the format changes. The skeleton holds
 * the text of the locale as text that does not show, so it has about the width
 * of the text that replaces it.
 *
 * @example
 * ```tsx
 * // A server loader writes the text: formatDateText(user.created_at, { dateStyle: 'medium', timeZone: 'UTC' })
 * <DateTime value={createdText} />
 *
 * // A raw value in a set zone, under a provider locale: the text from the first paint.
 * <DateTime value={race.polls_close} format={{ timeStyle: 'short', timeZone: 'America/Chicago' }} />
 *
 * // A raw value in the zone of the reader: a skeleton, then the text in the browser after hydration.
 * <DateTime value={user.created_at} format={{ dateStyle: 'medium' }} />
 * ```
 */
export function DateTime({ value, format, ...props }: DateTimeProps) {
	if (!isDateText(value)) return <DateTimeValue value={value} format={format} {...props} />

	return (
		<time data-slot="date-time" dateTime={value.at} {...props}>
			{value.text}
		</time>
	)
}
