'use client'

import { joinAriaIds, useAriaIds } from '../../hooks/use-aria-ids'
import { useDevWarning } from '../../hooks/use-dev-warning'
import { useControlDisabled, useControlLock } from '../../primitives/control/context'
import type { ValidationAttrs } from '../../utilities/validation-attrs'
import { validationAttrs } from '../../utilities/validation-attrs'
import { useControl } from './context'
import { useControlTarget } from './use-control-target'

/** Field-supplied input to {@link useControlProps}: the explicit form-field props a control passes for resolution against its `<Control>` / `<Field>` context. */
export type ControlPropsOptions = {
	id?: string
	autoComplete?: string
	disabled?: boolean
	required?: boolean
	readOnly?: boolean
	/**
	 * Consumer-supplied `aria-labelledby`. The Field label joins ahead of it, as
	 * {@link ControlPropsOptions.labelable} sets out.
	 */
	'aria-labelledby'?: string
	/**
	 * Whether a `<label for>` names the control, as it names a native input or a
	 * button. A consumer `aria-labelledby` hides that native label, so the Field
	 * label joins only a consumer `aria-labelledby`. Set `false` for a control
	 * that a `<label for>` cannot name, such as a group or a canvas: the Field
	 * label then always names it through `aria-labelledby`.
	 * @defaultValue `true`
	 */
	labelable?: boolean
	/** Consumer-supplied `aria-describedby`, merged ahead of the field's own ids. */
	'aria-describedby'?: string
	/**
	 * The name of the form field that the control binds. The control registers
	 * its id under the name with the nearest registry, such as a form, so a
	 * `FormErrorSummary` links the field to the control.
	 *
	 * A control that makes its own id when no id resolves, such as `Input`,
	 * omits the name here. It registers the id that it renders through
	 * `useControlScope`, so a bare control also links.
	 */
	name?: string
	/**
	 * Form-bound invalid state (from `useInputValue` / `useFormValue` /
	 * `useFormToggle`); OR's with an ambient `error` severity so an external form
	 * error and an ambient `<Field severity="error">` both surface.
	 */
	invalid?: boolean
	/**
	 * The `invalid` prop of the field. When it is set, it sets the validation
	 * state on or off, and the bound flag and the Control severity do not change
	 * it. When it is omitted, `invalid` and the severity give the state.
	 */
	explicitInvalid?: boolean
}

/** Resolved form-field props from {@link useControlProps}: input-over-context values for a field plus the spreadable {@link ControlPropsResult.validation} attributes. */
export type ControlPropsResult = {
	id: string | undefined
	autoComplete: string | undefined
	disabled: boolean | undefined
	required: boolean | undefined
	readOnly: boolean | undefined
	invalid: boolean | undefined
	/** The Field label and the consumer ids, or `undefined` when the native label alone names the control. */
	'aria-labelledby': string | undefined
	'aria-describedby': string | undefined
	/** Spreadable `data-*` / `aria-invalid` attributes for the resolved validation state: `error`/invalid, else the Control `severity` (`warning` / `success`), else none. */
	validation: ValidationAttrs
}

/**
 * The development warning for an explicit control id that differs from the id
 * of its `<Control>` / `<Field>`. It tells the consumer to pin the id on the
 * wrapper.
 */
function strayIdWarning(explicitId: string, wrapperId: string): string {
	return `Control: a control under a <Control> or <Field> takes the explicit id "${explicitId}", but the wrapper has the id "${wrapperId}". A <Label> that takes its htmlFor from the wrapper then points at no element. Pin the id on the wrapper: pass htmlFor="${explicitId}" to the <Field> (or the CheckboxField, RadioField, or SwitchField), or id="${explicitId}" to the <Control>.`
}

/**
 * The `aria-labelledby` of a control: the Field label, then the consumer ids.
 * A `<label for>` names a labelable control, and a consumer `aria-labelledby`
 * hides it, so the Field label joins only that list. A `<label for>` names no
 * other control, so the Field label always names it.
 */
function labelledByIds(
	fieldLabel: string | undefined,
	input: ControlPropsOptions,
): string | undefined {
	const consumer = input['aria-labelledby']

	const joins = input.labelable === false || Boolean(consumer)

	return joinAriaIds([joins && fieldLabel, consumer])
}

