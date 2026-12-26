'use client'

import type { ComponentProps, ReactNode, Ref, RefObject } from 'react'
import { useCallback } from 'react'
import type { ScaleStep } from '../../core/density/scale'
import { useControllable } from '../../hooks/use-controllable'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { scale } from '../../recipes/kata/calendar'
import { k } from '../../recipes/kata/calendar'
import { getOrCompute } from '../../utilities/get-or-compute'
import { useControlProps } from '../control/use-control-props'
import type { CalendarHandle } from './calendar'
import type {
	CalendarActive,
	CalendarDayContextValue,
	CalendarDayProps,
	CalendarInternalHandle,
} from './calendar-internal'
import { CalendarInternal } from './calendar-internal'
import { isBeforeDay, isBetween, orderDates, sameDay } from './calendar-utilities'
import { showsMonth } from './use-calendar-month'
import { useCalendarRangeSelection } from './use-calendar-range-selection'

/** Props for {@link CalendarRange}: the range value, the shown month, bounds, the disabled and read-only states, locale/size, `ref`, and the native `<div>` attributes of the root. */
export type CalendarRangeProps = Omit<
	ComponentProps<'div'>,
	'ref' | 'defaultValue' | 'onChange' | 'children'
> & {
	/**
	 * The selected range of a controlled calendar, as `[start, end]` in day
	 * order. `null` selects no day.
	 *
	 * @remarks As for `Calendar.value`, build each date from local parts on a
	 * page that renders on a server.
	 */
	value?: [Date, Date] | null
	/** The initially selected range of an uncontrolled calendar. It also seeds the month that the calendar shows first. */
	defaultValue?: [Date, Date]
	/**
	 * Fires when the second press of a pick selects a range, with the range in
	 * day order. A pick of the range that is already selected does not fire it.
	 */
	onValueChange?: (value: [Date, Date] | null) => void
	/**
	 * Fires when the reader presses a day, by pointer or by keyboard, with that
	 * day. It fires also on a second press of the same day. It is an event, not
	 * a change report, as `Calendar.onDayClick` is.
	 */
	onDayClick?: (date: Date) => void
	/**
	 * Disables the calendar. No day and no button of the header takes a press.
	 * The prop passes through to `<Calendar>`.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Shows the range and takes no press of a day. The reader can still move
	 * through the months and the days. The prop passes through to `<Calendar>`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/** The first day that a reader can select. The prop passes through to `<Calendar>`. */
	min?: Date
	/** The last day that a reader can select. The prop passes through to `<Calendar>`. */
	max?: Date
	/**
	 * Disables single days between `min` and `max`. A disabled day cannot be an
	 * end of the range, but the band can cross it. The prop passes through to
	 * `<Calendar>`.
	 */
	isDayDisabled?: (date: Date) => boolean
	/** The first of the month that a controlled calendar shows. The prop passes through to `<Calendar>`. */
	month?: Date
	/** The month that an uncontrolled calendar shows first. The prop passes through to `<Calendar>`. */
	defaultMonth?: Date
	/** Fires when the month of the grid changes, with the first of that month. The prop passes through to `<Calendar>`. */
	onMonthChange?: (month: Date) => void
	/** The imperative handle of the calendar (`CalendarHandle`). */
	ref?: Ref<CalendarHandle>
	/** Forwarded to `<Calendar>`. See its docs for the resolution chain. */
	locale?: string
	/**
	 * The density step, forwarded to `<Calendar>`. Omit it to take the step of
	 * the nearest density scope.
	 */
	size?: ScaleStep<typeof scale>
}

/**
 * Props for {@link CalendarRangeInternal}: the props of {@link CalendarRange},
 * and the endpoints, the preview, and the props of {@link CalendarInternal} by
 * which DatePicker steers the calendar.
 *
 * @internal
 */
