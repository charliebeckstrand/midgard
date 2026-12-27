import { sameDayOrEmpty } from './calendar-utilities'

/**
 * In-progress range selection: the pinned first endpoint, and the hovered or
 * focused second endpoint that previews the span.
 * The committed `[Date, Date]` lives in the value of the owner, not here.
 *
 * While the reader moves one end of a range, `rangeStart` holds the end that
 * stays, and `moving` holds the day that the other end moves from. That day is
 * `null` when the other end has no day yet. With no end that stays, `rangeStart`
 * is `null`, and the next press starts a new range.
 *
 * `finished` tells that the last press gave a new range, so the next press
 * starts another one. The press of a move does not finish it, because the next
 * press moves the same end again.
 *
 * @internal
 */
export type CalendarRangeState = {
	rangeStart: Date | null
	hoverDate: Date | null
	moving: { from: Date | null } | null
	finished: boolean
}

/**
 * Transitions for {@link calendarRangeReducer}. `pinEndpoint` and `hover`
 * both write `hoverDate`, because the second endpoint and its live preview are
 * the same field. `pinEndpoint` names the commit-time write that keeps the
 * span, as DatePicker does through the exit animation of its popover.
 *
 * @internal
 */
type CalendarRangeAction =
	| { type: 'reset' }
	| { type: 'startRange'; date: Date }
	| { type: 'moveEnd'; fixed: Date | null; from: Date | null }
	| { type: 'pinEndpoint'; date: Date }
	| { type: 'hover'; date: Date | null }

/** Advances the {@link CalendarRangeState} for a selection action. @internal */
export function calendarRangeReducer(
	state: CalendarRangeState,
	action: CalendarRangeAction,
): CalendarRangeState {
	switch (action.type) {
		case 'reset':
			return initialCalendarRangeState
		case 'startRange':
			return { ...state, rangeStart: action.date, hoverDate: null, moving: null, finished: false }
		case 'moveEnd':
			return {
				rangeStart: action.fixed,
				hoverDate: null,
				moving: { from: action.from },
				finished: false,
			}
		case 'pinEndpoint':
			return { ...state, hoverDate: action.date, finished: state.moving === null }
		case 'hover':
			// A hover before the first endpoint shows no band, a hover after a finished
			// range previews nothing, and a hover on the same day changes nothing. Each
			// keeps the state, so the picker does not render again for it.
			if (state.rangeStart === null || state.finished) return state

			if (sameDayOrEmpty(state.hoverDate, action.date)) return state

			return { ...state, hoverDate: action.date }
	}
}

/** Empty selection: no pinned start and no preview. @internal */
export const initialCalendarRangeState: CalendarRangeState = {
	rangeStart: null,
	hoverDate: null,
	moving: null,
	finished: false,
}
