'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useRef, useState } from 'react'
import { ControlTargetsContext } from '../../components/control/context'
import { Fieldset } from '../../components/fieldset'
import { cn } from '../../core/cn'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { FormProvider } from '../../primitives/form/context'
import { createFormFieldTargets } from '../../primitives/form/form-field-targets'
import { useFormEarlyEdits } from '../../primitives/form/use-form-early-edits'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import type { FORM_OUTPUT } from './engine/form-validate'
import type {
	FieldName,
	FormChecks,
	FormSubmitHandler,
	SchemaValidators,
	SubmitOutcome,
	SubmitValues,
	ValidateOn,
	Validators,
} from './engine/types'
import { useFormReducer } from './use-form-reducer'

const messages = defineMessages({
	submitting: {
		id: 'ui.form.submitting',
		defaultMessage: 'Submitting',
		description: 'Spoken while a form sends its values, after the reader submits it.',
	},
	required: {
		id: 'ui.form.required',
		defaultMessage: 'Fill in this field.',
		description: 'The error of a required form field that the reader left empty.',
	},
	submitFailed: {
		id: 'ui.form.submitFailed',
		defaultMessage: 'Submitting did not complete. Try again.',
		description:
			'The error of a form whose submit failed for a reason that the form does not know. The server can have saved the values.',
	},
})

/**
 * Props for {@link Form}. `T` is the record of the form values, and
 * `defaultValues` gives its keys and types. `O` is the type of the value that
 * a submit gives to `onSubmit` and `onSettled`. Only `validate` gives it: the
 * output of the schema for a `schemaResolver` map. Without such a type, `O` is
 * `never`, and the handlers get `T`.
 */
export type FormProps<T extends Record<string, unknown>, O = never> = {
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
	 * change, except that the state of a removed row goes. `undefined` syncs the form to `defaultValues` by the same rule.
	 * Give a stable reference: a new object on each render syncs again and again.
	 */
	values?: T
	/**
	 * A validator for each field: a rule that answers at once. A field that must
	 * only hold a value needs none: give its control `required`. A question to the
	 * server goes in `checks`. Make the map from a schema with
	 * {@link schemaResolver}, and a submit gives the output of the schema to
	 * `onSubmit` and `onSettled`.
	 *
	 * A control that clears to no value, such as a rating, writes `undefined`,
	 * also when the default of the field is `null`. Its rule tests for both.
	 *
	 * An entry of a list can be `{ validate, row }`: a rule for the list, and a
	 * rule for each field of its rows ({@link useFormList}).
	 */
	validate?: (Validators<T> & { readonly [FORM_OUTPUT]?: never }) | SchemaValidators<T, O>
	/**
	 * One question to the server for each field that needs one, such as "is this
	 * name taken?". The form asks after the validator of the field passes. The
	 * field shows `validating` until the answer lands. The form holds the answer
	 * until the question changes, so a change of another field and a submit do not
	 * ask again. The server must still refuse the value on the write.
	 *
	 * An entry of a list is `{ row }`, with a question for each field of its rows.
	 */
	checks?: FormChecks<NoInfer<T>>
	/**
	 * When validators run. With `'submit'`, a field shows no issue of a rule before
	 * it has a result, from a submit or from `setErrors`. Each change then checks
	 * the field again, so the issue goes when the reader corrects the field.
	 * @defaultValue 'submit'
	 */
	validateOn?: ValidateOn
	/**
	 * Fires when a submit passes client validation, with the values and the form
	 * helpers. The values are the output of the schema when `validate` comes from
	 * {@link schemaResolver}.
	 *
	 * A server function can be the handler. Give it the values only, as in
	 * `onSubmit={(values) => save(values)}`: the helpers are client functions,
	 * which a server function cannot get. The values and the return must be
	 * serializable. A `SubmitResult` that the server function returns shows
	 * its issues, as the return of a client handler does.
	 */
	onSubmit?: FormSubmitHandler<T, NoInfer<SubmitValues<T, O>>>
	/**
	 * Fires when a submit attempt reaches its terminal outcome, with that outcome.
	 * Without `onSubmit`, a submit that passes validation settles with
	 * `{ ok: true, values }`, and `values` are the values that `onSubmit` would get.
	 */
	onSettled?: (outcome: SubmitOutcome<NoInfer<SubmitValues<T, O>>>) => void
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
	 * refuses the submit (see `schemaResolver`). Then `formError` holds its issue,
	 * and the focus stays where it is, because no field has an issue.
	 */
	onInvalidSubmit?: (
		errors: Partial<Record<FieldName<T>, string[]>>,
		formError: string | null,
	) => void
	/** Fires when the form resets. */
	onReset?: () => void
	/**
	 * Disables the form's `<Fieldset>`, and with it each control and button of
	 * the form. A submit makes only the fields read-only.
	 * @defaultValue false
	 */
	disabled?: boolean
	children: ReactNode
} & Omit<
	ComponentProps<'form'>,
	'onSubmit' | 'onReset' | 'children' | 'values' | 'action' | 'method'
