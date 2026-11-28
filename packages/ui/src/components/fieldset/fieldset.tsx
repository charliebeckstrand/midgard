'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import {
	ControlDisabledContext,
	ControlLockContext,
	useControlDisabled,
	useControlLock,
} from '../../primitives/control/context'
import { k } from '../../recipes/kata/fieldset'

/** Props for {@link Fieldset}: the `readOnly` group lock, plus the native `<fieldset>` attributes. */
export type FieldsetProps = {
	/**
	 * Makes each control in the group read-only, and makes each `Button` in it
	 * inert. A `Button` with `lockable={false}` stays live.
	 * @defaultValue `false`, or `true` inside a locked scope, such as a `Form` that submits.
	 */
	readOnly?: boolean
} & ComponentProps<'fieldset'>

/**
 * A group of related form controls, in a native `<fieldset>`. Caption it with a
 * `<Legend>` and lay out each control as a `<Field>` (`<Label>`, the control,
 * `<Description>`, and `<Message>`).
 *
 * @remarks Client component. A native `<fieldset disabled>` disables only the
 * form-associated elements in it. A disabled Fieldset thus also disables the
 * Control cascade. Then a control that is not form-associated, such as a
 * `SignaturePad` or the track of a `RangeSlider`, is disabled too. A Fieldset
 * in a disabled Fieldset stays disabled, as in HTML.
 *
 * A read-only Fieldset locks its scope, as a `Form` does while it submits. Each
 * field keeps the focus and its value, but the user cannot change the value. A
 * Fieldset in a locked scope stays locked, so `readOnly={false}` does not
 * unlock a `Form` that submits.
 */
export function Fieldset({ className, readOnly, ...props }: FieldsetProps) {
	const disabledByAncestor = useControlDisabled()

	const lockedByAncestor = useControlLock()

	return (
		<ControlDisabledContext value={disabledByAncestor || props.disabled === true}>
			<ControlLockContext value={lockedByAncestor || readOnly === true}>
				<fieldset data-slot="fieldset" className={cn(k().base, className)} {...props} />
			</ControlLockContext>
		</ControlDisabledContext>
	)
}
