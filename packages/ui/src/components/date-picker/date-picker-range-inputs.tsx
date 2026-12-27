'use client'

import { useComposedRefs } from 'motion/react'
import type { FocusEvent, KeyboardEvent, Ref } from 'react'
import { useId } from 'react'
import { cn } from '../../core/cn'
import { joinAriaIds } from '../../hooks/use-aria-ids'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/date-picker'
import { isComposing } from '../../utilities/is-composing'
import { resolveOption } from '../../utilities/resolve-option'
import { Control } from '../control'
import { useControl } from '../control/context'
import { ControlUnnamed } from '../control/control-unnamed'
import { useControlName } from '../control/use-control-name'
import { useControlTarget } from '../control/use-control-target'
import { DateInput } from '../date-input'
import { DateInputNameContext, DateInputResetContext } from '../date-input/context'
import type { DatePickerBaseProps, DatePickerRangeProps } from './date-picker'
import { DatePickerCalendarButton } from './date-picker-calendar-button'
import { datePickerMessages } from './date-picker-messages'
import type { useDatePickerRangeState } from './use-date-picker-range-state'

type RangeState = ReturnType<typeof useDatePickerRangeState>

/** Props for {@link DatePickerRangeInputs}. @internal */
type DatePickerRangeInputsProps = {
	/** The props of the picker. */
	picker: DatePickerBaseProps & DatePickerRangeProps
	/** The state of the picker, which positions the calendar from the two fields. */
	state: Omit<RangeState, 'calendar' | 'footer' | 'draft' | 'entryFocusRef'>
	draft: RangeState['draft']
	/** The count of the resets of the field ({@link DateInputResetContext}). */
	resets: number
	/** The `ref` of the picker, which gets the start field. */
	consumerRef: Ref<HTMLInputElement>
}

/**
 * The start field and the end field of a range {@link DatePicker} in `input`
 * mode. Each field holds a button that opens the calendar to move its end.
 *
 * @internal
 */
export function DatePickerRangeInputs({
	picker,
	state,
	draft: { startRef, endRef, ...draft },
	resets,
	consumerRef,
}: DatePickerRangeInputsProps) {
	const { setReference, getReferenceProps } = state

	const intl = useIntl()

	const startId = useId()

	const endId = useId()

	const endInputId = useId()

	const formName = useControlName(picker.name)

	// The start field registers the id of the Field. While only the end field needs
	// a date, a refused submit moves the focus there.
	useControlTarget(draft.start && !draft.end ? formName : undefined, endInputId)

	const setStartRef = useComposedRefs<HTMLInputElement>(startRef, consumerRef)

	// The Label of the Field names each of the two fields, ahead of its own name.
	const labelId = joinAriaIds([useControl()?.labelledBy, picker['aria-labelledby']])

	const name = (end: 'start' | 'end') => {
		const text = intl.formatMessage(datePickerMessages[end])

		return picker['aria-label'] && !labelId ? `${picker['aria-label']} ${text}` : text
	}

	const clear = resolveOption(picker.clearable ?? true, { label: '' })

	// The two clear buttons need two names, so a label of the consumer takes the
	// name of the field after it.
	const clearable = (end: 'start' | 'end') =>
		clear !== null && {
			label: clear.label
				? `${clear.label} ${intl.formatMessage(datePickerMessages[end])}`
				: intl.formatMessage(datePickerMessages[end === 'start' ? 'clearStart' : 'clearEnd']),
		}

	// While only one field holds a date, each error is the error of the other field.
	// Without an error of the picker, `undefined` lets a DateInput report its own
	// typed-entry error.
	const isInvalid = (end: 'start' | 'end') => {
		if (picker.invalid !== undefined) return picker.invalid

		if (draft.missing && draft.missing !== end) return false

		return draft.refused || state.invalid || undefined
	}

	const field = {
		format: picker.format,
		min: picker.min,
		max: picker.max,
		isDayDisabled: picker.isDayDisabled,
		size: picker.size,
		disabled: state.disabled,
		readOnly: state.readOnly,
		required: state.required,
	}

	const calendarButton = (end: 'start' | 'end') => {
		const open = state.open && state.activeEnd === end

		return (
			<DatePickerCalendarButton
				ref={end === 'start' ? state.startButtonRef : state.endButtonRef}
				open={open}
				// readOnly blocks the open, but a controlled `open` can still close.
				disabled={state.disabled || (state.readOnly && !open)}
				aria-describedby={end === 'start' ? startId : endId}
				onActivate={() => (open ? state.onOpenChange(false) : state.openEnd(end))}
			/>
		)
	}

	return (
		<DateInputResetContext value={resets}>
			<DateInputNameContext value={formName}>
				<div
					data-slot="control"
					// A density scope, because the widths of the fields step with their text.
					data-density={picker.size}
					ref={setReference}
					className={cn(k.range.group, picker.className)}
					{...getReferenceProps({
						onBlur: (event: FocusEvent<HTMLElement>) => {
							draft.settle(event, state.open)

							state.onReferenceBlur(event)
						},
						onInput: draft.reopen,
						// After the handler of the DateInput, whose Enter commits its text. An
						// Enter on the calendar button opens the calendar.
						onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
							const typing = event.target instanceof HTMLInputElement && !isComposing(event)

							if (typing && event.key === 'Enter') draft.close()
						},
					})}
				>
					<span id={startId} hidden>
						{name('start')}
					</span>
					<span id={endId} hidden>
						{name('end')}
					</span>
					<div className={cn(k.control, k.range.field)}>
						<ControlUnnamed>
							<DateInput
								{...field}
								ref={setStartRef}
								id={state.triggerId}
								value={draft.start}
								onValueChange={(date) => draft.setEnd('start', date)}
								invalid={isInvalid('start')}
								clearable={clearable('start')}
								prefix={picker.prefix}
								suffix={calendarButton('start')}
								onKeyDown={(event) => state.onFieldKeyDown('start', event)}
								// Passed raw: the Input beneath DateInput merges the label and the
								// description of the Field.
								aria-labelledby={joinAriaIds([picker['aria-labelledby'], startId])}
								aria-describedby={joinAriaIds([picker['aria-describedby'], draft.describedBy])}
							/>
						</ControlUnnamed>
					</div>
					{/* The id of the Field names the start field, so the end field takes its own. */}
					<Control id={endInputId} className={cn(k.range.field)}>
						<DateInput
							{...field}
							ref={endRef}
							value={draft.end}
							onValueChange={(date) => draft.setEnd('end', date)}
							invalid={isInvalid('end')}
							clearable={clearable('end')}
							suffix={calendarButton('end')}
							onKeyDown={(event) => state.onFieldKeyDown('end', event)}
							aria-labelledby={joinAriaIds([labelId, endId])}
							aria-describedby={joinAriaIds([state.describedBy, draft.describedBy])}
						/>
					</Control>
					{draft.message && <div className={cn(k.range.message)}>{draft.message}</div>}
				</div>
			</DateInputNameContext>
		</DateInputResetContext>
	)
}
