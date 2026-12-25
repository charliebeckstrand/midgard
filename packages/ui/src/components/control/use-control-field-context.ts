'use client'

import { useCallback, useMemo } from 'react'
import type { A11yRelation } from '../../hooks/a11y/use-a11y-scope'
import { useA11yScope } from '../../hooks/a11y/use-a11y-scope'
import { useMountedRef } from '../../hooks/use-mounted-ref'
import { useControlDisabled, useControlLock } from '../../primitives/control/context'
import type { ControlContextValue, ControlSeverity, ControlVariant } from './context'
import { useControl } from './context'

/** The Label names the field, and the Description and the error Message describe it. */
const CONTROL_SLOTS = {
	label: 'labelledby',
	description: 'describedby',
	error: 'describedby',
} as const satisfies Record<string, A11yRelation>

/**
 * The axes a field wrapper can layer over the inherited cascade. Every other
 * key passes through from the parent unchanged.
 *
 * @internal
 */
type ControlFieldOverrides = {
	/** Not inherited: a nested wrapper holds another field. */
	name?: string
	/** Not inherited, as `name`. */
	claimMessage?: () => () => void
	autoComplete?: string
	/** ORed with the parent, so a field cannot re-enable a disabled ancestor. */
	disabled?: boolean
	/** ORed with the parent, so a field cannot make a read-only ancestor editable. */
	readOnly?: boolean
	required?: boolean
	severity?: ControlSeverity
	variant?: ControlVariant
}

/**
 * Builds the `ControlContext` value a field wrapper broadcasts. It inherits the
 * parent control cascade, except the `name`, and adds the `useA11yScope` of the field id, with
 * the label, description, and error slots.
 *
 * The field wrappers share it. {@link ControlField} (the envelope behind
 * `CheckboxField` / `RadioField` / `SwitchField`) passes no overrides and
 * inherits everything but the name. `Field` passes its own `name`, `required`,
 * `autoComplete`, `disabled`, and `severity` props. `Control` passes all of its own cascade props.
 *
 * @param id - The scoped field id the context broadcasts and the a11y slots key off.
 * @param overrides - The wrapper's own props, where it has them.
 * @returns A memoized {@link ControlContextValue} to pass into `ControlContext`.
 * @internal Not on the barrel: backs the field wrappers.
 */
export function useControlFieldContext(
	id: string,
	overrides: ControlFieldOverrides = {},
): ControlContextValue {
	const parent = useControl()

	// A disabled Fieldset disables each field in it, as a disabled ancestor does.
	const fieldsetDisabled = useControlDisabled()

	// A locked scope, such as a form that submits, makes each field read-only, as
	// a read-only ancestor does.
	const locked = useControlLock()

	const scope = useA11yScope({ id, slots: CONTROL_SLOTS })

	// React runs the effects of a child before the effects of its parent. A slot
	// that mounts in the first commit of the field thus reads `false`, and a slot
	// that mounts in a later commit reads `true`.
	const mountedRef = useMountedRef()

	const isMounted = useCallback(() => mountedRef.current, [mountedRef])

	const { name, claimMessage, autoComplete, disabled, readOnly, required, severity, variant } =
		overrides

	// Keyed on the destructured values, not the `overrides` object: call sites
	// pass a fresh literal each render, which would defeat the memo.
	return useMemo<ControlContextValue>(
		() => ({
			id,
			name,
			claimMessage,
			autoComplete: autoComplete ?? parent?.autoComplete,
			disabled: fieldsetDisabled || disabled || parent?.disabled,
			readOnly: locked ? true : readOnly || parent?.readOnly,
			required: required ?? parent?.required,
			severity: severity ?? parent?.severity,
			variant: variant ?? parent?.variant,
			isMounted,
			describedBy: scope.ariaProps['aria-describedby'],
			labelledBy: scope.ariaProps['aria-labelledby'],
			labelId: scope.ids.label,
			descriptionId: scope.ids.description,
			messageId: scope.ids.error,
			registerLabel: scope.register.label,
			registerDescription: scope.register.description,
			registerMessage: scope.register.error,
		}),
		[
			id,
			name,
			claimMessage,
			autoComplete,
			disabled,
			readOnly,
			required,
			severity,
			variant,
			parent,
			fieldsetDisabled,
			locked,
			isMounted,
			scope,
		],
	)
}
