'use client'

import { useIdScope } from '../../hooks/use-id-scope'
import type { FormEmptyTest } from '../../primitives/form/form-empty'
import { isEmptyValue } from '../../primitives/form/form-empty'
import { useControlRequiredTarget, useControlTarget } from './use-control-target'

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
 * @param required - The `required` state that `useControlProps` resolves. A form
 * then refuses an empty value of the field. Leave it out for a control that
 * does not tell the reader that it is required.
 * @param isEmpty - Tells whether a value of the control is empty. Give a stable function.
 * @defaultValue isEmpty - {@link isEmptyValue}
 * @returns The scope of {@link useIdScope}: the rendered `id`, and `sub` for the
 * ids of the parts.
 * @internal
 */
export function useControlScope(
	name: string | undefined,
	id: string | undefined,
	required?: boolean,
	isEmpty: FormEmptyTest = isEmptyValue,
) {
	const scope = useIdScope({ id })

	useControlTarget(name, scope.id)

	useControlRequiredTarget(name, required, isEmpty)

	return scope
}
