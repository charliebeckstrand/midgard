'use client'

import { useCallback, useReducer } from 'react'
import { calendarRangeReducer, initialCalendarRangeState } from './calendar-range-reducer'
import { orderDates } from './calendar-utilities'

/**
 * The rules that turn presses and hovers of the days into a range. The first
 * press pins the start, and a hover or a focus of a day previews the end. The
 * second press gives the range in day order, and pins its end, so the band
 * stays as it is until `reset`. DatePicker resets when its popover ends its
 * exit animation, and {@link CalendarRange} resets at the commit.
 *
 * @param value - The committed range, which the endpoints show while no pick runs.
 * @returns `rangeStart`, the pinned start, or `null` while no pick runs.
 * `select` takes a press, and gives the range when the press ends the pick, else
 * `null`. `reset` clears the pick. `endpoints` holds the `rangeStart`,
 * `rangeEnd`, `hoverDate`, and `onHoverDateChange` props of `CalendarRange`.
 * @internal
 */
export function useCalendarRangeSelection(value: readonly [Date, Date] | null | undefined) {
	const [state, dispatch] = useReducer(calendarRangeReducer, initialCalendarRangeState)

	const { rangeStart, hoverDate } = state

	const reset = useCallback(() => {
		dispatch({ type: 'reset' })
	}, [])

	const onHoverDateChange = useCallback(
		(date: Date | null) => dispatch({ type: 'hover', date }),
		[],
	)

	const select = useCallback(
		(date: Date): [Date, Date] | null => {
			if (rangeStart === null) {
				dispatch({ type: 'startRange', date })

				return null
			}

			dispatch({ type: 'pinEndpoint', date })

			return orderDates(rangeStart, date)
		},
		[rangeStart],
	)

	return {
		rangeStart,
		select,
		reset,
		endpoints: {
			rangeStart: rangeStart ?? value?.[0] ?? null,
			rangeEnd: rangeStart === null ? (value?.[1] ?? null) : null,
			hoverDate: rangeStart !== null ? hoverDate : null,
			onHoverDateChange,
		},
	}
}
