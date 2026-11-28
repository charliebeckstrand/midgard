'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { useLocale } from '../../providers/locale/context'
import { k } from '../../recipes/kata/time-ago'
import { Placeholder } from '../placeholder'
import { TooltipWrap } from '../tooltip'
import type { TooltipProp } from '../tooltip/tooltip-prop'
import { useTimeAgoRelativeTime } from './use-time-ago-relative-time'

/** Props for {@link TimeAgo}: the `value` to age plus `formatValue`/`locale`/`interval` overrides over the `<time>` surface. */
export type TimeAgoProps = TooltipProp &
	Omit<ComponentProps<'time'>, 'dateTime' | 'children' | 'title'> & {
		/** The instant to age: a `Date`, an ISO string, or a timestamp in milliseconds, as on `DateTime`. */
		value: Date | string | number
		/**
		 * Makes the text in place of the default `Intl.RelativeTimeFormat` output.
		 * It gets the age in milliseconds (negative for the past), the current time,
		 * and the parsed `value`.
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

/**
 * A relative time, such as "5 minutes ago", that updates itself. It renders a
 * `<time>` element. Formats via `Intl.RelativeTimeFormat`, and falls back to a
 * plain `<span>` for invalid dates. It steps its refresh `interval` coarser as
 * the value ages.
 *
 * To show the absolute time in a tooltip, pass it as `tooltip`. The `<time>`
 * element takes no focus of its own, so the tooltip opens on a pointer hover
 * only.
 *
 * @remarks
 * Client-only clock. The first render on both server and client puts a
 * skeleton line in the `<time>`, because only the browser of the reader knows
 * the current time. The line has the line height of the inherited text, so the
 * row keeps its height. Its width is an estimate, so the text after the mount
 * can be a little wider or narrower. The text then refreshes on the resolved
 * interval.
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

	const { then, valid, pending, text } = useTimeAgoRelativeTime({
		value,
		formatValue,
		locale: locale ?? ambient.locale,
		interval,
	})

	// An invalid date has no machine-readable timestamp; renders a plain <span>
	// rather than an empty <time> with no dateTime.
	if (!valid) return <span data-slot="time-ago" className={className} {...props} />

	return (
		<TooltipWrap tooltip={tooltip} name={props['aria-label']}>
			<time
				data-slot="time-ago"
				dateTime={then.toISOString()}
				className={cn(k({ pending }).base, className)}
				{...props}
			>
				{pending ? <Placeholder as="span" className={k.skeleton.line} /> : text}
			</time>
		</TooltipWrap>
	)
}
