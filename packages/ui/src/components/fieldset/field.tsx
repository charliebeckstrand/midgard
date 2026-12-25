'use client'

import type { ComponentProps } from 'react'
import { useCallback, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useIdScope } from '../../hooks/use-id-scope'
import { k } from '../../recipes/kata/fieldset'
import type { ControlSeverity } from '../control/context'
import { ControlContext } from '../control/context'
import { useControlFieldContext } from '../control/use-control-field-context'
import { MessageView } from './message'

/**
 * Props for {@link Field}: the `name` of the form field, the `htmlFor` id pin, the
 * `required`/`autoComplete`/`disabled` control overrides, the `severity` validation surface, plus the native `<div>`
 * attributes.
 */
export type FieldProps = {
	/**
	 * The name of the form field that the Field holds. The nested control binds
	 * it, as with a `name` on the control. The Field then shows the error of the
	 * form field after its children. An error `<Message>` in the Field takes the
	 * place of that message. A `name` on the control wins for that control.
	 */
	name?: string
	/**
	 * Marks the nested control required. An enclosing `Form` refuses an empty
	 * value of a control that takes a `required` prop, and of a `RadioGroup`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	required?: boolean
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
 * Set `severity` to drive the control's validation chrome. Set `name` to
 * bind the control to an enclosing `Form` and to show its error. Nest a
 * `<Message>` to place that error, or to show other feedback.
 *
 * One Field holds one control, and each control in the Field binds its `name`. A
 * nested Field, Control, CheckboxField, RadioField, or SwitchField does not take
 * the `name`: give it to the control in there.
 */
export function Field({
	name,
	required,
	autoComplete,
	className,
	disabled,
	htmlFor,
	severity,
	children,
	...props
}: FieldProps) {
	const scope = useIdScope({ id: htmlFor })

	// The mounted messages that take the place of the default one.
	const [claims, setClaims] = useState(0)

	const claimMessage = useCallback(() => {
		setClaims((count) => count + 1)

		return () => setClaims((count) => count - 1)
	}, [])

	const value = useControlFieldContext(scope.id, {
		name,
		required,
		claimMessage: name === undefined ? undefined : claimMessage,
		autoComplete,
		disabled,
		severity,
	})

	return (
		<ControlContext value={value}>
			<div
				data-disabled={dataAttr(value.disabled)}
				className={cn(k().field, className)}
				{...props}
				data-slot="field"
			>
				{children}
				{name !== undefined && claims === 0 && <MessageView name={name} severity="error" />}
			</div>
		</ControlContext>
	)
}
