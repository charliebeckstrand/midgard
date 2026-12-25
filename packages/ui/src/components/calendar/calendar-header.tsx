'use client'

import type { KeyboardEventHandler, RefObject } from 'react'
import { memo } from 'react'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/calendar'
import { calendarMessages } from './calendar-messages'
import { CalendarPicker } from './calendar-picker'
import { CalendarToolbar } from './calendar-toolbar'
import { formatMonthName } from './calendar-utilities'

type CalendarHeaderProps = {
	headerRef: RefObject<HTMLDivElement | null>
	onHeaderKeyDown: KeyboardEventHandler<HTMLElement>
	activeIndex: 0 | 1 | 2 | null
	year: number
	month: number
	today: Date | null
	monthLabel: string
	/** The first of the second month, for a calendar that shows two. */
	secondMonth?: Date | null
	/** Whether the month label is the text of its skeleton, before hydration. */
	pending: boolean
	/** Short month labels for the year/month picker, in the active locale. */
	monthLabels: string[]
	/** The resolved BCP 47 tag of the calendar. The picker writes its years in the digits of this locale. */
	localeTag: string
	/** Disables the three controls of the row. */
	disabled: boolean
	pickerOpen: boolean
	onPickerOpenChange: (open: boolean) => void
	onPickerNavigate: (year: number, month: number) => void
	onPrevMonth: () => void
	onNextMonth: () => void
}

/**
 * Row of prev/next month chevrons flanking the month/year picker trigger. The
 * three controls are plain buttons, and each one is a Tab stop. `activeIndex`
 * paints the roving-focus highlight on the matching control (0 prev, 1 picker,
 * 2 next). Each control writes its fixed position to its `data-index`, also
 * when it has no highlight. Memoized: a move of the roved day, a new
 * selection, or a range preview does not render the header or its picker
 * again.
 *
 * @internal
 */
export const CalendarHeader = memo(function CalendarHeader({
	headerRef,
	onHeaderKeyDown,
	activeIndex,
	year,
	month,
	today,
	monthLabel,
	secondMonth,
	pending,
	monthLabels,
	localeTag,
	disabled,
	pickerOpen,
	onPickerOpenChange,
	onPickerNavigate,
	onPrevMonth,
	onNextMonth,
}: CalendarHeaderProps) {
	const intl = useIntl()

	return (
		<CalendarToolbar
			toolbarRef={headerRef}
			slot="calendar-header"
			onKeyDown={onHeaderKeyDown}
			prevLabel={intl.formatMessage(calendarMessages.previousMonth)}
			nextLabel={intl.formatMessage(calendarMessages.nextMonth)}
			onPrev={onPrevMonth}
			onNext={onNextMonth}
			prevClassName={cn(activeIndex === 0 && k().day.active)}
			nextClassName={cn(activeIndex === 2 && k().day.active)}
			prevIndex={0}
			nextIndex={2}
			disabled={disabled}
		>
			<div className={secondMonth ? k().pair.header : 'contents'}>
				<CalendarPicker
					year={year}
					month={month}
					today={today}
					onNavigate={onPickerNavigate}
					monthLabel={monthLabel}
					pending={pending}
					monthLabels={monthLabels}
					localeTag={localeTag}
					open={pickerOpen}
					onOpenChange={onPickerOpenChange}
					triggerClassName={cn(activeIndex === 1 && k().day.active)}
					triggerIndex={1}
					disabled={disabled}
				/>
				{secondMonth ? (
					<span className={k().pair.title}>{formatMonthName(secondMonth, localeTag)}</span>
				) : null}
			</div>
		</CalendarToolbar>
	)
})
