'use client'

import { useComposedRefs } from 'motion/react'
import { type ComponentProps, type ReactNode, useRef, useState } from 'react'
import { ControlTargetsContext } from '../../components/control/context'
import { Fieldset } from '../../components/fieldset'
import { cn } from '../../core/cn'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { ControlLockContext, useControlLock } from '../../primitives/control/context'
import { FormProvider } from '../../primitives/form/context'
import { createFormFieldTargets } from '../../primitives/form/form-field-targets'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { useIntl } from '../../primitives/intl/use-intl'
import type { FormSubmitHandler, SubmitOutcome, ValidateOn, Validators } from './engine/types'
import { FormOuterLockContext } from './form-filters/context'
import { useFormNativeLock } from './use-form-native-lock'
import { useFormReducer } from './use-form-reducer'

const messages = defineMessages({
	submitting: {
		id: 'ui.form.submitting',
		defaultMessage: 'Submitting',
		description: 'Spoken while a form sends its values, after the reader submits it.',
	},
})

/** Props for {@link Form}. `T` is the record of the form values, and `defaultValues` gives its keys and types. */
export type FormProps<T extends Record<string, unknown>> = {
	/**
	 * The first values of the form. Their keys and types define the fields. They
	 * are the one source of the first state of a bound control. The form thus
	 * ignores the `defaultValue` or `defaultChecked` of a bound control
	 * (CONVENTIONS §7.2).
	 */
	defaultValues: T
	/**
	 * The controlled values of the form. When the reference changes, the form
	 * replaces its values and moves the baseline that it compares to find a
	 * dirty field. The `touched`, `errors`, and `submitting` state does not
	 * change. `undefined` syncs the form to `defaultValues` by the same rule.
	 * Give a stable reference: a new object on each render syncs again and again.
	 */
	values?: T
	/** A validator for each field. Make the map from a schema with {@link zodResolver}. */
	validate?: Validators<T>
	/**
	 * When validators run.
	 * @defaultValue 'touched'
	 */
	validateOn?: ValidateOn
	/** Fires when a submit passes client validation, with the values and the form helpers. */
	onSubmit?: FormSubmitHandler<T>
	/**
	 * Fires when a submit attempt reaches its terminal outcome, with that outcome.
	 * Without `onSubmit`, a submit that passes validation settles with
	 * `{ ok: true, values }`.
	 */
	onSettled?: (outcome: SubmitOutcome<T>) => void
	/**
	 * Fires when client validation refuses a submit, with the failed fields only,
	 * and the issue of the whole form or `null`.
	 *
	 * A refused submit returns before `onSubmit`, and `onSettled` reports only a
	 * terminal outcome, so nothing else marks the attempt. To the caller a refused
	 * submit and no submit look the same. Use this callback to count the attempt
	 * or to announce the refusal. When a field has an issue, the form already
	 * moves the focus to the first invalid control, and a callback that moves the
	 * focus wins. Server-side issues arrive through `helpers.setErrors` or a
	 * `{ fieldErrors }` return, not here. Every field present carries at least
	 * one issue. The map is empty only when the rule of the whole form alone
	 * refuses the submit (see `zodResolver`). Then `formError` holds its issue,
	 * and the focus stays where it is, because no field has an issue.
	 */
	onInvalidSubmit?: (errors: Partial<Record<keyof T, string[]>>, formError: string | null) => void
	/** Fires when the form resets. */
	onReset?: () => void
	/**
	 * Disables the form's `<Fieldset>`, and with it each control and button of
	 * the form. A submit makes only the fields read-only.
	 * @defaultValue false
	 */
	disabled?: boolean
	children: ReactNode
} & Omit<ComponentProps<'form'>, 'onSubmit' | 'onReset' | 'children' | 'values'>

