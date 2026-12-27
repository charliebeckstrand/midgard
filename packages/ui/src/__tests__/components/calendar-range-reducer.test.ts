// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { CalendarRangeState } from '../../components/calendar/calendar-range-reducer'
import {
	calendarRangeReducer,
	initialCalendarRangeState,
} from '../../components/calendar/calendar-range-reducer'

const start = new Date(2024, 0, 1)

const end = new Date(2024, 0, 10)

const hover = new Date(2024, 0, 5)

describe('calendarRangeReducer', () => {
	it('exposes a sensible initial state', () => {
		expect(initialCalendarRangeState).toEqual({
			rangeStart: null,
			hoverDate: null,
			moving: null,
		})
	})

	it('reset returns to the initial state from any state', () => {
		const dirty: CalendarRangeState = {
			rangeStart: start,
			hoverDate: hover,
			moving: null,
		}

		expect(calendarRangeReducer(dirty, { type: 'reset' })).toEqual({
			rangeStart: null,
			hoverDate: null,
			moving: null,
		})
	})

	it('startRange seeds rangeStart and clears hoverDate', () => {
		const seeded = calendarRangeReducer(
			{ rangeStart: null, hoverDate: hover, moving: null },
			{ type: 'startRange', date: start },
		)

		expect(seeded.rangeStart).toBe(start)

		expect(seeded.hoverDate).toBeNull()
	})

	it('pinEndpoint stores the date as hoverDate without touching rangeStart', () => {
		const next = calendarRangeReducer(
			{ rangeStart: start, hoverDate: null, moving: null },
			{ type: 'pinEndpoint', date: end },
		)

		expect(next.rangeStart).toBe(start)

		expect(next.hoverDate).toBe(end)
	})

	it('hover updates only hoverDate', () => {
		const next = calendarRangeReducer(
			{ rangeStart: start, hoverDate: null, moving: null },
			{ type: 'hover', date: hover },
		)

		expect(next).toEqual({ rangeStart: start, hoverDate: hover, moving: null })
	})

	it('hover with null clears hoverDate', () => {
		const next = calendarRangeReducer(
			{ rangeStart: start, hoverDate: hover, moving: null },
			{ type: 'hover', date: null },
		)

		expect(next.hoverDate).toBeNull()
	})

	it('hover keeps the state before the first endpoint', () => {
		const state: CalendarRangeState = { rangeStart: null, hoverDate: null, moving: null }

		expect(calendarRangeReducer(state, { type: 'hover', date: hover })).toBe(state)
	})

	it('hover keeps the state for the same day', () => {
		const state: CalendarRangeState = { rangeStart: start, hoverDate: hover, moving: null }

		const sameDay = new Date(2024, 0, 5, 12)

		expect(calendarRangeReducer(state, { type: 'hover', date: sameDay })).toBe(state)

		const cleared: CalendarRangeState = { rangeStart: start, hoverDate: null, moving: null }

		expect(calendarRangeReducer(cleared, { type: 'hover', date: null })).toBe(cleared)
	})

	it('moveEnd pins the end that stays, and a hover keeps the day that moves', () => {
		const moved = calendarRangeReducer(
			{ rangeStart: null, hoverDate: hover, moving: null },
			{ type: 'moveEnd', fixed: end, from: start },
		)

		expect(moved).toEqual({ rangeStart: end, hoverDate: null, moving: { from: start } })

		expect(calendarRangeReducer(moved, { type: 'hover', date: hover })).toEqual({
			rangeStart: end,
			hoverDate: hover,
			moving: { from: start },
		})

		expect(calendarRangeReducer(moved, { type: 'reset' })).toBe(initialCalendarRangeState)
	})
})
