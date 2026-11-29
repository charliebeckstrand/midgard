'use client'

import type { ChangeEventHandler, ComponentProps, FocusEventHandler } from 'react'
import { useAriaIds } from '../../hooks/use-aria-ids'
import { type ControlVariant, useControl } from '../control/context'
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
	onBlur,
	'aria-labelledby': ariaLabelledby,
	'aria-describedby': ariaDescribedBy,
}: InputControlOptions<E>) {
	const control = useControl()

	const labelledBy = useAriaIds(ariaLabelledby && control?.labelledBy, ariaLabelledby)

	const valueState = useInputValue<E>({ name, value, onChange, onBlur })

	const shared = useControlProps({
		id,
		autoComplete,
		disabled,
		required,
		readOnly,
		'aria-describedby': ariaDescribedBy,
		invalid: valueState.invalid,
		explicitInvalid: invalid,
	})

	const scope = useControlScope(name, shared.id)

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
			'aria-labelledby': labelledBy,
			'aria-describedby': shared['aria-describedby'],
			...shared.validation,
		},
		variant: useControlVariant(variant),
	}
}
