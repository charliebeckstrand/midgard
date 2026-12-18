'use client'

import { memo, useCallback } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { toIsoDay } from '../../core/iso-day'
import { Mark } from '../../primitives/mark'
import { useMarkLabel } from '../../primitives/mark/context'
import type { ButtonVariants } from '../../recipes/kata/button'
import { k } from '../../recipes/kata/calendar'
import { formatInteger } from '../../utilities/format-number'
import type { ButtonProps } from '../button'
import { Button } from '../button'
import { formatDayName } from './calendar-utilities'

type DayCellProps = {
	date: Date
	/** The day cannot be picked. */
	disabled: boolean
	/**
	 * A disabled day that keeps the focus: it is `aria-disabled`, and the arrows
	 * move across it. A disabled day that is not focusable is natively disabled.
	 */
	focusable: boolean
	isToday: boolean
	isActive: boolean
	selected: boolean
	/**
	 * The day is the one selected day of a calendar that selects one day. It is
	 * plain, and a `Mark` paints its fill, so the fill travels to the next day.
	 */
	marked: boolean
	variant?: ButtonProps['variant']
	color?: ButtonVariants['color']
	className?: string
	/** The id of the day, so a parent's `aria-activedescendant` can reference it. */
	id?: string
	gridColumnStart?: number
	/** Resolved BCP 47 tag; the day number and the accessible name of the day use the same locale as the visible grid. */
	localeTag: string
	/** Whether the cell has the accessible name of its day. The name is an attribute, so it waits for hydration (see `Calendar`). */
	named: boolean
	onSelect: (date: Date) => void
	onMouseEnter?: () => void
	onMouseLeave?: () => void
	onFocus?: () => void
}

/**
 * The variant and color of a day that `getDayProps` does not style. A selected
 * day is solid, and today is soft at rest. A marked day is plain, because its
 * `Mark` paints the fill.
 */
function dayFill(
	selected: boolean,
	isToday: boolean,
	marked: boolean,
): Pick<ButtonProps, 'variant' | 'color'> {
	if (marked) return { variant: 'plain' }

	if (selected) return { variant: 'solid', color: 'blue' }

	return isToday ? { variant: 'soft', color: 'blue' } : { variant: 'plain' }
}

/**
 * One day-grid cell: a `role="option"` button carrying selection, today, and
 * active state with a locale-resolved accessible name. Memoized so only cells
 * whose props change re-render as focus or selection moves. A press of a
 * disabled day picks nothing.
 *
 * @internal
 */
export const CalendarDayCell = memo(function CalendarDayCell({
	date,
	disabled,
	focusable,
	isToday,
	isActive,
	selected,
	marked,
	variant,
	color,
	className,
	id,
	gridColumnStart,
	localeTag,
	named,
	onSelect,
	onMouseEnter,
	onMouseLeave,
	onFocus,
}: DayCellProps) {
	const handleClick = useCallback(() => {
		if (!disabled) onSelect(date)
	}, [disabled, onSelect, date])

	const fill = dayFill(selected, isToday, marked)

	const label = formatInteger(date.getDate(), localeTag)

	const slots = k().day

	// The mark paints a wash, so the label of each day takes its ink on the mark
	// from `data-marked`, and splits while the mark travels across it.
	const markLabel = useMarkLabel(marked)

	return (
		<Button
			// The calendar owns its lock: a locked scope makes it read-only, so the
			// day keeps the focus and the calendar refuses the pick.
			lockable={false}
			type="button"
			id={id}
			role="option"
			aria-selected={selected}
			aria-label={named ? formatDayName(date, localeTag) : undefined}
			aria-current={isToday ? 'date' : undefined}
			aria-disabled={ariaAttr(disabled && focusable)}
			data-disabled={dataAttr(disabled && focusable)}
			// The date picker reads the day of a focused cell from this ISO date.
			data-date={toIsoDay(date)}
			variant={variant ?? fill.variant}
			color={color ?? fill.color}
			disabled={disabled && !focusable}
			onClick={handleClick}
			onMouseEnter={onMouseEnter}
			onMouseLeave={onMouseLeave}
			onFocus={onFocus}
			style={gridColumnStart ? { gridColumnStart } : undefined}
			className={cn(slots.base, className, marked && slots.marked, isActive && slots.active)}
		>
			{marked && <Mark className={slots.mark} />}
			<span {...markLabel} className={slots.label}>
				{label}
			</span>
		</Button>
	)
})