export type CalendarRangeInternalProps = Omit<CalendarRangeProps, 'ref'> & {
	/**
	 * The first endpoint that a parent steers, as DatePicker does. The band is
	 * painted from here to the effective end. A parent that sets `rangeStart` or
	 * `rangeEnd` owns the pick. The calendar then keeps no pick of its own, it
	 * ignores `value` and `defaultValue`, and it shows `hoverDate` as the
	 * preview. Leave the two endpoints unset, and the calendar owns the pick.
	 */
	rangeStart?: Date | null
	/** The second endpoint that a parent steers; superseded by `hoverDate` while `rangeStart` and a preview are set. */
	rangeEnd?: Date | null
	/**
	 * Day under the pointer, used as the provisional end of the band before the
	 * second click commits `rangeEnd`. With no `rangeStart`, the calendar ignores
	 * it: the day is not an endpoint and is not selected. A disabled or read-only
	 * calendar also ignores it, because it takes no pick. A calendar that owns
	 * its pick ignores it, and previews the day under the pointer itself.
	 */
	hoverDate?: Date | null
	/**
	 * Fires when the pointer enters or leaves a day, with that day or `null`, so
	 * the parent can drive the `hoverDate` preview. It also fires with the day
	 * when the day gets DOM focus, so an arrow key previews the band too. A
	 * disabled or read-only calendar does not fire it.
	 */
	onHoverDateChange?: (date: Date | null) => void
	/**
	 * The endpoint that the reader moves, when a parent opens the calendar to
	 * move one end of a range. The calendar shows its month and puts the entry
	 * focus on it. Without it, `rangeStart` (else `rangeEnd`) has that role.
	 */
	entryDate?: Date | null
	/** The cell that a parent steers, or `null` while no cell is active. The prop passes through to `<Calendar>`. */
	active?: CalendarActive | null
	/** Element that holds the footer controls. The prop passes through to `<Calendar>`. */
	footerRef?: RefObject<HTMLElement | null>
	/** Id for the day listbox, which also gives each day its id. The prop passes through to `<Calendar>`. */
	listboxId?: string
	/** How many months show, side by side. The prop passes through to `<Calendar>`. @defaultValue 1 */
	months?: 1 | 2
	/** The imperative handle of the calendar (`CalendarInternalHandle`). */
	ref?: Ref<CalendarInternalHandle>
}

/**
 * Range-painting flags for a single day cell: which endpoint it is, whether it
 * sits inside the range, and which visual edge (honoring reversed ranges).
 *
 * @internal
 */
function getDayFlags(
	date: Date,
	rangeStart: Date | null | undefined,
	effectiveEnd: Date | null | undefined,
): { isEdge: boolean; isInnerRange: boolean; isStartEdge: boolean; isEndEdge: boolean } {
	const isEdge =
		(rangeStart != null && sameDay(date, rangeStart)) ||
		(effectiveEnd != null && sameDay(date, effectiveEnd))

	if (rangeStart == null || effectiveEnd == null) {
		return { isEdge, isInnerRange: false, isStartEdge: false, isEndEdge: false }
	}

	// The earlier endpoint is the start edge, in either selection order.
	const [first, last] = orderDates(rangeStart, effectiveEnd)

	// A range of one day has no band, so its cell keeps each corner round.
	const spans = isBeforeDay(first, last)

	return {
		isEdge,
		isInnerRange: isBetween(date, first, last),
		isStartEdge: spans && sameDay(date, first),
		isEndEdge: spans && sameDay(date, last),
	}
}

/**
 * The enter handler of each rendered day, for each `onHoverDateChange`. The inner map
 * keys each handler on the `Date` of its cell, not on the day number. The
 * calendar keeps one `Date` for each day while it renders that month. When the
 * month leaves the view, its `Date`s and their handlers go too.
 */
const enterHandlers = new WeakMap<(date: Date | null) => void, WeakMap<Date, () => void>>()

/** The leave handler, for each `onHoverDateChange`. */
const leaveHandlers = new WeakMap<(date: Date | null) => void, () => void>()

/**
 * The hover handlers of a day cell. Each handler keeps its identity for the same
 * `onHoverDateChange` and the same day while that month renders. A memoized cell then
 * holds when the band moves past it. The focus of a day also reports it, so
 * an arrow key previews the band as the pointer does. A blur reports nothing:
 * the next focus or hover replaces the preview.
 */
