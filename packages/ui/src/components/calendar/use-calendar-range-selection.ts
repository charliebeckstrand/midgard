'use client'

import { useCallback, useReducer } from 'react'
import { calendarRangeReducer, initialCalendarRangeState } from './calendar-range-reducer'
import { orderDates } from './calendar-utilities'

/**
 * The rules that turn presses and hovers of the days into a range. The first
 * press pins the start, and a hover or a focus of a day previews the end. The
 * second press gives the range in day order, and pins its end. The band then
 * stays as it is until `reset` or the next press, which starts a new range.
 * DatePicker resets at its next open, so the band stays through the exit
 * animation, and {@link CalendarRange} resets at the commit.
 *
 * `moveEnd` starts a pick that moves one end of a range. It pins the other end,
 * so the first press gives the range. The band shows the range as it is until a
 * hover or a focus previews the moved end. When the other end has no day, the
 * calendar shows the lone day, and the pick takes the two presses of a new range.
 *
 * @param value - The committed range, which the endpoints show while no pick runs.
 * @returns `rangeStart`, the start that the first press pinned, or `null` while
 * no pick runs and while `moveEnd` moves an end. `finished` tells that the last
 * press gave a new range, which the endpoints still show.
 * `select` takes a press, and gives the range when the press ends the pick, else
 * `null`. `reset` clears the pick. `endpoints` holds the `rangeStart`,
 * `rangeEnd`, `hoverDate`, `entryDate`, and `onHoverDateChange` props of
 * {@link CalendarRangeInternal}.
 * @internal
 */
export function useCalendarRangeSelection(value: readonly [Date, Date] | null | undefined) {
	const [state, dispatch] = useReducer(calendarRangeReducer, initialCalendarRangeState)

	const { rangeStart, hoverDate, moving, finished } = state

	const reset = useCallback(() => {
		dispatch({ type: 'reset' })
	}, [])

	const moveEnd = useCallback((fixed: Date | null, from: Date | null) => {
		dispatch({ type: 'moveEnd', fixed, from })
	}, [])

	const onHoverDateChange = useCallback(
		(date: Date | null) => dispatch({ type: 'hover', date }),
		[],
	)

	const select = useCallback(
		(date: Date): [Date, Date] | null => {
			if (rangeStart === null || finished) {
				dispatch({ type: 'startRange', date })

				return null
			}

			dispatch({ type: 'pinEndpoint', date })

			return orderDates(rangeStart, date)
		},
		[rangeStart, finished],
	)

	const pick = rangeStart !== null || moving !== null

	return {
		rangeStart: moving || finished ? null : rangeStart,
		finished,
		select,
		moveEnd,
		reset,
		endpoints: {
			// A move shows the days of the move only, not the committed range.
			rangeStart: pick ? rangeStart : (value?.[0] ?? null),
			rangeEnd: pick ? (moving?.from ?? null) : (value?.[1] ?? null),
			hoverDate: rangeStart !== null ? hoverDate : null,
			entryDate: moving?.from ?? null,
			onHoverDateChange,
		},
	}
}
