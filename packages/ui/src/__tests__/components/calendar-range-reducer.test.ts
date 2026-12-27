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
			finished: false,
		})
	})

	it('reset returns to the initial state from any state', () => {
		const dirty: CalendarRangeState = {
			rangeStart: start,
			hoverDate: hover,
			moving: null,
			finished: false,
		}

		expect(calendarRangeReducer(dirty, { type: 'reset' })).toEqual({
			rangeStart: null,
			hoverDate: null,
			moving: null,
			finished: false,
		})
	})

	it('startRange seeds rangeStart and clears hoverDate', () => {
		const seeded = calendarRangeReducer(
			{ rangeStart: null, hoverDate: hover, moving: null, finished: false },
			{ type: 'startRange', date: start },
		)

		expect(seeded.rangeStart).toBe(start)

		expect(seeded.hoverDate).toBeNull()
	})

	it.each([
		{ type: 'startRange', date: start },
		{ type: 'moveEnd', fixed: end, from: null },
	] as const)('$type clears the last move and the finished range', (action) => {
		const dirty: CalendarRangeState = {
			rangeStart: start,
			hoverDate: end,
			moving: { from: start },
			finished: true,
		}

		expect(calendarRangeReducer(dirty, action)).toEqual(
			calendarRangeReducer(initialCalendarRangeState, action),
		)
	})

	it('pinEndpoint ends the pick with the date as hoverDate, and keeps rangeStart', () => {
		const next = calendarRangeReducer(
			{ rangeStart: start, hoverDate: null, moving: null, finished: false },
			{ type: 'pinEndpoint', date: end },
		)

		expect(next.rangeStart).toBe(start)

		expect(next.hoverDate).toBe(end)

		expect(next.finished).toBe(true)
	})

	it('hover keeps the state after a finished range', () => {
		const state: CalendarRangeState = {
			rangeStart: start,
			hoverDate: end,
			moving: null,
			finished: true,
		}

		expect(calendarRangeReducer(state, { type: 'hover', date: hover })).toBe(state)
	})

	it('hover updates only hoverDate', () => {
		const next = calendarRangeReducer(
			{ rangeStart: start, hoverDate: null, moving: null, finished: false },
			{ type: 'hover', date: hover },
		)

		expect(next).toEqual({ rangeStart: start, hoverDate: hover, moving: null, finished: false })
	})

	it('hover with null clears hoverDate', () => {
		const next = calendarRangeReducer(
			{ rangeStart: start, hoverDate: hover, moving: null, finished: false },
			{ type: 'hover', date: null },
		)

		expect(next.hoverDate).toBeNull()
	})

	it('hover keeps the state before the first endpoint', () => {
		const state: CalendarRangeState = {
			rangeStart: null,
			hoverDate: null,
			moving: null,
			finished: false,
		}

		expect(calendarRangeReducer(state, { type: 'hover', date: hover })).toBe(state)
	})

	it('hover keeps the state for the same day', () => {
		const state: CalendarRangeState = {
			rangeStart: start,
			hoverDate: hover,
			moving: null,
			finished: false,
		}

		const sameDay = new Date(2024, 0, 5, 12)

		expect(calendarRangeReducer(state, { type: 'hover', date: sameDay })).toBe(state)

		const cleared: CalendarRangeState = {
			rangeStart: start,
			hoverDate: null,
			moving: null,
			finished: false,
		}

		expect(calendarRangeReducer(cleared, { type: 'hover', date: null })).toBe(cleared)
	})

	it('moveEnd pins the end that stays, and a hover keeps the day that moves', () => {
		const moved = calendarRangeReducer(
			{ rangeStart: null, hoverDate: hover, moving: null, finished: false },
			{ type: 'moveEnd', fixed: end, from: start },
		)

		expect(moved).toEqual({
			rangeStart: end,
			hoverDate: null,
			moving: { from: start },
			finished: false,
		})

		expect(calendarRangeReducer(moved, { type: 'hover', date: hover })).toEqual({
			rangeStart: end,
			hoverDate: hover,
			moving: { from: start },
			finished: false,
		})

		expect(calendarRangeReducer(moved, { type: 'reset' })).toBe(initialCalendarRangeState)
	})
})
