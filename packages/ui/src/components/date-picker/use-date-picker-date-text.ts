import { useCallback, useState } from 'react'
import type { DateText } from '../../server/date-text'
import { sameDay } from '../calendar/calendar-utilities'
import { toUtcDay } from '../date-time/date-time-stand'

/** The first day and the last day of a value, both included. A date is a span of one day. @internal */
export type DateSpan = { from: Date; to: Date }

/**
 * The text that a server wrote for a span of the first value of a picker, from
 * its `dateText` prop. The text shows in the server render, in the hydration
 * render, and in each later render, so the first paint is final (CONVENTIONS
 * §3.13).
 *
 * A span has a text only while it is a span of the first value, day for day.
 * A new value gets its text from the browser. A text also applies only when
 * its `at` is the start of the span in UTC, because the server writes a day in
 * UTC. Thus a text for another day never shows.
 *
 * @param dateText - The text of the server: one `DateText`, or one for each span.
 * @param spans - The spans of the value in this render.
 * @returns The text of `span`, or `undefined` when the browser writes it.
 * @internal
 */
export function useDatePickerDateText(
	dateText: DateText | readonly DateText[] | undefined,
	spans: readonly DateSpan[],
): (span: DateSpan) => string | undefined {
	const [first] = useState(spans)

	return useCallback(
		(span: DateSpan) => {
			if (!first.some((day) => sameDay(day.from, span.from) && sameDay(day.to, span.to))) {
				return undefined
			}

			const at = toUtcDay(span.from).toISOString()

			const texts: readonly DateText[] = dateText === undefined ? [] : [dateText].flat()

			return texts.find((text) => text.at === at)?.text
		},
		[first, dateText],
	)
}