function hoverHandlers(
	onHoverDateChange: ((date: Date | null) => void) | undefined,
	date: Date,
): Pick<CalendarDayProps, 'onMouseEnter' | 'onMouseLeave' | 'onFocus'> {
	if (!onHoverDateChange) return {}

	const byDay = getOrCompute(
		enterHandlers,
		onHoverDateChange,
		() => new WeakMap<Date, () => void>(),
	)

	const enter = getOrCompute(byDay, date, (day) => () => onHoverDateChange(day))

	return {
		onMouseEnter: enter,
		onMouseLeave: getOrCompute(leaveHandlers, onHoverDateChange, (report) => () => report(null)),
		onFocus: enter,
	}
}

/** Whether two ranges hold the same days. @internal */
function sameRange(a: readonly [Date, Date], b: readonly [Date, Date]): boolean {
	return sameDay(a[0], b[0]) && sameDay(a[1], b[1])
}

/**
 * Whether `date` is in the committed range: from `rangeStart` to `rangeEnd`,
 * the two days included. With no `rangeEnd`, only `rangeStart` is in it. The
 * `hoverDate` preview is not part of it.
 *
 * @internal
 */
function isCommitted(
	date: Date,
	rangeStart: Date | null | undefined,
	rangeEnd: Date | null | undefined,
): boolean {
	if (rangeStart == null) return rangeEnd != null && sameDay(date, rangeEnd)

	if (rangeEnd == null) return sameDay(date, rangeStart)

	return (
		sameDay(date, rangeStart) || sameDay(date, rangeEnd) || isBetween(date, rangeStart, rangeEnd)
	)
}

/**
 * The month that a view of two months opens on while `entryDate` moves: the
 * month of the first end, when the view then also shows `entryDate`. The reader
 * thus sees the two ends. `undefined` leaves the view to `entryDate`.
 *
 * @internal
 */
function pairMonth(
	rangeStart: Date | null | undefined,
	rangeEnd: Date | null | undefined,
	entryDate: Date | null | undefined,
	months: 1 | 2 | undefined,
): Date | undefined {
	if (!rangeStart || !rangeEnd || !entryDate) return undefined

	const [first] = orderDates(rangeStart, rangeEnd)

	return showsMonth(entryDate, first, months) ? first : undefined
}

/**
 * The calendar of {@link CalendarRange}, with the endpoints that a parent in
 * `ui` steers ({@link CalendarRangeInternalProps}). It drives the per-day
 * styling of {@link CalendarInternal} through `getDayProps`, and paints the
 * band between `rangeStart` and the effective end. The effective end is the
 * `hoverDate` preview when it and `rangeStart` are set, else `rangeEnd`. Hover
 * over a day, or its focus, reports it through `onHoverDateChange`.
 *
 * With no `rangeStart` and no `rangeEnd`, the calendar owns the pick, as
 * {@link CalendarRange} does. A parent that sets `rangeStart` or `rangeEnd`
 * steers the endpoints itself, as DatePicker does.
 *
 * @internal
 */