/**
 * Resolves the form-field props that all members of the Control cascade share:
 * id, autoComplete, disabled, required, readOnly, invalid.
 *
 * Resolution order: explicit input wins, then the wrapping `<Control>` /
 * `<Field>` context. `invalid` instead OR's the form-bound flag with the
 * context's, and `explicitInvalid` wins over both. In a locked scope, such as a `Form` that submits, `readOnly` is
 * `true` whatever the input says. In a disabled `Fieldset`, such as the one of a
 * disabled `Form`, `disabled` is `true` by the same rule.
 *
 * Does **not** resolve size. A field takes its step from the nearest density
 * scope. The Control context carries no size.
 *
 * @param input - Explicit control props from the field. Each wins over the
 * context value of the same name, except `invalid`, `aria-labelledby`, and
 * `aria-describedby`. `invalid` is OR-merged with `error` severity. The Field
 * label joins ahead of `aria-labelledby`, and the field's own ids join after
 * `aria-describedby`.
 * @returns The resolved `id`, `autoComplete`, `disabled`, `required`,
 * `readOnly`, `invalid`, and composed `aria-labelledby` and
 * `aria-describedby`; any field is `undefined` when neither input nor context
 * supplies it.
 * @remarks An `explicitInvalid` sets `invalid` on or off. Else `invalid`
 * resolves `true` from the form binding, or when the Control / Field
 * `severity` is `error`.
 * A nested `<Message>` is presentational and never marks the control
 * invalid. `validation` collapses the resolved state into a single spreadable
 * attribute object: invalid wins, then a `warning` / `success` severity. The
 * three validation rings therefore stay mutually exclusive.
 *
 * An explicit `id` that differs from the `<Control>` / `<Field>` id warns in
 * development, and the explicit id still wins. A `<Label>` takes its `htmlFor`
 * from the wrapper id, so it then points at no element. Pin the id on the
 * wrapper instead: `htmlFor` on a `<Field>`, or `id` on a `<Control>`.
 * @example
 *   const { id, disabled, required, invalid, validation } = useControlProps({
 *     id: idProp, disabled: disabledProp, required: requiredProp, invalid,
 *   })
 */
export function useControlProps(input: ControlPropsOptions = {}): ControlPropsResult {
	const control = useControl()

	// A disabled Fieldset disables each control in it, whatever the control's
	// own prop says. A bare control, outside a Field, reads it here.
	const fieldsetDisabled = useControlDisabled()

	// A locked scope, such as a form that submits, makes each field read-only,
	// whatever the field's own prop says. A bare control, outside a Field, reads
	// it here.
	const locked = useControlLock()

	// Consumer-supplied ids first, then the field's registered description /
	// error ids. Omitted when neither is present.
	const describedBy = useAriaIds(input['aria-describedby'], control?.describedBy)

	const severity = control?.severity

	const { explicitInvalid } = input

	// The `invalid` prop of the field sets the state on or off. Else a form
	// binding or an ambient `error` severity marks the control invalid. A nested
	// `<Message>` is presentational: it never drives the chrome (the ring comes
	// from severity).
	const invalid =
		explicitInvalid === undefined
			? input.invalid || severity === 'error' || undefined
			: explicitInvalid

	// Invalid wins the validation chrome; otherwise reflect a warning / success
	// severity. The three states are mutually exclusive. The `invalid` prop of the
	// field also turns off a warning or success ring.
	const reflectedSeverity =
		explicitInvalid === undefined && (severity === 'warning' || severity === 'success')
			? severity
			: undefined

	const validation = validationAttrs(invalid ? 'error' : reflectedSeverity)

	// The explicit id wins on the control, but a Label takes its `for` from the
	// wrapper id. When the two ids differ, the Label points at no element.
	const explicitId = input.id

	const wrapperId = control?.id

	const strayId = explicitId !== undefined && wrapperId !== undefined && explicitId !== wrapperId

	useDevWarning(strayId, strayId ? strayIdWarning(explicitId, wrapperId) : '')

	const id = explicitId ?? wrapperId

	useControlTarget(input.name, id)

	return {
		id,
		autoComplete: input.autoComplete ?? control?.autoComplete,
		disabled: fieldsetDisabled ? true : (input.disabled ?? control?.disabled),
		required: input.required ?? control?.required,
		readOnly: locked ? true : (input.readOnly ?? control?.readOnly),
		invalid,
		'aria-labelledby': labelledByIds(control?.labelledBy, input),
		'aria-describedby': describedBy,
		validation,
	}
}