>

/**
 * A form that holds the values, the validation, and the submit of its fields.
 * The values take the type of `defaultValues`. A reducer holds its state: the
 * dirty, touched, error, and submit state of the fields. The form validates on
 * the `validateOn` trigger, and locks its parts while a submit runs. It renders
 * a `<form>` with `display: contents`, so it adds no box to the layout. A field
 * reads and changes the state through the context hooks ({@link useFormField},
 * {@link useFormStatus}, {@link useFormSelector}, {@link useFormActions}), not
 * through props. A part that reads the whole form, such as the marks of a tab
 * list or a Save button, goes inside the form and reads these hooks.
 *
 * @remarks
 * The form holds its own values from `defaultValues`. To control it, give a
 * stable `values` reference, and the form syncs to each new reference. Each
 * field subscribes to its own part of the state through an external store. A
 * keystroke thus renders only that field again, not the whole tree. A submit
 * waits for `onSubmit`. It shows a returned `{ fieldErrors }` or a returned
 * `{ formError }` (an issue of the whole form). For a handler that throws, it
 * shows a default message in the language of the reader. The form never shows
 * the text of the error. The error goes to `onSettled`. An issue that the handler set
 * before the throw stays in its place. A token that only goes up tells the submit when a newer reset, an
 * unmount, or a hide by `<Activity>` superseded it. A native reset of the `<form>` does not change the
 * inputs: the form cancels it and resets its bound fields. The form acts only
 * on the submit and the reset of its own `<form>`. React sends the events of a
 * form in a portal, such as a form in a `Dialog`, up the tree of components.
 * These events do not submit or reset this form.
 *
 * A submit runs each validator again. It keeps each answer of a check that it
 * has, and waits for each open check, with no debounce. While it waits, it
 * holds the lock, as while `onSubmit` runs. A check that fails, or has no answer
 * in 10 seconds, does not refuse the submit. A reset, an unmount, or a hide by
 * `<Activity>` drops a submit that waits.
 *
 * A check that gives an issue while its control has the focus announces that
 * issue politely, so a reader in the field hears the result. A check that
 * passes announces nothing.
 *
 * A refused submit moves the focus to the first invalid control, in the order
 * of the document. In a set of radios, the focus goes to the checked radio,
 * as for Tab. An `onInvalidSubmit` that moves the focus wins.
 *
 * A form in a panel that closes, such as a `Dialog`, a `Sheet`, or a `Drawer`,
 * marks no field touched. Thus the blur of the close does not show the error of
 * an empty field while the panel leaves.
 *
 * A control that holds text it cannot read, such as half a date in a
 * `DateInput`, also refuses the submit. Its field then has the issue of the
 * control. The issue of a rule wins over it, unless the text left the value of
 * the field empty and the control shows a message of its own.
 *
 * While a submit runs, the form announces it politely and locks its parts. It
 * locks the Control scope, so each field is read-only and each `Button` is
 * inert, and a bound control cannot write its field. Nothing is disabled, so
 * the focused field or button keeps the focus. The form ignores a second
 * submit until the first one ends. A form in a locked scope, such as a
 * read-only `Fieldset`, stays locked. The submit lock covers only the fields of
 * this form: a filter bar in the form holds its own fields, so it stays live,
 * but it keeps each lock scope around it.
 *
 * A native field reads no lock scope, so the lock scope of the form locks it
 * from the DOM (`useControlNativeLock`). Each `<input>`, `<select>`, and
 * `<textarea>` in the `<form>` refuses an edit, unless a nested scope with its
 * own element holds it, such as a filter bar. The lock cancels the edit, or
 * puts back the last value of the field. No handler of the app sees the
 * refused edit. A bare text field also takes `aria-readonly="true"` while the
 * lock holds. A native field in a portal is outside the `<form>`, so it stays
 * live.
 *
 * The `<form>` sets `noValidate`, so a native constraint such as `type="url"` or
 * `required` never stops a submit before the validators run. Otherwise the
 * browser bubble takes the place of the app message, and the other fields show
 * no error. Each constraint except `required` therefore needs a validator. Pass
 * `noValidate={false}` to turn native validation back on.
 *
 * A control that is `required` needs no validator. The form refuses its field
 * while it is empty, and shows "Fill in this field." in the language of the
 * reader. The validator and the check of the field run only for a value that is
 * not empty. Empty is no value, blank text, an empty list, an unticked
 * `Checkbox`, a `Switch` that is off, and a `Rating` with no star. `0` is a
 * value, and so is `false` that the reader selects from a set of options. The form
 * reads the value of its field, also for a control with a `value` prop. When a
 * control starts or stops being required, the form checks a field that shows its
 * result again.
 *
 * Only a control that is mounted and not disabled makes its field required, also
 * in a closed tab that keeps its state. A form that mounts one step at a time
 * therefore needs a validator for a field of another step. A control with no
 * `required` prop, such as a `CheckboxGroup`, a `Calendar`, or a `SignaturePad`,
 * needs a validator too, also in a required `Control`. The one exception is a
 * `RadioGroup`, which takes the state of the `Control`. A field that needs words
 * of its own keeps its validator, and leaves `required` off.
 *
 * A field can hold a list of objects, and {@link useFormList} gives its rows. A
 * field of a row has its path as its name, such as `stops.1.day`, in a control,
 * in a `Message`, and in a server issue. A value of the form is a plain list, so
 * a submit gives plain rows.
 *
 * Before hydration, the browser submits the `<form>` itself. The form
 * therefore sets `method="post"`, so the values go in the body of the request.
 * In the URL, the history and the server logs keep each value, a password too.
 * Text and checks that the reader enters before hydration go into the store
 * after it. A chosen file does not, nor an edit in a `Suspense` boundary that
 * hydrates after the form. React puts back the text of a `Textarea` that has a
 * default.
 * After hydration, the form always cancels the native submit. Thus it takes no
 * `action` or `method`, because they can only send the values to a different
 * place before hydration.
 *
 * A submit that saves makes its values the new defaults. The form is then clean,
 * and a reset goes back to these values. To go back to other values, such as an
 * empty form after each save, call `helpers.reset` in `onSubmit`. A handler that
 * did not save, and has no issue to show, returns `{ saved: false }`.
 *
 * The parts of the module act on the state of the form. Put a
 * {@link FormSubmit}, a {@link FormReset}, or a {@link FormError}
 * anywhere inside the form. A {@link FormGuard} asks before the reader loses unsaved edits, and a {@link FormDraft} keeps them
 * through a refresh.
 *
 * The store holds the values of the fields. A submit gives `onSubmit` the
 * output of `validate`. For a {@link schemaResolver} map, the output is the
 * parsed value of the schema, with each coercion, default, and trim. For a map
 * that you write, the output is the values of the fields.
 *
 * @typeParam T - Shape of the form-value record.
 * @typeParam O - Shape of the value that a submit gives to `onSubmit`, or
 * `never` for `T`.
 */
