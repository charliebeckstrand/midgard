'use client'

import { useIntl } from '../../primitives/intl/use-intl'
import { Button } from '../button'
import { DateTimePending } from '../date-time/date-time-pending'
import { Popover, PopoverContent, PopoverTrigger } from '../popover'
import { calendarMessages } from './calendar-messages'
import { CalendarPickerGrid } from './calendar-picker-grid'
import { useCalendarPicker } from './use-calendar-picker'

type CalendarPickerProps = {
	year: number
	month: number
	today: Date | null
	onNavigate: (year: number, month: number) => void
	monthLabel: string
	/** Whether `monthLabel` is the text of its skeleton, before hydration. */
	pending: boolean
	monthLabels: string[]
	/** The resolved BCP 47 tag of the calendar, for the digits of the years. */
	localeTag: string
	open: boolean
	onOpenChange: (open: boolean) => void
	triggerClassName?: string
	/** The `data-index` of the trigger, for the header zone of a date picker. */
	triggerIndex?: number
	/** Disables the trigger. */
	disabled?: boolean
}

/**
 * Popover-housed month/year picker behind the header's center trigger. The
 * calendar owns the open state. View state, focus wiring, and the per-view cell
 * config come from {@link useCalendarPicker}; this renders the trigger and the
 * {@link CalendarPickerGrid} inside a modal popover.
 *
 * @internal
 */
export function CalendarPicker({
	year,
	month,
	today,
	onNavigate,
	monthLabel,
	pending,
	monthLabels,
	localeTag,
	open,
	onOpenChange,
	triggerClassName,
	triggerIndex,
	disabled,
}: CalendarPickerProps) {
	const intl = useIntl()

	const { headerRef, gridRef, handleHeaderKeyDown, handleGridKeyDown, viewConfig } =
		useCalendarPicker({
			year,
			month,
			today,
			monthLabels,
			localeTag,
			onNavigate,
			open,
			onOpenChange,
		})

	return (
		<Popover placement="bottom" open={open} onOpenChange={onOpenChange}>
			<PopoverTrigger>
				<Button
					// The picker moves the view and writes no field, so a locked scope
					// leaves it live.
					lockable={false}
					type="button"
					variant="plain"
					className={triggerClassName}
					data-index={triggerIndex}
					disabled={disabled}
				>
					{pending && monthLabel !== '' ? (
						<DateTimePending>{monthLabel}</DateTimePending>
					) : (
						monthLabel
					)}
				</Button>
			</PopoverTrigger>
			<PopoverContent modal aria-label={intl.formatMessage(calendarMessages.selectMonthYear)}>
				<CalendarPickerGrid
					headerRef={headerRef}
					gridRef={gridRef}
					onHeaderKeyDown={handleHeaderKeyDown}
					onGridKeyDown={handleGridKeyDown}
					{...viewConfig}
				/>
			</PopoverContent>
		</Popover>
	)
}
