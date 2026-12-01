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
 * else the zone of the provider, else the zone of the reader. The browser
 * writes the text, after hydration. The server render and the hydration render
 * put a skeleton in the `<time>`. An invalid raw value renders an empty
 * `<span>`.
 *
 * @remarks Static leaf: renders in React Server Components. The raw value
 * branch is a client leaf, so a server page shows a date with no client
 * wrapper of its own.
 *
 * The text of `Intl` comes from the date data of the JavaScript engine, and
 * two engines can write different text for one format, such as Node on the
 * server and Safari in the browser. So the text of a raw value waits for the
 * browser also when the zone is set. Text from the server would differ from
 * the text of the hydration render in such a browser, and React would then
 * render the tree again from the start. The skeleton has about the length of
 * the text that replaces it (see `standText`), but the real text can have
 * another width, so the line can reflow after hydration. A page that must
 * paint a date in its first frame, with a stable width, writes it with
 * `formatDateText` on the server and passes the `DateText`.
 *
 * @example
 * ```tsx
 * // A server loader writes the text: formatDateText(user.created_at, { dateStyle: 'medium', timeZone: 'UTC' })
 * <DateTime value={createdText} />
 *
 * // A raw value: a skeleton, then the text in the browser after hydration.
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
