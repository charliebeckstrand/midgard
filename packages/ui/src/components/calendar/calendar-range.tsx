'use client'

import type { ComponentProps, Ref, RefObject } from 'react'
import { useCallback } from 'react'
import type { ScaleStep } from '../../core/density/scale'
import type { scale } from '../../recipes/kata/calendar'
import { k } from '../../recipes/kata/calendar'
import { getOrCompute } from '../../utilities/get-or-compute'
import { useControlProps } from '../control/use-control-props'
import type {
	CalendarActive,
	CalendarDayContextValue,
	CalendarDayProps,
	CalendarHandle,
} from './calendar'
import { Calendar } from './calendar'
import { isBeforeDay, isBetween, orderDates, sameDay } from './calendar-utilities'

/** Props for {@link CalendarRange}: the controlled `rangeStart`/`rangeEnd` endpoints, hover-date tracking, bounds, the disabled and read-only states, locale/size, `ref`, and the native `<div>` attributes of the root. */
export type CalendarRangeProps = Omit<
	ComponentProps<'div'>,
	'ref' | 'defaultValue' | 'onChange' | 'children'
> & {
	/**
	 * Fires when the reader presses a day, by pointer or by keyboard, with that
	 * day. It fires also on a second press of the same day. It is an event, not
	 * a change report, as `Calendar.onDayClick` is. The parent owns the
	 * endpoints, as DatePicker does.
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
	/** Controlled first range endpoint; the band is painted from here to the effective end. */
	rangeStart?: Date | null
	/** Controlled second range endpoint; superseded by `hoverDate` while `rangeStart` and a preview are set. */
	rangeEnd?: Date | null
	/**
	 * Day under the pointer, used as the provisional end of the band before the
	 * second click commits `rangeEnd`. With no `rangeStart`, the calendar ignores
	 * it: the day is not an endpoint and is not selected. A disabled or read-only
	 * calendar also ignores it, because it takes no pick.
	 */
	hoverDate?: Date | null
	/**
	 * Fires when the pointer enters or leaves a day, with that day or `null`, so
	 * the parent can drive the `hoverDate` preview. It also fires with the day
	 * when the day gets DOM focus, so an arrow key previews the band too. A
	 * disabled or read-only calendar does not fire it.
	 */
	onHoverDateChange?: (date: Date | null) => void
	/** Fires when the month of the grid changes, with the first of that month. The prop passes through to `<Calendar>`. */
	onMonthChange?: (month: Date) => void
	/** The cell that a parent steers, or `null` while no cell is active. The prop passes through to `<Calendar>`. */
	active?: CalendarActive | null
	/** Element that holds the footer controls. The prop passes through to `<Calendar>`. */
	footerRef?: RefObject<HTMLElement | null>
	/** Id for the day listbox, which also gives each day its id. The prop passes through to `<Calendar>`. */
	listboxId?: string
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
 * Range-aware variant of {@link Calendar}. Drives the underlying calendar's
 * per-day styling through `getDayProps`. It paints the band between
 * `rangeStart` and the effective end. In a multiselectable listbox, it selects
 * each day from `rangeStart` to `rangeEnd`, the endpoints included, or only
 * `rangeStart` while no end is set. The `hoverDate` preview selects no day. It
 * rounds
 * the leading and trailing edges in either selection order. The effective end
 * is the `hoverDate` preview when it and `rangeStart` are set, else
 * `rangeEnd`. Hover over a day, or its focus,
 * reports it through `onHoverDateChange` for live in-progress feedback. Endpoint
 * state is fully controlled by the parent. When the parent moves `rangeStart`
 * (else `rangeEnd`) to another month, the view follows it. Forwards `locale`,
 * `size`, bounds, and the imperative `ref` to `Calendar`.
 *
 * @remarks Client component (`'use client'`).
 */
export function CalendarRange({
	onDayClick,
	disabled,
	readOnly,
	min,
	max,
	isDayDisabled,
	rangeStart,
	rangeEnd,
	hoverDate,
	onHoverDateChange,
	onMonthChange,
	active,
	footerRef,
	listboxId,
	ref,
	locale,
	size,
	className,
	...props
}: CalendarRangeProps) {
	// The lock of the calendar: the props, then the Control, by the rule that
	// Calendar resolves.
	const control = useControlProps({ disabled, readOnly })

	const locked = control.disabled === true || control.readOnly === true

	// A locked range takes no pick, so it shows no preview of one and reports no
	// hover.
	const preview = locked ? undefined : hoverDate

	const onHover = locked ? undefined : onHoverDateChange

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
		<Calendar
			{...props}
			ref={ref}
			// The first endpoint anchors the view, so the grid follows a parent that
			// moves the range to another month. `getDayProps` owns the selection.
			value={rangeStart ?? rangeEnd ?? null}
			onDayClick={onDayClick}
			disabled={disabled}
			readOnly={readOnly}
			min={min}
			max={max}
			isDayDisabled={isDayDisabled}
			active={active}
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
