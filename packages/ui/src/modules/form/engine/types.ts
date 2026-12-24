import type { FORM_OUTPUT } from './form-validate'

/** Per-field issue map: field key to its issue list, or `undefined` when the field is clean. */
export type Errors = Record<string, string[] | undefined>

/**
 * Per-field touched map: field key to whether the field is touched. A blur,
 * or a call to `setTouched`, marks its field touched. A submit marks each
 * field touched. An external issue, such as a server issue, marks its field
 * touched.
 */
export type Touched = Record<string, boolean>

/** What a rule or the server gives: an issue (or issues), or `undefined` for none. @internal */
export type ValidatorResult = string | string[] | undefined

/**
 * The rule of one field. It answers at once, from the value of the field and
 * the whole record. A question to the server is a {@link FormCheck}.
 *
 * @internal
 */
export type Validator<T, K extends keyof T> = (value: T[K], values: T) => ValidatorResult

/**
 * A map of the {@link Validator} of each field of `T`. Each field is optional.
 * `Form` reads the map through its `validate` prop. Make one from a schema with `schemaResolver`.
 */
export type Validators<T> = { [K in keyof T]?: Validator<T, K> }

/** One question to the server about the value of a field, such as "is this name taken?". */
export type FormCheck<T, K extends keyof T> = {
	/**
	 * Asks the server about `value`. It gives an issue, or `undefined` for none.
	 * The form aborts `signal` when the question changes, or after 10 seconds
	 * with no answer.
	 */
	ask: (value: T[K], signal: AbortSignal) => Promise<ValidatorResult>
	/**
	 * Gives the value to ask about, or `undefined` to ask nothing. The form holds
	 * the answer while this value stays the same. Without it, the question is
	 * about the value of the field.
	 */
	about?: (value: T[K], values: T) => T[K] | undefined
	/**
	 * The wait after a change before the form asks, in milliseconds. A submit
	 * ends the wait. A question that starts on a blur has no wait.
	 * @defaultValue 400
	 */
	debounce?: number
}

/** A map of the {@link FormCheck} of each field of `T`. Each field is optional. */
export type FormChecks<T> = { [K in keyof T]?: FormCheck<T, K> }

/**
 * One question about one value, and its answer once it lands. The object is
 * the token of the question. A result lands only while its field holds the object.
 *
 * @internal
 */
export type FieldCheck = {
	/** The value that the question is about. */
	about: unknown
	ask: (signal: AbortSignal) => Promise<string[] | undefined>
	/** The wait before the question, in milliseconds. */
	wait: number
	/** The result, or `undefined` while the check is open. */
	result?: CheckResult | undefined
}

/** The issues that the server gave, or `'failed'` for a check with no answer. A submit and the first blur of the field ask a failed question again. @internal */
export type CheckResult = { issues: string[] | undefined } | 'failed'

/** A check that ended, with its result. @internal */
export type SettledCheck = { check: FieldCheck; result: CheckResult }

/**
 * The {@link Validators} map that `schemaResolver` makes, with a plain
 * {@link Validator} for each field. It also gives the output of the schema,
 * which a submit gives to `onSubmit` in place of the values of the fields.
 *
 * @typeParam T - The shape of the value record.
 * @typeParam O - The shape of the output of the schema, or `never` when the
 * schema gives no type for its output. Then the type of the output is `T`.
 */
export type SchemaValidators<T, O> = { [K in keyof T]?: Validator<T, K> } & {
	readonly [FORM_OUTPUT]: (values: T) => O
}

/**
 * The type of the values that a submit gives to `onSubmit`: `O`, or `T` when
 * `O` is `never` (see {@link SchemaValidators}).
 *
 * @internal
 */
export type SubmitValues<T, O> = [O] extends [never] ? T : O

/** When the reducer runs validators: on a field's first blur (`'touched'`), on each change of a field (`'change'`), or only on submit (`'submit'`). A change validates that field and the fields that are touched or have a result already, so that a cross-field rule (a confirmation) stays current. It does not validate a field that the user has not used. After the rule of a field passes, the form asks its check, unless it holds the answer to the same question. A change of one field does not replace an issue of another field that came from `setErrors` or a `{ fieldErrors }` return. A change of the field itself replaces its issue with the result of its validator, or clears the issue when the field has no validator. Under `'submit'`, the issue stays until the next submit. */
export type ValidateOn = 'touched' | 'change' | 'submit'

/**
 * Reducer state for one form: current `values`, the `defaults` that `values`
 * compare against for dirtiness, and the {@link Errors} and {@link Touched} maps.
 * `external` holds the keys whose current issue came from `set-errors-external`.
 * A change of another field does not replace those issues.
 * @internal
 */
export type FormState<T> = {
	values: T
	defaults: T
	errors: Errors
	touched: Touched
	external: Record<string, true>
	/** The fields whose value differs from its default. */
	dirty: Record<string, true>
	/** The {@link FieldCheck} of each field that has a question, open or with its result. */
	checks: Record<string, FieldCheck>
	/**
	 * The first issue of each field that the last `settle-checks` action gave an
	 * issue. The form announces the issue of a field whose control has the focus.
	 */
	settledIssues: Record<string, string>
	/** The issue of the whole form, which is about no one field, or `null`. */
	formError: string | null
}

/**
 * The actions of the form reducer, told apart by their `type`. An action can:
 *
 * - write a value or mark a field touched.
 * - merge external errors, or set the issue of the whole form.
 * - sync the controlled values and their defaults.
 * - reset the form to new defaults or to the held ones.
 * - commit the validation of all the fields for a submit.
 * - land the results of the checks that ended.
 *
 * @internal
 */
