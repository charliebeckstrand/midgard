'use client'

import { useCallback } from 'react'
import type { SetValue } from '../../hooks/use-controllable'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useControlName } from './use-control-name'
import { useControlProps } from './use-control-props'
import { useControlScope } from './use-control-scope'

/** The reset option of a picker state hook, which passes it to {@link useControlPickerField}. @internal */
export type PickerResetOption = {
	/**
	 * Runs after a reset of the value: a reset of the Form that binds `name`
	 * while no `value` prop controls the picker (see `useFormValue`).
	 */
	onReset?: () => void
}

type PickerFieldOptions<T> = PickerResetOption & {
	/** The Form field name. It binds the value to an enclosing `<Form>`. */
	name: string | undefined
	value: T | null | undefined
	defaultValue: T | undefined
	onValueChange: ((value: T | null) => void) | undefined
	disabled: boolean | undefined
	readOnly: boolean | undefined
	/** The `required` prop of the picker. It wins over the enclosing Control. */
	required: boolean | undefined
	/** The `id` prop of the picker. It wins over the enclosing Control. */
	id: string | undefined
	/** The `aria-describedby` prop of the picker. It merges ahead of the ids of the field. */
	'aria-describedby': string | undefined
	/** The `aria-labelledby` prop of the picker. It merges after the id of the Field label. */
	'aria-labelledby': string | undefined
	/** The `invalid` prop of the picker. It sets the validation state on or off. */
	invalid: boolean | undefined
}

/**
 * The field binding that each popover picker shares: the Form value, the
 * Control cascade, and the trigger id.
 *
 * An explicit prop wins over the enclosing Control. The field error merges
 * with an ambient error severity, and an explicit `invalid` wins over both.
 * The consumer `aria-describedby` merges ahead of the ids of the field. A
 * consumer `aria-labelledby` merges after the id of the Field label, because
 * an `aria-labelledby` hides the native label of the trigger. While
 * the picker is disabled or read-only, `setValue` writes nothing. A controlled `open` can still
 * show the panel, so this rule covers each write path, and not only the open
 * paths.
 *
 * @returns `value`, the guarded `setValue`, `setTouched`, and `field`, the
 * resolved props of the trigger.
 * @internal
 */
export function useControlPickerField<T>({
	name: nameProp,
	value,
	defaultValue,
	onValueChange,
	onReset,
	disabled,
	readOnly,
	required,
	id,
	'aria-describedby': ariaDescribedBy,
	'aria-labelledby': ariaLabelledby,
	invalid,
}: PickerFieldOptions<T>) {
	const name = useControlName(nameProp)

	const bound = useFormValue<T>(name, { value, defaultValue, onValueChange, onReset })

	const controlProps = useControlProps({
		id,
		disabled,
		readOnly,
		required,
		invalid: bound.invalid,
		explicitInvalid: invalid,
		'aria-labelledby': ariaLabelledby,
		'aria-describedby': ariaDescribedBy,
	})

	const scope = useControlScope(name, controlProps.id, controlProps)

	const resolvedReadOnly = controlProps.readOnly === true

	const refused = controlProps.disabled === true || resolvedReadOnly

	const { setValue: setBound } = bound

	const setValue = useCallback(
		(next: SetValue<T>) => {
			if (refused) return

			setBound(next)
		},
		[refused, setBound],
	)

	return {
		value: bound.value,
		setValue,
		setTouched: bound.setTouched,
		field: {
			triggerId: scope.id,
			describedBy: controlProps['aria-describedby'],
			labelledBy: controlProps['aria-labelledby'],
			disabled: controlProps.disabled === true,
			readOnly: resolvedReadOnly,
			required: controlProps.required,
			invalid: controlProps.invalid,
			validation: controlProps.validation,
		},
	}
}
