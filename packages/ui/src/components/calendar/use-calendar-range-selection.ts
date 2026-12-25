'use client'

import { useCallback, useReducer } from 'react'
import { calendarRangeReducer, initialCalendarRangeState } from './calendar-range-reducer'
import { orderDates, sameDay } from './calendar-utilities'

/** The end of `range` that stays when the end on `date` moves, or `undefined` when `date` is no end. */
function otherEnd(range: readonly [Date, Date], date: Date): Date | undefined {
	if (sameDay(date, range[1])) return range[0]

	return sameDay(date, range[0]) ? range[1] : undefined
}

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

	// A drag of an end of the committed range holds the other end. A press with no
	// drag starts a new range, on an end as on any other day.
	const pickUp = useCallback(
		(date: Date) => {
			const held = value && otherEnd(value, date)

			dispatch({ type: 'startRange', date: held ?? date })

			// The band stays until the end moves.
			if (held) dispatch({ type: 'hover', date })
		},
		[value],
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
		pickUp,
		reset,
		endpoints: {
			rangeStart: rangeStart ?? value?.[0] ?? null,
			rangeEnd: rangeStart === null ? (value?.[1] ?? null) : null,
			hoverDate: rangeStart !== null ? hoverDate : null,
			onHoverDateChange,
		},
	}
}