export function CalendarRangeInternal({
	value: valueProp,
	defaultValue,
	onValueChange,
	onDayClick,
	disabled,
	readOnly,
	min,
	max,
	isDayDisabled,
	rangeStart: rangeStartProp,
	rangeEnd: rangeEndProp,
	hoverDate: hoverDateProp,
	entryDate,
	onHoverDateChange: onHoverDateChangeProp,
	month,
	defaultMonth,
	onMonthChange,
	active,
	footerRef,
	listboxId,
	months,
	ref,
	locale,
	size,
	className,
	...props
}: CalendarRangeInternalProps) {
	// The lock of the calendar: the props, then the Control, by the rule that
	// Calendar resolves.
	const control = useControlProps({ disabled, readOnly })

	const locked = control.disabled === true || control.readOnly === true

	const [value, setValue] = useControllable<[Date, Date]>({
		value: valueProp,
		defaultValue,
		onValueChange,
	})

	const { select, reset, endpoints } = useCalendarRangeSelection(value)

	// A parent that steers an endpoint owns the pick.
	const owned = rangeStartProp === undefined && rangeEndProp === undefined

	const reportHover = useStableEvent((date: Date | null) => onHoverDateChangeProp?.(date))

	const previewHover = endpoints.onHoverDateChange

	// One identity for the mount, so the hover handlers of each day cell hold.
	const ownedHover = useCallback(
		(date: Date | null) => {
			previewHover(date)

			reportHover(date)
		},
		[previewHover, reportHover],
	)

	// A locked calendar takes no press, so `Calendar` calls this only for a pick.
	const handleDayClick = useCallback(
		(date: Date) => {
			if (owned) {
				const range = select(date)

				// An inline pick has no exit animation, so the committed value shows
				// at once.
				if (range !== null) {
					// The selected range stays as it is: new dates of the same days are no
					// change.
					setValue((current) => (current != null && sameRange(current, range) ? current : range))

					reset()
				}
			}

			onDayClick?.(date)
		},
		[owned, select, reset, setValue, onDayClick],
	)

	const rangeStart = owned ? endpoints.rangeStart : rangeStartProp

	const rangeEnd = owned ? endpoints.rangeEnd : rangeEndProp

	const hoverDate = owned ? endpoints.hoverDate : hoverDateProp

	// A locked range takes no pick, so it shows no preview of one and reports no
	// hover.
	const preview = locked ? undefined : hoverDate

	let onHover: ((date: Date | null) => void) | undefined

	if (!locked) onHover = owned ? ownedHover : onHoverDateChangeProp

	// A preview needs a start. With no `rangeStart`, the hover marks no day, and a
	// lone `rangeEnd` stays the end.
	const effectiveEnd = rangeStart != null ? (preview ?? rangeEnd) : rangeEnd

	const getDayProps = useCallback(
		(context: CalendarDayContextValue): CalendarDayProps => {
			const { date } = context

			const { isEdge, isInnerRange, isStartEdge, isEndEdge } = getDayFlags(
				date,
				rangeStart,
				effectiveEnd,
			)

			// The listbox selects each day of the committed range, so a screen reader
			// reads a day in the band as selected. The band of a preview paints the
			// same, but it selects no day.
			let variant: CalendarDayProps['variant']

			if (isInnerRange) variant = 'soft'
			else if (isEdge) variant = 'solid'

			return {
				selected: isCommitted(date, rangeStart, rangeEnd),
				variant,
				color: isInnerRange || isEdge ? 'blue' : undefined,
				className: k({ inner: isInnerRange, start: isStartEdge, end: isEndEdge }).day.range,
				...hoverHandlers(onHover, date),
			}
		},
		[rangeStart, rangeEnd, effectiveEnd, onHover],
	)

	return (
		<CalendarInternal
			{...props}
			ref={ref}
			months={months}
			// The end that moves, else the first endpoint, anchors the view, so the
			// grid follows a parent that moves the range to another month. `getDayProps` owns the selection.
			entryDate={entryDate}
			value={entryDate ?? rangeStart ?? rangeEnd ?? null}
			onDayClick={handleDayClick}
			disabled={disabled}
			readOnly={readOnly}
			min={min}
			max={max}
			isDayDisabled={isDayDisabled}
			active={active}
			month={month}
			defaultMonth={defaultMonth ?? pairMonth(rangeStart, rangeEnd, entryDate, months)}
			onMonthChange={onMonthChange}
			getDayProps={getDayProps}
			multiselectable
			footerRef={footerRef}
			listboxId={listboxId}
			locale={locale}
			size={size}
			className={className}
		/>
	)
}

/**
 * Range-aware variant of {@link Calendar}, with the pick rules of the range of
 * `DatePicker`. The first press of a day sets the start, and a hover or a
 * focus previews the end. The second press selects the range in day order and
 * reports it through `onValueChange`. The `value` is controlled or uncontrolled. It
 * paints the band between the two ends and rounds its leading and trailing
 * edges in either selection order. In a multiselectable listbox, it selects
 * each day of the range, the ends included, or only the start while no end is
 * set. The preview selects no day.
 *
 * When the start (else the end) moves to another month, the view follows it,
 * unless `month` controls the view. Forwards `locale`, `size`, bounds, the
 * month props, and the imperative `ref` to `Calendar`.
 *
 * @remarks Client component (`'use client'`).
 */
export const CalendarRange = CalendarRangeInternal as (props: CalendarRangeProps) => ReactNode
