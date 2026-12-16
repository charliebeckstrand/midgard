'use client'

import { useIntl } from '../../primitives/intl/context'
import { CalendarRangeInternal } from '../calendar/calendar-range'
import { useControlPickerDialog } from '../control/use-control-picker-dialog'
import type { DatePickerBaseProps, DatePickerRangeProps } from './date-picker'
import { DatePickerContent } from './date-picker-content'
import { DatePickerFooter } from './date-picker-footer'
import { datePickerMessages } from './date-picker-messages'
import { DatePickerTrigger } from './date-picker-trigger'
import { useDatePickerRangeState } from './use-date-picker-range-state'

/**
 * Range variant of {@link DatePicker}: a `CalendarRange` in the popover with a
 * two-tap start/end selection, committing `[Date, Date]`. Rendered by
 * `DatePicker` when `range` is set. The open moves DOM focus to the entry day
 * of the calendar, and the calendar owns the keys of the dialog.
 *
 * @internal
 */
export function DatePickerRange(props: DatePickerBaseProps & DatePickerRangeProps) {
	const {
		placeholder,
		size,
		truncate = true,
		clearable = false,
		prefix,
		className,
		'aria-label': ariaLabel,
		ref,
	} = props

	const {
		calendar: { calendarRef, ...calendar },
		footer,
		...state
	} = useDatePickerRangeState(props)

	const dialog = useControlPickerDialog(props.dialog)

	const intl = useIntl()

	return (
		<>
			<DatePickerTrigger
				state={state}
				displayValue={state.displayValue}
				pending={state.pending}
				placeholder={placeholder ?? intl.formatMessage(datePickerMessages.selectDates)}
				size={size}
				truncate={truncate}
				aria-label={ariaLabel}
				clearable={clearable}
				prefix={prefix}
				ref={ref}
				className={className}
			/>
			<DatePickerContent
				state={state}
				size={size}
				dialog={dialog}
				footer={<DatePickerFooter {...footer} />}
				initialFocusRef={state.entryFocusRef}
			>
				<CalendarRangeInternal
					ref={calendarRef}
					onDayClick={calendar.onDayClick}
					// The resolved state of the picker, so an explicit prop on the picker
					// also wins over the Control in the calendar.
					disabled={state.disabled}
					readOnly={state.readOnly}
					min={props.min}
					max={props.max}
					isDayDisabled={props.isDayDisabled}
					rangeStart={calendar.rangeStart}
					rangeEnd={calendar.rangeEnd}
					hoverDate={calendar.hoverDate}
					onHoverDateChange={calendar.onHoverDateChange}
					onMonthChange={props.onMonthChange}
					listboxId={calendar.listboxId}
					footerRef={calendar.footerRef}
				/>
			</DatePickerContent>
		</>
	)
}
