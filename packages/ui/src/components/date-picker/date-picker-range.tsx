'use client'

import { useComposedRefs } from 'motion/react'
import { useId } from 'react'
import { cn } from '../../core/cn'
import { useMediaQuery } from '../../hooks/use-media-query'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/date-picker'
import { Box } from '../../structure/box'
import { BREAKPOINT_WIDTHS } from '../../utilities/responsive'
import { CalendarRangeInternal } from '../calendar/calendar-range'
import { Control } from '../control'
import { useControlPickerDialog } from '../control/use-control-picker-dialog'
import { DateInput } from '../date-input'
import {
	DateInputNameContext,
	DateInputResetContext,
	useDateInputResetScope,
} from '../date-input/context'
import type { DatePickerBaseProps, DatePickerRangeProps } from './date-picker'
import { DatePickerCalendarButton } from './date-picker-calendar-button'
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

	const [resets, onReset] = useDateInputResetScope()

	const {
		calendar: { calendarRef, ...calendar },
		footer,
		inputs: { endInputRef, onBlur: onInputBlur, ...inputs },
		...state
	} = useDatePickerRangeState({ ...props, onReset })

	const { setReference, getReferenceProps } = state

	const setConsumerRef = useComposedRefs<HTMLButtonElement | HTMLInputElement>(ref)

	const dialog = useControlPickerDialog(props.dialog)

	const wide = useMediaQuery(`(width >= ${BREAKPOINT_WIDTHS.md})`)

	const intl = useIntl()

	const startId = useId()

	const endId = useId()

	const field = {
		format: props.format,
		min: props.min,
		max: props.max,
		isDayDisabled: props.isDayDisabled,
		size,
		disabled: state.disabled,
		readOnly: state.readOnly,
		required: props.required,
		invalid: props.invalid ?? (state.invalid || undefined),
		'aria-describedby': props['aria-describedby'],
	}

	const fields = props.input ? (
		<DateInputResetContext value={resets}>
			<DateInputNameContext value={props.name}>
				<Box
					data-slot="control"
					role="group"
					aria-labelledby={state.labelledBy}
					aria-label={ariaLabel}
					ref={setReference}
					className={cn(k.control, 'grid grid-cols-2 gap-2', className)}
					{...getReferenceProps({ onBlur: onInputBlur })}
				>
					<span id={startId} hidden>
						{intl.formatMessage(datePickerMessages.start)}
					</span>
					<span id={endId} hidden>
						{intl.formatMessage(datePickerMessages.end)}
					</span>
					<div className="min-w-0">
						<DateInput
							{...field}
							ref={setConsumerRef}
							id={state.triggerId}
							value={inputs.start}
							onValueChange={(date) => inputs.setEnd('start', date)}
							clearable={false}
							prefix={prefix}
							suffix={false}
							aria-labelledby={cn(props['aria-labelledby'], startId)}
						/>
					</div>
					<div className="min-w-0">
						<Control>
							<DateInput
								{...field}
								ref={endInputRef}
								value={inputs.end}
								onValueChange={(date) => inputs.setEnd('end', date)}
								clearable={false}
								aria-labelledby={cn(props['aria-labelledby'], endId)}
								suffix={
									<DatePickerCalendarButton
										open={state.open}
										disabled={state.disabled || (state.readOnly && !state.open)}
										onActivate={() => state.onOpenChange(!state.open)}
									/>
								}
							/>
						</Control>
					</div>
				</Box>
			</DateInputNameContext>
		</DateInputResetContext>
	) : null

	return (
		<>
			{fields ?? (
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
					committed={calendar.committed}
					onPickUp={calendar.onPickUp}
					onRangeDrop={calendar.onRangeDrop}
					onDragCancel={calendar.onDragCancel}
					months={wide && !dialog ? 2 : 1}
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
