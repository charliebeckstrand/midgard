'use client'

import type { ChangeEventHandler, ComponentProps, FocusEventHandler } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import type { ControlVariant } from '../control/context'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { useControlVariant } from '../control/use-control-variant'
import { useInputValue } from './use-input-value'

/**
 * The props of a text control that {@link useInputControl} resolves against
 * the Form, Control, and glass context.
 *
 * @internal
 */
export type InputControlOptions<E extends HTMLInputElement | HTMLTextAreaElement> = {
	id?: string
	name?: string
	autoComplete?: string
	disabled?: boolean
	required?: boolean
	readOnly?: boolean
	invalid?: boolean
	variant?: ControlVariant
	value?: ComponentProps<'input'>['value'] | null
	defaultValue?: ComponentProps<'input'>['defaultValue']
	onChange?: ChangeEventHandler<E>
	onValueChange?: (value: string) => void
	onBlur?: FocusEventHandler<E>
	'aria-labelledby'?: string
	'aria-describedby'?: string
}

/**
 * The control setup that Input and Textarea share. It resolves the value
 * cascade of {@link useInputValue}, the Control cascade of
 * {@link useControlProps}, the scoped id, the name, the surface variant, and
 * the validation attributes.
 *
 * @param options - The text-control props of the caller.
 * @returns `attrs` to spread on the `<input>` or the `<textarea>`; the surface
 * `variant` of {@link useControlVariant}.
 * @remarks `defaultValue` reaches the element only while the control is
 * uncontrolled. An explicit `invalid` sets the validation state on or off.
 * When `invalid` is omitted, the state comes from the bound field and the
 * Control cascade, which includes a warning or success severity of a Field.
 * A consumer `aria-labelledby` merges after the id of the Field label, because
 * an `aria-labelledby` hides the native label of the control. Without a
 * consumer id, the control takes no `aria-labelledby`, and the Field label
 * names it through its `for`.
 * `onValueChange` gets the text of each edit after `onChange`, and before a
 * bound field writes the text. A `preventDefault()` in `onChange` does not
 * stop it, because the element already holds the new text.
 * @internal
 */
export function useInputControl<E extends HTMLInputElement | HTMLTextAreaElement>({
	id,
	name,
	autoComplete,
	disabled,
	required,
	readOnly,
	invalid,
	variant,
	value,
	defaultValue,
	onChange,
	onValueChange,
	onBlur,
	'aria-labelledby': ariaLabelledby,
	'aria-describedby': ariaDescribedBy,
}: InputControlOptions<E>) {
	// The value callback runs whatever the caller does (CONVENTIONS.md §3.9).
	const handleChange = onValueChange
		? composeEventHandlers(onChange, (event) => onValueChange(event.target.value), {
				checkForDefaultPrevented: false,
			})
		: onChange

	const valueState = useInputValue<E>({ name, value, onChange: handleChange, onBlur })

	const shared = useControlProps({
		id,
		autoComplete,
		disabled,
		required,
		readOnly,
		'aria-labelledby': ariaLabelledby,
		'aria-describedby': ariaDescribedBy,
		invalid: valueState.invalid,
		explicitInvalid: invalid,
	})

	const scope = useControlScope(name, shared.id, {
		required: shared.required,
		disabled: shared.disabled,
	})

	return {
		attrs: {
			id: scope.id,
			name,
			autoComplete: shared.autoComplete,
			disabled: shared.disabled,
			required: shared.required,
			readOnly: shared.readOnly,
			value: valueState.value,
			defaultValue: valueState.value === undefined ? defaultValue : undefined,
			onChange: valueState.onChange,
			onBlur: valueState.onBlur,
			'aria-labelledby': shared['aria-labelledby'],
			'aria-describedby': shared['aria-describedby'],
			...shared.validation,
		},
		variant: useControlVariant(variant),
	}
}
