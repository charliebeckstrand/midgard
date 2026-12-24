'use client'

import { useComposedRefs } from 'motion/react'
import type { FocusEvent } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/date-picker'
import { CalendarInternal } from '../calendar/calendar-internal'
import { useControlPickerDialog } from '../control/use-control-picker-dialog'
import { DateInput } from '../date-input'
import {
	DateInputNameContext,
	DateInputResetContext,
	useDateInputResetScope,
} from '../date-input/context'
import type { DatePickerBaseProps, DatePickerSingleProps } from './date-picker'
import { DatePickerCalendarButton } from './date-picker-calendar-button'
import { DatePickerContent } from './date-picker-content'
import { DatePickerFooter } from './date-picker-footer'
import { datePickerMessages } from './date-picker-messages'
import { DatePickerTrigger } from './date-picker-trigger'
import { useDatePickerInputTab } from './use-date-picker-input-tab'
import { useDatePickerState } from './use-date-picker-state'

/**
 * Single-date arm of {@link DatePicker}: one date, from the calendar of a
 * trigger, or typed in `input` mode. `DatePicker` renders it when neither
 * `range` nor `relative` is set, and the relative arm renders it for its
 * custom Start and End fields.
 *
 * @internal
 */
export function DatePickerSingle(props: DatePickerBaseProps & DatePickerSingleProps) {
	const {
		placeholder,
		size,
		truncate = true,
		input = false,
		format,
		autoComplete,
		clearable = false,
		prefix,
		className,
		'aria-label': ariaLabel,
		ref,
	} = props

	const intl = useIntl()

	// The DateInput gets no `name`, so the picker counts the resets of its own
	// field for it. A reset then drops the typed text, also when the value stays.
	const [resets, onReset] = useDateInputResetScope()

	const state = useDatePickerState({ ...props, onReset })

	const {
		triggerRef,
		inputRef,
		focusHomeRef,
		floatingRef,
		open,
		onTriggerKeyDown,
		listboxId,
		entryFocusRef,
		setReference,
		getReferenceProps,
		value,
		setValue,
		setTouched,
		disabled,
		readOnly,
		invalid,
		inputProps,
		triggerId,
		onOpenChange,
		displayValue,
		pending,
		calendar: { calendarRef, ...calendar },
		footer,
	} = state

	// The consumer ref gets the element that takes the focus: the typed input
	// with `input`, else the trigger button. A ref callback accepts both types.
	const setConsumerRef = useComposedRefs<HTMLButtonElement | HTMLInputElement>(ref)

	const setInputRefs = useComposedRefs<HTMLInputElement>(inputRef, setConsumerRef)

	const dialog = useControlPickerDialog(props.dialog)

	const { onDialogKeyDown, onReferenceKeyDown } = useDatePickerInputTab({
		open: open,
		triggerRef: triggerRef,
		floatingRef: floatingRef,
	})

	// The text field keeps DOM focus only in the `input` popover, and the picker
	// then steers a highlight of the grid. The phone dialog is modal and covers
	// the reference, so it takes the focus as the popover without `input` does:
	// DOM focus goes to a day, and the calendar owns the keys.
	const steered = input && !dialog

	// With `input`, the dialog's Tab edges hand focus back to the reference
	// group before the keyboard model sees the key.
	const handleContentKeyDown = steered
		? composeEventHandlers(onDialogKeyDown, onTriggerKeyDown)
		: undefined

	const getTriggerElements = () => (triggerRef.current ? [triggerRef.current] : [])

	// The DateInput gets no `name`, so its own touched mark reaches no field. A
	// blur that takes the focus out of the reference group is the blur of the
	// field. While the calendar is open, the focus can go into the dialog, and the
	// close marks the field touched.
	const handleGroupBlur = (event: FocusEvent<HTMLDivElement>) => {
		if (open || event.currentTarget.contains(event.relatedTarget as Node | null)) return

		setTouched()
	}

	const content = (
		<DatePickerContent
			state={state}
			size={size}
			dialog={dialog}
			footer={<DatePickerFooter {...footer} />}
			onKeyDown={handleContentKeyDown}
			// The steered popover seeds open-focus on the editable DateInput, so the
			// user can type and the same keydown stream roves the grid via the
			// input's `aria-activedescendant`. Else the focus goes to the entry day:
			// the selected day, else today, else the first day between `min` and `max`.
			initialFocusRef={steered ? focusHomeRef : entryFocusRef}
			// The reference group stays editable (and Tab-reachable via
			// useDatePickerInputTab) while open, so it must stay out of the modal
			// trap's aria-hidden marking. Non-input mode keeps the standard
			// dialog semantics: the closed trigger is hidden with the page.
			getInsideElements={input ? getTriggerElements : undefined}
		>
			<CalendarInternal
				ref={calendarRef}
				value={calendar.value}
				onDayClick={calendar.onDayClick}
				// The resolved state of the picker, so an explicit prop on the picker
				// also wins over the Control in the calendar.
				disabled={disabled}
				readOnly={readOnly}
				min={props.min}
				max={props.max}
				isDayDisabled={props.isDayDisabled}
				active={steered ? calendar.active : undefined}
				onMonthChange={props.onMonthChange}
				listboxId={listboxId}
				footerRef={calendar.footerRef}
			/>
		</DatePickerContent>
	)

	if (input) {
		return (
			<DateInputResetContext value={resets}>
				<DateInputNameContext value={props.name}>
					<div
						data-slot="control"
						ref={setReference}
						className={cn(k.control, className)}
						{...getReferenceProps({ onKeyDown: onReferenceKeyDown, onBlur: handleGroupBlur })}
					>
						<DateInput
							ref={setInputRefs}
							data-slot="datepicker-input"
							value={value ?? null}
							onValueChange={setValue}
							format={format}
							// Undefined leaves DateInput to take the token of the Control, else 'off'.
							autoComplete={autoComplete}
							min={props.min}
							max={props.max}
							isDayDisabled={props.isDayDisabled}
							size={size}
							disabled={disabled}
							readOnly={readOnly}
							// The `invalid` prop, a field error, or a Control error marks the
							// input. Without one, `undefined` lets DateInput report its own
							// typed-entry error.
							invalid={props.invalid ?? (invalid || undefined)}
							clearable={clearable}
							placeholder={props.placeholder}
							// The id that the picker registers for its field, so the focus of a
							// refused submit finds the input.
							id={triggerId}
							required={props.required}
							aria-label={ariaLabel}
							// Passed raw: the Input beneath DateInput merges the Field label, so
							// a merged value would join the Field label two times.
							aria-labelledby={props['aria-labelledby']}
							// Passed raw: the DateInput runs the same `useControlProps` merge,
							// so a resolved value would join the ids of the field twice.
							aria-describedby={props['aria-describedby']}
							// Focus stays on the input while the calendar is open, so the same
							// keydown stream drives the grid highlight; DateInput composes this
							// ahead of its own Enter-to-commit, which a handled key skips.
							onKeyDown={onTriggerKeyDown}
							{...inputProps}
							prefix={prefix}
							suffix={
								<DatePickerCalendarButton
									open={open}
									// readOnly blocks the open, but a controlled `open` can still close.
									disabled={disabled || (readOnly && !open)}
									onActivate={() => onOpenChange(!open)}
								/>
							}
						/>
					</div>
					{content}
				</DateInputNameContext>
			</DateInputResetContext>
		)
	}

	return (
		<>
			<DatePickerTrigger
				state={state}
				displayValue={displayValue}
				pending={pending}
				placeholder={placeholder ?? intl.formatMessage(datePickerMessages.selectDate)}
				size={size}
				truncate={truncate}
				aria-label={ariaLabel}
				clearable={clearable}
				prefix={prefix}
				ref={setConsumerRef}
				className={className}
			/>
			{content}
		</>
	)
}
