'use client'

import type { KeyboardEventHandler, RefObject } from 'react'
import { memo, useMemo } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { MarkScope } from '../../primitives/mark'
import { k } from '../../recipes/kata/calendar'
import { formatInteger } from '../../utilities/format-number'
import type { ValidationAttrs } from '../../utilities/validation-attrs'
import { DateTimePending } from '../date-time/date-time-pending'
import type { CalendarDayContextValue, CalendarDayProps } from './calendar'
import { CalendarDayCell } from './calendar-day-cell'
import { dayOptionId, getDayState, getOutsideDays } from './calendar-utilities'

type CalendarGridProps = {
	gridRef: RefObject<HTMLDivElement | null>
	onGridKeyDown: KeyboardEventHandler<HTMLElement>
	/** Short weekday labels, pre-ordered to the active locale's first day. */
	weekdays: string[]
	/**
	 * Whether the labels wait for hydration. Then `weekdays` holds the text of
	 * their skeletons, and each day has no accessible name of its own.
	 */
	pending: boolean
	days: Date[]
	firstDayColumn: number
	today: Date | null
	value: Date | null | undefined
	activeGridDate: Date | null
	isDisabled: (date: Date) => boolean
	isDayDisabled?: (date: Date) => boolean
	getDayProps?: (context: CalendarDayContextValue) => CalendarDayProps
	onSelect: (date: Date) => void
	/** Accessible name for the day listbox, e.g. "June 2025". */
	monthLabel: string
	/** Resolved BCP 47 tag, threaded to each cell's accessible day name. */
	localeTag: string
	/**
	 * Id for the `role="listbox"` grid, so a parent input's `aria-controls` can
	 * point at it. Each day cell then takes the id that {@link dayOptionId} gives.
	 */
	listboxId?: string
	/** The `aria-labelledby` of the listbox: the Label of the bound Field, then the listbox itself. */
	labelledBy?: string
	/** The `aria-describedby` of the listbox: the description and the error of the bound Field. */
	describedBy?: string
	/** Marks the listbox `aria-multiselectable`, for a `getDayProps` that selects more than one day. */
	multiselectable?: boolean
	/** Whether the mark of the selected day travels to the next selected day. */
	animate: boolean
	/** Marks the listbox `aria-disabled`. `isDisabled` disables each day of a disabled calendar. */
	disabled: boolean
	/** Marks the listbox `aria-readonly`. The calendar refuses each pick. */
	readOnly: boolean
	/** The `data-*` and `aria-invalid` attributes of the validation state, on the listbox. */
	validation: ValidationAttrs
}

/**
 * Whether `getDayProps` gives the day a look of its own: a variant, a color, or
 * a class. A mark would cover that look, so such a day takes no mark.
 */
function hasOwnLook(dayProps: CalendarDayProps | undefined): boolean {
	return (
		dayProps?.variant !== undefined ||
		dayProps?.color !== undefined ||
		dayProps?.className !== undefined
	)
}

/**
 * Weekday header row plus the `role="listbox"` day grid. Resolves per-cell
 * today/selected/active flags, lets `getDayProps` override styling, and offsets
 * the 1st into its locale-aware column via `gridColumnStart`. Memoized: the
 * month/year picker and the roved header control do not render the grid again.
 *
 * @internal
 */
export const CalendarGrid = memo(function CalendarGrid({
	gridRef,
	onGridKeyDown,
	weekdays,
	pending,
	days,
	firstDayColumn,
	today,
	value,
	activeGridDate,
	isDisabled,
	isDayDisabled,
	getDayProps,
	onSelect,
	monthLabel,
	localeTag,
	listboxId,
	labelledBy,
	describedBy,
	multiselectable,
	animate,
	disabled,
	readOnly,
	validation,
}: CalendarGridProps) {
	const dayInput = { today, value, activeGridDate, isDisabled, isDayDisabled, getDayProps }

	const shownMonth = days[0]

	// The grid with no days, which the server renders before the calendar reads
	// the clock, has no month, so it has no days of the adjacent months either.
	const outside = useMemo(
		() =>
			shownMonth
				? getOutsideDays(shownMonth.getFullYear(), shownMonth.getMonth(), firstDayColumn)
				: { before: [], after: [] },
		[shownMonth, firstDayColumn],
	)

	const outsideDay = (day: number, side: 'before' | 'after') => (
		<span key={`${side}-${day}`} aria-hidden="true" className={k().outside}>
			{formatInteger(day, localeTag)}
		</span>
	)

	return (
		<div className={k().grid}>
			{weekdays.map((day) => (
				<div key={day} className={k().weekday} aria-hidden="true">
					{pending ? <DateTimePending>{day}</DateTimePending> : day}
				</div>
			))}

			<div
				ref={gridRef}
				id={listboxId}
				role="listbox"
				aria-label={monthLabel}
				aria-labelledby={labelledBy}
				aria-describedby={describedBy}
				aria-multiselectable={ariaAttr(multiselectable)}
				aria-disabled={ariaAttr(disabled)}
				aria-readonly={ariaAttr(readOnly)}
				{...validation}
				onKeyDown={onGridKeyDown}
				className={k().days}
			>
				{outside.before.map((day) => outsideDay(day, 'before'))}

				<MarkScope animate={animate}>
					{days.map((date) => {
						const { context, dayProps, selected, focusable } = getDayState(date, dayInput)

						const gridColumnStart = date.getDate() === 1 ? firstDayColumn : undefined

						return (
							<CalendarDayCell
								key={date.toISOString()}
								date={date}
								disabled={context.disabled}
								focusable={focusable}
								isToday={context.today}
								isActive={context.active}
								selected={selected}
								// One selected day takes the mark. A day that `getDayProps` styles keeps its own look.
								marked={selected && !multiselectable && !hasOwnLook(dayProps)}
								variant={dayProps?.variant}
								color={dayProps?.color}
								className={dayProps?.className}
								id={listboxId ? dayOptionId(listboxId, date) : undefined}
								gridColumnStart={gridColumnStart}
								localeTag={localeTag}
								named={!pending}
								onSelect={onSelect}
								onMouseEnter={dayProps?.onMouseEnter}
								onMouseLeave={dayProps?.onMouseLeave}
								onFocus={dayProps?.onFocus}
							/>
						)
					})}
				</MarkScope>

				{outside.after.map((day) => outsideDay(day, 'after'))}
			</div>
		</div>
	)
})
