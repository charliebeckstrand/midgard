'use client'

import { useComposedRefs } from 'motion/react'
import { useMediaQuery } from '../../hooks/use-media-query'
import { useIntl } from '../../primitives/intl/context'
import { BREAKPOINT_WIDTHS } from '../../utilities/responsive'
import { CalendarRangeInternal } from '../calendar/calendar-range'
import { useControlPickerDialog } from '../control/use-control-picker-dialog'
import { useDateInputResetScope } from '../date-input/context'
import type { DatePickerBaseProps, DatePickerRangeProps } from './date-picker'
import { DatePickerContent } from './date-picker-content'
import { DatePickerFooter } from './date-picker-footer'
import { datePickerMessages } from './date-picker-messages'
import { DatePickerRangeInputs } from './date-picker-range-inputs'
import { DatePickerTrigger } from './date-picker-trigger'
import { useDatePickerRangeState } from './use-date-picker-range-state'

/**
 * Range variant of {@link DatePicker}: a `CalendarRange` in the popover with a
 * two-tap start/end selection, committing `[Date, Date]`. Rendered by
 * `DatePicker` when `range` is set. With `input`, two typed fields replace the
 * trigger ({@link DatePickerRangeInputs}). The open moves DOM focus to the entry day
 * of the calendar, and the calendar owns the keys of the dialog.
 *
 * @internal
 */
export function DatePickerRange(props: DatePickerBaseProps & DatePickerRangeProps) {
	const {
		placeholder,
		input = false,
		size,
		truncate = true,
		clearable = true,
		prefix,
		className,
		'aria-label': ariaLabel,
		ref,
	} = props

	// The DateInputs get no `name`, so the picker counts the resets of its own
	// field for them.
	const [resets, onReset] = useDateInputResetScope()

	const {
		calendar: { calendarRef, ...calendar },
		footer,
		draft,
		entryFocusRef,
		...state
	} = useDatePickerRangeState({ ...props, onReset })

	// The consumer ref gets the start field with `input`, else the trigger button.
	// A ref callback accepts both types.
	const setConsumerRef = useComposedRefs<HTMLButtonElement | HTMLInputElement>(ref)

	const dialog = useControlPickerDialog(props.dialog)

	// A range often crosses the end of a month, so two months show where they fit.
	const narrow = useMediaQuery(`(width < ${BREAKPOINT_WIDTHS.md})`)

	const intl = useIntl()

	return (
		<>
			{input ? (
				<DatePickerRangeInputs
					picker={props}
					state={state}
					draft={draft}
					resets={resets}
					consumerRef={setConsumerRef}
				/>
			) : (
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
					ref={setConsumerRef}
					className={className}
				/>
			)}
			<DatePickerContent
				state={state}
				size={size}
				dialog={dialog}
				footer={<DatePickerFooter {...footer} />}
				initialFocusRef={entryFocusRef}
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
					months={narrow || dialog ? 1 : 2}
					rangeStart={calendar.rangeStart}
					rangeEnd={calendar.rangeEnd}
					hoverDate={calendar.hoverDate}
					entryDate={calendar.entryDate}
					onHoverDateChange={calendar.onHoverDateChange}
					onMonthChange={props.onMonthChange}
					listboxId={calendar.listboxId}
					footerRef={calendar.footerRef}
				/>
			</DatePickerContent>
		</>
	)
}