export function Form<T extends Record<string, unknown>, O = never>({
	defaultValues,
	values,
	validate,
	checks,
	validateOn = 'submit',
	onSubmit,
	onSettled,
	onInvalidSubmit,
	onReset,
	disabled,
	className,
	children,
	ref,
	...props
}: FormProps<T, O>) {
	const intl = useIntl()

	const formRef = useRef<HTMLFormElement>(null)

	const setRef = useComposedRefs(formRef, ref)

	useFormEarlyEdits(formRef)

	// The controls of the form register their ids here. FormError reads
	// them, and a refused submit focuses the first invalid control by them.
	const [targets] = useState(createFormFieldTargets)

	const { formState, store, actions, handleSubmit, handleReset, resets, notice } = useFormReducer({
		defaultValues,
		values,
		validate,
		checks,
		validateOn,
		onSubmit,
		onSettled,
		onInvalidSubmit,
		onReset,
		failureMessage: intl.formatMessage(messages.submitFailed),
		requiredMessage: intl.formatMessage(messages.required),
		targets,
	})

	// Only the busy state of FormSubmit shows that a submit runs, and a screen
	// reader does not speak it. The empty message ends the run, so each submit
	// speaks again.
	useA11yAnnouncements(formState.submitting ? intl.formatMessage(messages.submitting) : '')

	return (
		<FormProvider
			store={store}
			actions={actions}
			resets={resets}
			notice={notice}
			submitting={formState.submitting}
			targets={targets}
		>
			<form
				ref={setRef}
				data-slot="form"
				noValidate
				onSubmit={handleSubmit}
				onReset={handleReset}
				className={cn('contents', className)}
				{...props}
				method="post"
			>
				{/* The fieldset only cascades `disabled`, and its scope holds the bare
				native fields of the form while a submit runs. It has no legend, so
				`role="none"` keeps it from an unnamed `group` around every form. */}
				<Fieldset role="none" disabled={disabled} className="contents">
					<ControlTargetsContext value={targets}>{children}</ControlTargetsContext>
				</Fieldset>
			</form>
		</FormProvider>
	)
}
