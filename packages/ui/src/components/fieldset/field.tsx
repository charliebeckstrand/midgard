'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useIdScope } from '../../hooks/use-id-scope'
import { k } from '../../recipes/kata/fieldset'
import type { ControlSeverity } from '../control/context'
import { ControlContext } from '../control/context'
import { useControlFieldContext } from '../control/use-control-field-context'

/**
 * Props for {@link Field}: the `htmlFor` id pin, the `autoComplete`/`disabled`
 * control overrides, the `severity` validation surface, plus the native `<div>`
 * attributes.
 */
export type FieldProps = {
	/** The `autocomplete` token of the nested control, such as `email`. */
	autoComplete?: string
	/**
	 * Disables the nested control.
	 * @defaultValue `false`, or `true` inside a disabled Control or Field.
	 */
	disabled?: boolean
	/** Pins the generated control id instead of auto-generating one. */
	htmlFor?: string
	/**
	 * Validation / status severity broadcast to the nested control (driving its color and, for `error`, `aria-invalid`) and used as the tone of a nested `<Message>` that sets no `severity` and has no form binding.
	 * @defaultValue No severity: the field shows no validation color. An enclosing Control or Field can set one.
	 */
	severity?: ControlSeverity
} & ComponentProps<'div'>

/**
 * A `<div>` around one form control and its satellites (`<Label>`,
 * `<Description>`, `<Message>`). The wrapper provisions a `<Control>` context, so they
 * share a generated id and `aria-labelledby`/`aria-describedby` wiring. Inherits
 * autoComplete, readOnly, required, severity, size, and variant from an
 * enclosing Control, and merges `disabled` with the parent's.
 *
 * @remarks Supply `htmlFor` to pin the control id; otherwise one is generated.
 * Set `severity` to drive the control's validation chrome. Nest a `<Message>`
 * (optionally form-bound via its `name`) to render feedback below the control.
 */
export function Field({
	autoComplete,
	className,
	disabled,
	htmlFor,
	severity,
	children,
	...props
}: FieldProps) {
	const scope = useIdScope({ id: htmlFor })

	const value = useControlFieldContext(scope.id, { autoComplete, disabled, severity })

	return (
		<ControlContext value={value}>
			<div
				data-disabled={dataAttr(value.disabled)}
				className={cn(k().field, className)}
				{...props}
				data-slot="field"
			>
				{children}
			</div>
		</ControlContext>
	)
}
