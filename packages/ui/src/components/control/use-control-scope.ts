'use client'

import { useIdScope } from '../../hooks/use-id-scope'
import type { FormEmptyTest } from '../../primitives/form/form-empty'
import { isEmptyValue } from '../../primitives/form/form-empty'
import { useControlRequiredTarget, useControlTarget } from './use-control-target'

/** The required state of a control, for {@link useControlScope}. */
type ControlRequiredOptions = {
	/** The `required` state that `useControlProps` resolves. */
	required: boolean | undefined
	/** The `disabled` state that `useControlProps` resolves. The reader cannot fill a disabled control, so it is not required. */
	disabled: boolean | undefined
	/**
	 * Tells whether a value of the control is empty. Give a stable function.
	 * @defaultValue {@link isEmptyValue}
	 */
	isEmpty?: FormEmptyTest
}

/**
 * The id scope of a control that renders its own id, registered under the name
 * of its field.
 *
 * The scope id is `id`, the id that `useControlProps` resolves, or a generated
 * id when no Field, Control, or prop gives one. The hook registers the id that
 * the control renders, so a refused submit also moves the focus to a bare control.
 *
 * @param name - The field name. Pass `undefined` to register nothing.
 * @param id - The id that `useControlProps` resolves.
 * @param state - The required state. A form then refuses an empty value of the
 * field. Leave it out for a control that does not tell the reader that it is
 * required.
 * @returns The scope of {@link useIdScope}: the rendered `id`, and `sub` for the
 * ids of the parts.
 * @internal
 */
export function useControlScope(
	name: string | undefined,
	id: string | undefined,
	state?: ControlRequiredOptions,
) {
	const scope = useIdScope({ id })

	useControlTarget(name, scope.id)

	useControlRequiredTarget(name, state?.required && !state.disabled, state?.isEmpty ?? isEmptyValue)

	return scope
}
