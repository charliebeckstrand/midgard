'use client'

import { useCallback, useState } from 'react'
import { fromCalendarDate, toCalendarDate } from '../../core/iso-day'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { useHydrated } from '../../hooks/use-hydrated'
import { useReportedChange } from '../../hooks/use-reported-change'
import { useStableEvent } from '../../hooks/use-stable-event'
import { firstOfMonth, sameInstant, stepDay } from './calendar-utilities'

/** First of the month that holds `date`. @internal */
function toMonth(date: Date): Date {
	return firstOfMonth(date.getFullYear(), date.getMonth())
}

/** Options for {@link useCalendarMonth}: the resolved `value`, which also seeds the view, the roving-focus grid date that pulls the view along, and the month props of the calendar. @internal */
type CalendarMonthOptions = {
	value: Date | null | undefined
	activeGridDate: Date | null
	/** The month of a controlled view: any day of it. */
	month?: Date
	/** The first month of an uncontrolled view: any day of it. It wins over `value` as the seed. */
	defaultMonth?: Date
	onMonthChange?: (month: Date) => void
	/** How many months the view shows from its month on. A date in one of them does not move the view. */
	months?: number
}

/** The `value` and the roved grid date that the view last followed. @internal */
type CalendarMonthAnchors = {
	value: Date | null | undefined
	activeGridDate: Date | null
}

/**
 * The first of the month `delta` months from `month`. Past year 1 or year 9999
 * it returns `month` itself, so a step at a limit changes no state and reports
 * nothing.
 *
 * @internal
 */
function stepMonth(month: Date, delta: number): Date {
	const moved = stepDay(toCalendarDate(month), { months: delta })

	return moved ? fromCalendarDate(moved) : month
}

/** Whether a view of `months` months from the month of `viewDate` shows the month of `date`. @internal */
export function showsMonth(date: Date, viewDate: Date, months = 1): boolean {
	const ahead =
		(date.getFullYear() - viewDate.getFullYear()) * 12 + date.getMonth() - viewDate.getMonth()

	return ahead >= 0 && ahead < months
}

/** The month that `date` moves the view to, or `null` when the view shows it already. @internal */
function reanchor(date: Date | null | undefined, viewDate: Date, months = 1): Date | null {
	return !date || showsMonth(date, viewDate, months) ? null : toMonth(date)
}

/**
 * Owns the calendar's `viewDate`, the month/year currently rendered. It also owns
 * the rules that re-anchor it when `value` or the `active` grid date moves to a
 * different month. The re-anchor happens during render, from the anchors of the
 * last render in state, not in a `useEffect`; it costs no extra commit.
 *
 * @returns `viewDate` (first of the rendered month), its `year`/`month`
 * (0-based), and the `prevMonth`/`nextMonth`/`navigateTo` view steppers. The
 * steppers keep their identity. In an uncontrolled view, each step applies to
 * the last one, so two calls in one event move two months. `shown` tells
 * whether the markup can show the month.
 * @remarks A clock-seeded view (no `value`) reads the
 * clock of the side that renders it. Across a timezone offset at a month
 * boundary, the server and the client can read different months. Thus `shown`
 * is `false` on the server and in the hydration render, and the caller must
 * draw no month there. It is `true` in the render after hydration, which shows
 * the month of the client clock. A render that does not hydrate, such as a
 * popover that mounts on the client, gets `true` at once. It shows the month in
 * its first commit.
 *
 * A seeded view (a `month`, a `defaultMonth`, or a `value`) is `shown` on the
 * server too. Each side reads the month of the seed in its own zone, so the
 * caller must build the seed from local parts. Then the two sides read the
 * same month.
 *
 * A `month` controls the view. The view then shows that month, and the
 * owner moves it. A step, `navigateTo`, or a re-anchor writes no state, and
 * `onMonthChange` asks the owner for the next month. A step applies to the
 * shown month, so the owner that refuses a step gets the same request again.
 * A `value` or a grid date that moves to another month does not move a
 * controlled view: the owner of the view moves it.
 */
export function useCalendarMonth({
	value,
	activeGridDate,
	month: monthProp,
	defaultMonth,
	onMonthChange,
	months = 1,
}: CalendarMonthOptions) {
	const controlled = useControlledLatch(monthProp)

	const seed = monthProp ?? defaultMonth ?? value

	// The hydration render seeds from the client clock, so the state holds the
	// month of the client from the start. Only the markup waits for hydration, as
	// the sibling `today` does. The month in state does not change when the
	// markup shows it, so nothing reports or announces it.
	const [viewDate, setViewDate] = useState(() => toMonth(seed ?? new Date()))

	// A controlled view follows the owner. The adjustment runs during render, so
	// no commit shows the month of the last render.
	const ownedMonth = controlled ? reanchor(monthProp, viewDate) : null

	if (ownedMonth) setViewDate(ownedMonth)

	const hydrated = useHydrated()

	const shown = hydrated || seed != null

	const year = viewDate.getFullYear()

	const month = viewDate.getMonth()

	// An uncontrolled view stores the move, and a controlled view asks its owner
	// for it.
	const moveView = useStableEvent((update: (prev: Date) => Date) => {
		if (!controlled) {
			setViewDate(update)

			return
		}

		const next = update(viewDate)

		if (!sameInstant(next, viewDate)) onMonthChange?.(next)
	})

	const prevMonth = useCallback(() => {
		moveView((prev) => stepMonth(prev, -1))
	}, [moveView])

	const nextMonth = useCallback(() => {
		moveView((prev) => stepMonth(prev, 1))
	}, [moveView])

	const navigateTo = useCallback(
		(y: number, m: number) => {
			moveView(() => firstOfMonth(y, m))
		},
		[moveView],
	)

	// The anchors live in state, not in a ref. A render that React discards
	// then discards its anchors too, and the React Compiler can compile the hook.
	const [anchors, setAnchors] = useState<CalendarMonthAnchors>({ value, activeGridDate })

	// A `value` moves when its instant changes, so a parent that passes an equal
	// `Date` again on each render keeps the view. The grid date moves on each new
	// object, because the parent sends one for each keyboard move. A move that
	// the parent clamps to the same day must still bring the roved day into view.
	const valueMoved = !sameInstant(anchors.value, value)

	const gridMoved = activeGridDate !== anchors.activeGridDate

	if (valueMoved || gridMoved) {
		setAnchors({ value, activeGridDate })

		// The value wins when both move to a different month.
		const next =
			(valueMoved ? reanchor(value, viewDate, months) : null) ??
			(gridMoved ? reanchor(activeGridDate, viewDate, months) : null)

		// The owner of a controlled view moves it.
		if (next && !controlled) setViewDate(next)
	}

	/*
	 * One report for each month the calendar renders, read from the committed
	 * `viewDate`.
	 *
	 * Four routes write that state: the two steppers, `navigateTo`, and the
	 * render-phase re-anchor. No single call site is the transition. The
	 * comparison uses the instant, not the identity, because `navigateTo` mints a
	 * fresh `Date` also when the reader picks the rendered month again. The mount
	 * reports nothing. The month that a clock-seeded view shows after hydration is
	 * part of the mount, so it reports nothing too. A controlled view moves only
	 * when its owner moves it, so it reports nothing back.
	 */
	useReportedChange(viewDate, controlled ? undefined : onMonthChange, sameInstant)

	return { viewDate, year, month, shown, prevMonth, nextMonth, navigateTo }
}
