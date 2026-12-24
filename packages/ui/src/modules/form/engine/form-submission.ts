import type { FormFieldRefusal } from '../../../primitives/form/form-field-targets'
import { hasFormIssues } from '../../../primitives/form/form-issues'
import { normalizeIssues, runFormRule, validateFields, validatedFields } from './form-validate'
import type { Errors, FieldCheck, FormChecks, SchemaValidators, Touched, Validators } from './types'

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
export function validateSubmit<T extends Record<string, unknown>, O>(
	validate: Validators<T> | SchemaValidators<T, O> | undefined,
	questions: FormChecks<T> | undefined,
	held: Record<string, FieldCheck>,
	values: T,
): SubmitValidation {
	const touched: Touched = {}

	for (const key in values) touched[key] = true

	const names = validatedFields(validate, questions)

	const run = validateFields(validate, questions, held, values, names, false)

	return { touched, formError: runFormRule(validate, values, run.errors), ...run }
}

/**
 * Puts the issue of each field whose control holds text that it cannot read in
 * place of the other issues of that field. A rule read an empty value there, so
 * its issue is not about the text.
 *
 * @returns `errors` itself when no control refuses its text.
 * @internal
 */
export function mergeRefusals(
	errors: Errors,
	refusals: Readonly<Record<string, FormFieldRefusal>>,
): Errors {
	const names = Object.keys(refusals)

	if (names.length === 0) return errors

	const merged = { ...errors }

	for (const name of names) merged[name] = [refusals[name]?.issue ?? '']

	return merged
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
 * Reads the `fieldErrors` of a submit handler return. The return of a handler
 * is `unknown`, so each step checks the shape.
 *
 * @returns The `fieldErrors` record, or `undefined` when the return has none.
 * @internal
 */
export function extractFieldErrors(
	raw: unknown,
): Record<string, string | string[] | undefined> | undefined {
	if (raw === null || typeof raw !== 'object') return undefined

	if (!('fieldErrors' in raw)) return undefined

	const fieldErrors = (raw as { fieldErrors?: unknown }).fieldErrors

	if (fieldErrors === null || typeof fieldErrors !== 'object') return undefined

	return fieldErrors as Record<string, string | string[] | undefined>
}

/**
 * Reads the `formError` of a submit handler return: the issue of the whole
 * form, or `null` when the return has none or an empty one.
 *
 * @internal
 */
export function extractFormError(raw: unknown): string | null {
	if (raw === null || typeof raw !== 'object' || !('formError' in raw)) return null

	const formError = (raw as { formError?: unknown }).formError

	return typeof formError === 'string' && formError !== '' ? formError : null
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