/**
 * A form that holds the values, the validation, and the submit of its fields.
 * The values take the type of `defaultValues`. A reducer holds its state: the
 * dirty, touched, error, and submit state of the fields. The form validates on
 * the `validateOn` trigger, and locks its parts while a submit runs. It renders
 * a `<form>` with `display: contents`, so it adds no box to the layout. A field
 * reads and changes the state through the context hooks ({@link useFormField},
 * {@link useFormStatus}, {@link useFormActions}), not through props.
 *
 * @remarks
 * The form holds its own values from `defaultValues`. To control it, give a
 * stable `values` reference, and the form syncs to each new reference. Each
 * field subscribes to its own part of the state through an external store. A
 * keystroke thus renders only that field again, not the whole tree. A submit
 * waits for `onSubmit`. It shows a returned `{ fieldErrors }`, a returned
 * `{ formError }` (an issue of the whole form), or a thrown error. A token that only goes up tells the submit when a newer reset or an
 * unmount superseded it. A native reset of the `<form>` does not change the
 * inputs: the form cancels it and resets its bound fields.
 *
 * A refused submit moves the focus to the first invalid control, in the order
 * of the document. A mounted {@link FormErrorSummary} takes the focus in its
 * place, and an `onInvalidSubmit` that moves the focus wins.
 *
 * While a submit runs, the form announces it politely and locks its parts. It
 * locks the Control scope, so each field is read-only and each `Button` is
 * inert, and a bound control cannot write its field. Nothing is disabled, so
 * the focused field or button keeps the focus. The form ignores a second
 * submit until the first one ends. A form in a locked scope, such as a
 * read-only `Fieldset`, stays locked. A filter bar in the form escapes only the
 * submit lock: it keeps the lock around the form.
 *
 * A native field reads no lock scope, so the form locks it from the DOM. Each
 * `<input>`, `<select>`, and `<textarea>` that the `<form>` owns refuses an
 * edit. The form cancels the edit, or puts back the value of the field at the
 * start of the submit. No handler of the app sees the refused edit. A
 * native field in a portal is outside the `<form>`, so it stays live, and so
 * does a field that mounts during the submit.
 *
 * The `<form>` sets `noValidate`, so a native constraint such as `type="url"` or
 * `required` never stops a submit before the validators run. Otherwise the
 * browser bubble takes the place of the app message, and the other fields show
 * no error. Each constraint therefore needs a validator. Pass
 * `noValidate={false}` to turn native validation back on.
 *
 * The parts of the module act on the state of the form. Put a
 * {@link FormSubmit}, a {@link FormReset}, a {@link FormError}, or a
 * {@link FormErrorSummary} anywhere inside the form.
 *
 * @typeParam T - Shape of the form-value record.
 */
export function Form<T extends Record<string, unknown>>({
	defaultValues,
	values,
	validate,
	validateOn = 'touched',
	onSubmit,
	onSettled,
	onInvalidSubmit,
	onReset,
	disabled,
	className,
	children,
	ref,
	...props
}: FormProps<T>) {
	const intl = useIntl()

	// The controls of the form register their ids here. FormErrorSummary reads
	// them, and a refused submit focuses the first invalid control by them.
	const [targets] = useState(createFormFieldTargets)

	const {
		formState,
		store,
		actions,
		handleSubmit,
		handleReset,
		resets,
		failures,
		formErrorWrites,
	} = useFormReducer({
		defaultValues,
		values,
		validate,
		validateOn,
		onSubmit,
		onSettled,
		onInvalidSubmit,
		onReset,
		targets,
	})

	// Only the busy state of FormSubmit shows that a submit runs, and a screen
	// reader does not speak it. The empty message ends the run, so each submit
	// speaks again.
	useA11yAnnouncements(formState.submitting ? intl.formatMessage(messages.submitting) : '')

	// A native field reads no lock scope, so the form refuses its edits itself.
	const formRef = useRef<HTMLFormElement>(null)

	const setFormRef = useComposedRefs(formRef, ref)

	useFormNativeLock(formRef, formState.submitting)

	// A Form in a locked scope stays locked. The submit lock adds to that lock.
	const lockedByAncestor = useControlLock()

	return (
		<FormProvider
			store={store}
			actions={actions}
			resets={resets}
			failures={failures}
			formErrorWrites={formErrorWrites}
			locked={formState.submitting}
			targets={targets}
		>
			<form
				ref={setFormRef}
				data-slot="form"
				noValidate
				onSubmit={handleSubmit}
				onReset={handleReset}
				className={cn('contents', className)}
				{...props}
			>
				{/* The fieldset only cascades `disabled`. It has no legend, so `role="none"`
				keeps it from an unnamed `group` around every form. */}
				<Fieldset role="none" disabled={disabled} className="contents">
					<ControlTargetsContext value={targets}>
						<FormOuterLockContext value={lockedByAncestor}>
							<ControlLockContext value={lockedByAncestor || formState.submitting}>
								{children}
							</ControlLockContext>
						</FormOuterLockContext>
					</ControlTargetsContext>
				</Fieldset>
			</form>
		</FormProvider>
	)
}
