'use client'

import type { KeyboardEventHandler, RefObject } from 'react'
import { memo } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { MarkScope } from '../../primitives/mark'
import { k } from '../../recipes/kata/calendar'
import type { ValidationAttrs } from '../../utilities/validation-attrs'
import { DateTimeText } from '../date-time/date-time-text'
import { CalendarDayCell } from './calendar-day-cell'
import type { CalendarDayContextValue, CalendarDayProps } from './calendar-internal'
import { dayOptionId, getDayState } from './calendar-utilities'

type CalendarGridProps = {
	gridRef?: RefObject<HTMLDivElement | null>
	onGridKeyDown?: KeyboardEventHandler<HTMLElement>
	/** Short weekday labels, pre-ordered to the active locale's first day. */
	weekdays: string[]
	/** Whether the weekday labels wait for hydration. Then `weekdays` holds the text of their skeletons. */
	pending: boolean
	/** Whether each day has its accessible name. The names wait for hydration. */
	named: boolean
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
	/** The prefix of the id of each day. @defaultValue `listboxId` */
	dayIdPrefix?: string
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
	named,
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
	dayIdPrefix = listboxId,
	labelledBy,
	describedBy,
	multiselectable,
	animate,
	disabled,
	readOnly,
	validation,
}: CalendarGridProps) {
	const dayInput = { today, value, activeGridDate, isDisabled, isDayDisabled, getDayProps }

	return (
		<div className={k().grid}>
			{weekdays.map((day) => (
				<div key={day} className={k().weekday} aria-hidden="true">
					<DateTimeText pending={pending}>{day}</DateTimeText>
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
								id={dayIdPrefix ? dayOptionId(dayIdPrefix, date) : undefined}
								gridColumnStart={gridColumnStart}
								localeTag={localeTag}
								named={named}
								onSelect={onSelect}
								onMouseEnter={dayProps?.onMouseEnter}
								onMouseLeave={dayProps?.onMouseLeave}
								onFocus={dayProps?.onFocus}
							/>
						)
					})}
				</MarkScope>
			</div>
		</div>
	)
})