export type FormAction<T> =
	| {
			type: 'set-value'
			name: string
			value: unknown
			validate: Validators<T> | undefined
			questions: FormChecks<T> | undefined
			validateOn: ValidateOn
	  }
	| {
			type: 'set-touched'
			names: readonly string[]
			validate: Validators<T> | undefined
			questions: FormChecks<T> | undefined
			validateOn: ValidateOn
	  }
	| { type: 'set-errors-external'; errors: Errors }
	| { type: 'set-form-error'; formError: string | null }
	| { type: 'sync-values'; values: T; questions: FormChecks<T> | undefined }
	| { type: 'reset'; defaults?: T }
	| {
			type: 'submit-validate'
			touched: Touched
			errors: Errors
			formError: string | null
			checks: Record<string, FieldCheck>
	  }
	| { type: 'settle-checks'; settled: readonly SettledCheck[] }

/**
 * Optional shape returned from `onSubmit` to surface server-side validation
 * issues without round-tripping through `helpers.setErrors`.
 *
 * @remarks
 * An entry of `''` is an issue. An entry of `undefined` or `[]` clears the
 * field. A non-empty `formError` is an issue of the whole form, such as
 * "Invalid credentials", which `FormError` and `FormErrorSummary` show. When
 * no entry has an issue and `formError` is empty or absent, the return counts
 * as a success.
 */
export type SubmitResult<T> = {
	fieldErrors?: Partial<Record<keyof T, string | string[] | undefined>>
	/** An issue of the whole form, which is about no one field. */
	formError?: string
}

/**
 * Terminal outcome of one submit attempt, delivered to `onSettled`. Client
 * validation failures, and `{ fieldErrors }` or `{ formError }` returns with at
 * least one issue, are mid-flow and do not fire `onSettled`. A `{ fieldErrors }` return with no
 * issue is a success. On success, `values` are the values that `onSubmit` got,
 * not the values after a later write or reset. From a `schemaResolver` map,
 * they are the output of the schema. A handler that throws fires it with the
 * error, after the form shows the failure. The form sets a default issue of the
 * whole form, unless the handler left an issue of its own. A call of
 * `setFormError` from `onSettled` replaces it.
 */
export type SubmitOutcome<T> = { ok: true; values: T } | { ok: false; error: Error }

/** Second argument to a {@link FormSubmitHandler}: imperatively set field errors or the issue of the whole form (e.g. from a server response), or reset the form, optionally to new defaults. */
export type FormHelpers<T> = {
	/**
	 * Sets field errors, such as the errors of a server response.
	 *
	 * @remarks
	 * An issue that a call sets fails the attempt, as a `{ fieldErrors }`
	 * return does, so `onSettled` does not fire. A later clear of the field, or
	 * `reset`, in the same attempt takes the issue back. A call from the handler of an attempt that a newer submit or an outside
	 * reset superseded writes nothing.
	 */
	setErrors: (errors: Partial<Record<keyof T, string | string[]>>) => void
	/**
	 * Sets the issue of the whole form, such as "Invalid credentials", or
	 * clears it with `null` or `''`. The next submit and a reset clear it too.
	 *
	 * @remarks
	 * An issue that a call sets fails the attempt, as a `{ formError }` return
	 * does, so `onSettled` does not fire. A later clear, or `reset`,
	 * in the same attempt takes the issue back. A call from the handler of an attempt that a newer submit or an outside
	 * reset superseded writes nothing.
	 */
	setFormError: (formError: string | null) => void
	/**
	 * Resets the form, optionally to new defaults.
	 *
	 * @remarks
	 * From the handler of the current attempt, the reset keeps that attempt live:
	 * `submitting` stays `true` until the handler settles, and `onSettled` gets
	 * its outcome. A newer submit or an outside reset can supersede an attempt.
	 * From the handler of such an attempt, the reset supersedes the current
	 * submit, as `reset` from the form actions does.
	 */
	reset: (nextDefaults?: T) => void
}

/**
 * Gets the values of a submit that passes validation, and the form helpers.
 * When `validate` comes from `schemaResolver`, the values are the output of
 * the schema, such as a coerced number or a trimmed string. Otherwise they are
 * the values of the fields. The helpers act on the fields, so they take the
 * shape of the fields, `T`.
 *
 * Return nothing (or `Promise<void>`) for success. Optionally return a
 * `SubmitResult<T>`, sync or async, to surface server-side validation
 * issues without going through `helpers.setErrors`. A `SubmitResult<T>` with
 * no issue applies its clears and counts as a success. Throw or reject to show
 * the default issue of the whole form, unless the handler set an issue first,
 * and to trigger
 * `onSettled({ ok: false, error })`. Annotate the return as
 * `satisfies SubmitResult<T>` for autocomplete on the shape.
 */
export type FormSubmitHandler<T, O = T> = (values: O, helpers: FormHelpers<T>) => unknown

/**
 * How a filter bar answers a width that cannot hold its fields.
 *
 * `stack` drops them into a column on a narrow screen, which is right for a bar
 * over a page. The page scrolls anyway, so the column costs nothing but height.
 * `rail` holds one row at every width and scrolls it sideways instead. That
 * suits a bar over something the reader has to keep seeing, where a column of
 * fields would take the thing the bar filters.
 */
export type FormFiltersLayout = 'stack' | 'rail'
