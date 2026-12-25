import type { FormFieldRefusal } from '../../../primitives/form/form-field-targets'
import { hasFormIssues } from '../../../primitives/form/form-issues'
import { isRecord } from '../../../utilities/is-record'
import {
	normalizeIssues,
	rowFields,
	runFormRule,
	validateFields,
	validatedFields,
} from './form-validate'
import type { Errors, FieldCheck, FieldRules, Touched } from './types'

/**
 * The validation of one submit: each field marked touched, the issues that the
 * fields show, and the checks, of which some can be open.
 *
 * @internal
 */
export type SubmitValidation = {
	touched: Touched
	errors: Errors
	/** The issue of the whole form from its client rule, or `null`. */
	formError: string | null
	checks: Record<string, FieldCheck>
}

/**
 * Validates every field for a submit, whatever the `validateOn` of the form
 * is, and runs the rule of the whole form. Each key of `values` counts as
 * touched, so that each field shows its issue. A check that already has its
 * answer keeps it, and a new question does not wait for its debounce.
 *
 * @internal
 */
export function validateSubmit<T extends Record<string, unknown>>(
	rules: FieldRules<T>,
	held: Record<string, FieldCheck>,
	values: T,
): SubmitValidation {
	const touched: Touched = {}

	for (const key in values) {
		touched[key] = true

		for (const name of rowFields(rules, values, key)) touched[name] = true
	}

	const names = validatedFields(rules, values)

	// A required field can have no key in the values yet.
	for (const name of names) touched[name] = true

	const run = validateFields(rules, held, values, names, false)

	return { touched, formError: runFormRule(rules.validate, values, run.errors), ...run }
}

/**
 * Adds the issue of each field whose control cannot read its text. The issue of
 * a rule wins over it, with one exception. When the text left the value empty,
 * the rule judged a value that the reader did not enter, so the issue that the
 * control shows wins.
 *
 * @returns `errors` itself when no control refuses its text.
 * @internal
 */
export function mergeRefusals(
	errors: Errors,
	refusals: Readonly<Record<string, FormFieldRefusal>>,
): Errors {
	let merged = errors

	for (const { name, issue, shown, dropped } of Object.values(refusals)) {
		if (hasFormIssues(errors[name]) && !(dropped && shown)) continue

		merged = { ...merged, [name]: [issue] }
	}

	return merged
}

/**
 * The issues of a submit with the refusals of the controls. The rule of the
 * whole form reads the values, so its issue waits while a control dropped the
 * text of its field: the reader did not enter that empty value.
 *
 * @internal
 */
export function refuseUnread(
	{ errors, formError }: Pick<SubmitValidation, 'errors' | 'formError'>,
	refusals: Readonly<Record<string, FormFieldRefusal>> = {},
): Pick<SubmitValidation, 'errors' | 'formError'> {
	const dropped = Object.values(refusals).some((refusal) => refusal.dropped)

	return { errors: mergeRefusals(errors, refusals), formError: dropped ? null : formError }
}

/** Whether an issue of a field or of the whole form refuses a submit. @internal */
export function isRefused(errors: Errors, formError: string | null): boolean {
	return formError !== null || Object.values(errors).some(hasFormIssues)
}

/**
 * Gives the fields of `errors` that have an issue. It is the payload of
 * `onInvalidSubmit`, so each field in it carries at least one issue.
 *
 * @internal
 */
export function invalidFields(errors: Errors): Record<string, string[]> {
	const result: Record<string, string[]> = {}

	for (const key in errors) {
		const issues = errors[key]

		if (issues && hasFormIssues(issues)) result[key] = issues
	}

	return result
}

/**
 * True when an entry of `fieldErrors` holds an issue. An entry of `''` is an
 * issue. An entry of `undefined` or `[]` clears its field and is no issue.
 *
 * @internal
 */
export function hasFieldIssues(
	fieldErrors: Record<string, string | string[] | undefined>,
): boolean {
	return Object.values(fieldErrors).some((entry) => hasFormIssues(normalizeIssues(entry)))
}

/** The issues that the helpers of one attempt left. @internal */
type HelperIssues = {
	fieldErrors: Record<string, string | string[] | undefined>
	/** Whether the helpers left an issue of the whole form. */
	formError: boolean
}

/**
 * Reads the return of a submit handler. The return is `unknown`, so each step
 * checks the shape, and an empty `formError` is none. An entry with an issue, an issue of the
 * whole form, or a helper issue that stays fails the attempt. `''` normalizes to
 * `['']`, an issue. An attempt with no issue saved the values, unless the
 * handler gives `{ saved: false }`.
 *
 * @internal
 */
export function readSubmitResult(raw: unknown, helpers: HelperIssues) {
	const result = isRecord(raw) ? raw : {}

	// A list is no map of fields, but its issues must still fail the attempt.
	const fieldErrors =
		typeof result.fieldErrors === 'object' && result.fieldErrors !== null
			? (result.fieldErrors as HelperIssues['fieldErrors'])
			: undefined

	const formError =
		typeof result.formError === 'string' && result.formError !== '' ? result.formError : null

	const failed =
		helpers.formError ||
		formError !== null ||
		hasFieldIssues({ ...helpers.fieldErrors, ...fieldErrors })

	return { fieldErrors, formError, failed, saved: !failed && result.saved !== false }
}

/**
 * Gives an `Error` for a value that a submit handler threw. A thrown `Error`
 * stays as it is.
 *
 * @internal
 */
export function toError(thrown: unknown): Error {
	return thrown instanceof Error ? thrown : new Error(String(thrown))
}

/**
 * Runs `submit`, then `done` whether `submit` resolves or throws. Kept outside
 * the hook: the React Compiler does not support a `finally` block.
 *
 * @internal
 */
export async function settleSubmit(submit: () => Promise<void>, done: () => void): Promise<void> {
	try {
		await submit()
	} finally {
		done()
	}
}
