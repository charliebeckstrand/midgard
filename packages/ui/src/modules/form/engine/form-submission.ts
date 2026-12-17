import { hasFormIssues } from '../../../primitives/form/form-issues'
import { isThenable } from '../../../utilities/is-thenable'
import { normalizeIssues, runFormOutput, runFormRule, runValidators } from './form-validate'
import type { Errors, FieldCheck, SchemaValidators, Touched, Validators } from './types'

/**
 * The verdict of the client validation of one submit: each field marked
 * touched, the issues of each validator, whether an issue refuses the submit,
 * and the output of a submit that passes.
 *
 * @internal
 */
export type SubmitValidation<O> = {
	touched: Touched
	errors: Errors
	/** The issue of the whole form from its client rule, or `null`. */
	formError: string | null
	refused: boolean
	/** The value that `onSubmit` gets, or `undefined` when the submit is refused. */
	output: O | undefined
	/** The fields whose validator waited. */
	waits: Record<string, true>
}

/**
 * Validates every field for a submit, whatever the `validateOn` of the form
 * is, and runs the rule of the whole form. Each key of `values` counts as
 * touched, so that each field shows its issue. A submit that passes also gets
 * its output.
 *
 * @returns The verdict, or a promise of it when a validator, the rule, or the
 * output waits. A debounced validator runs at once. Thus a submit whose
 * validation does not wait keeps its verdict in the same task.
 * @internal
 */
export function validateSubmit<T extends Record<string, unknown>, O>(
	validators: Validators<T> | SchemaValidators<T, O> | undefined,
	values: T,
): SubmitValidation<O> | Promise<SubmitValidation<O>> {
	const touched: Touched = {}

	for (const key in values) touched[key] = true

	// The `'change'` mode runs each validator.
	const { errors, checks } = runValidators(validators, values, touched, 'change')

	const formError = runFormRule(validators, values)

	const waits: Record<string, true> = {}

	for (const key in checks) waits[key] = true

	if (Object.keys(checks).length === 0 && !isThenable(formError)) {
		const verdict = judgeSubmit(validators, values, touched, errors, formError)

		if (!isThenable(verdict.output)) return { ...verdict, output: verdict.output, waits }
	}

	return settleSubmitValidation(validators, values, touched, errors, checks, formError, waits)
}

/**
 * Whether the issues refuse a submit, and the output of a submit that passes,
 * which can wait.
 *
 * @internal
 */
function judgeSubmit<T extends Record<string, unknown>, O>(
	validators: Validators<T> | SchemaValidators<T, O> | undefined,
	values: T,
	touched: Touched,
	errors: Errors,
	formError: string | null,
): Omit<SubmitValidation<O>, 'output' | 'waits'> & { output: O | Promise<O> | undefined } {
	const refused = formError !== null || Object.values(errors).some(hasFormIssues)

	return {
		touched,
		errors,
		formError,
		refused,
		output: refused ? undefined : runFormOutput(validators, values),
	}
}

/**
 * Waits for each check of a submit, with no debounce, and for the rule of the
 * whole form, then gives the verdict, with the output that it waits for.
 *
 * @internal
 */
async function settleSubmitValidation<T extends Record<string, unknown>, O>(
	validators: Validators<T> | SchemaValidators<T, O> | undefined,
	values: T,
	touched: Touched,
	errors: Errors,
	checks: Record<string, FieldCheck>,
	formError: string | null | Promise<string | null>,
	waits: Record<string, true>,
): Promise<SubmitValidation<O>> {
	const names = Object.keys(checks)

	const [issues, rule] = await Promise.all([
		Promise.all(names.map((name) => (checks[name] as FieldCheck).run())),
		formError,
	])

	const settled: Errors = { ...errors }

	for (const [index, name] of names.entries()) settled[name] = issues[index]

	const verdict = judgeSubmit(validators, values, touched, settled, rule)

	return { ...verdict, output: await verdict.output, waits }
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
