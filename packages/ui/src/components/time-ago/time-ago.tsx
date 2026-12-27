'use client'

import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { inLocale } from '../../primitives/intl/intl-language'
import { useLocale } from '../../providers/locale/context'
import { k } from '../../recipes/kata/time-ago'
import type { TimeAgoText } from '../../server/time-ago-text'
import { Placeholder } from '../placeholder'
import { Tooltip } from '../tooltip'
import type { TooltipProp } from '../tooltip/tooltip-prop'
import { useTimeAgoRelativeTime } from './use-time-ago-relative-time'

/** Props for {@link TimeAgo}: the `value` to age plus `formatValue`/`locale`/`interval` overrides over the `<time>` surface. */
export type TimeAgoProps = TooltipProp &
	Omit<ComponentProps<'time'>, 'dateTime' | 'children' | 'title'> & {
		/**
		 * The instant to age: a `Date`, an ISO string, or a timestamp in
		 * milliseconds, as on `DateTime`. A `TimeAgoText` from `formatTimeAgoText`
		 * in `ui/server` gives the text that the server wrote and the texts that
		 * hold its width. While it is in the locale of the `TimeAgo`, the first
		 * paint shows the text at its final width.
		 */
		value: Date | string | number | TimeAgoText
		/**
		 * Makes the text in place of the default `Intl.RelativeTimeFormat` output.
		 * It gets the age in milliseconds (negative for the past), the current time,
		 * and the parsed `value`. With a `TimeAgoText` value, give the same function
		 * to `formatTimeAgoText`, and write the text from the age alone.
		 */
		formatValue?: (diffMs: number, now: Date, then: Date) => string
		/**
		 * Locale for the default formatter. Resolution order: explicit prop, then
		 * enclosing `LocaleProvider`, then the runtime default.
		 *
		 * @defaultValue The locale of the enclosing `LocaleProvider`, or the runtime default without one.
		 */
		locale?: string
		/**
		 * Refresh cadence in ms, or `'auto'` to step coarser as the timestamp ages.
		 * A number clamps to the range from 250 ms to 2^31 − 1 ms, the largest delay
		 * that a browser timer keeps, so `Infinity` refreshes at that maximum. `NaN`
		 * steps the same as `'auto'`.
		 * @defaultValue 'auto'
		 */
		interval?: number | 'auto'
	}

/** Whether `value` is the text that a server wrote. */
function isServerText(value: TimeAgoProps['value']): value is TimeAgoText {
	return typeof value === 'object' && !(value instanceof Date)
}

/**
 * A relative time, such as "5 minutes ago", that updates itself. It renders a
 * `<time>` element. Formats via `Intl.RelativeTimeFormat`, and falls back to a
 * plain `<span>` for invalid dates. It steps its refresh `interval` coarser as
 * the value ages. The default text gives the count of elapsed units, such as
 * "1 day ago" and not "yesterday", or "now" at zero.
 *
 * To show the absolute time in a tooltip, pass it as `tooltip`. The `<time>`
 * element takes no focus of its own, so the tooltip opens on a pointer hover
 * only.
 *
 * @remarks
 * Client-only clock. With a raw `value`, the first render on both server and
 * client puts a skeleton line in the `<time>`, because only the browser of the
 * reader knows the current time. The line has the line height of the inherited
 * text, so the row keeps its height. Its width is an estimate, so the text
 * after the mount can be a little wider or narrower. A `TimeAgoText` value
 * from `formatTimeAgoText` in the locale of the `TimeAgo` shows the text of
 * the server from the first paint, over the texts of its sizer, which hold the
 * width. A text in another locale, or a `TimeAgo` with no locale, gets the
 * skeleton of a raw value. The text then refreshes
 * on the resolved interval.
 *
 * Hydration is deterministic only when `value` is the same value on the server
 * and on the client, because `dateTime` comes from `value`. A `value` that render
 * reads from `Date.now()` gives a hydration mismatch. Read the current time in
 * an effect, or pass a fixed timestamp.
 */
export function TimeAgo({
	value,
	formatValue,
	locale,
	interval = 'auto',
	className,
	tooltip,
	...props
}: TimeAgoProps) {
	const ambient = useLocale()

	const resolvedLocale = locale ?? ambient.locale

	const written = isServerText(value)

	// A text in another locale, such as after the reader picks a language,
	// does not show, and its sizer does not hold the width.
	const server = written && inLocale(value, resolvedLocale) ? value : undefined

	const { then, valid, pending, text } = useTimeAgoRelativeTime({
		value: written ? value.at : value,
		formatValue,
		locale: resolvedLocale,
		interval,
		serverText: server?.text,
	})

	// An invalid date has no machine-readable timestamp; renders a plain <span>
	// rather than an empty <time> with no dateTime.
	if (!valid) return <span data-slot="time-ago" className={className} {...props} />

	// A text of the server stacks over its sizer, which holds the width of each
	// text that the clock of the reader can write next.
	let content: ReactNode = text

	if (pending) {
		content = <Placeholder as="span" className={k.skeleton.line} />
	} else if (server) {
		content = (
			<>
				{server.sizer.map((sizer) => (
					<span key={sizer} aria-hidden className={cn(k.cell, k.sizer)}>
						{sizer}
					</span>
				))}
				<span className={cn(k.cell)}>{text}</span>
			</>
		)
	}

	return (
		<Tooltip content={tooltip}>
			<time
				data-slot="time-ago"
				dateTime={then.toISOString()}
				className={cn(k({ pending, sized: server !== undefined }).base, className)}
				{...props}
			>
				{content}
			</time>
		</Tooltip>
	)
}
