import { sameValues } from '../../../utilities/same-values'
import type {
	CheckResult,
	Errors,
	FieldCheck,
	FormCheck,
	FormChecks,
	SchemaValidators,
	Validators,
} from './types'

/**
 * The key of the rule of the whole form on a {@link Validators} map. A symbol,
 * so the field loops, which read the string keys, never see it, and no field
 * name can take it. {@link schemaResolver} sets it for the issues of a
 * schema that are about no field.
 *
 * @internal
 */
export const FORM_RULE: unique symbol = Symbol('formRule')

/**
 * The key of the output of the whole form on a {@link SchemaValidators} map: the
 * value that a submit gives to `onSubmit` in place of the values of the fields.
 * {@link schemaResolver} sets it to the parsed value of the schema.
 *
 * @internal
 */
export const FORM_OUTPUT: unique symbol = Symbol('formOutput')

/** A validators map that can carry the rule of the whole form under {@link FORM_RULE}. The rule also gets the issues that the fields show. @internal */
export type WithFormRule<T> = Validators<T> & {
	[FORM_RULE]?: (values: T, errors: Errors) => string | undefined
}

/**
 * The issue of the whole form from the rule under {@link FORM_RULE}, or `null`
 * when the map has no rule or the rule passes.
 *
 * @param errors - The issues that the fields show.
 * @internal
 */
export function runFormRule<T>(
	validate: Validators<T> | undefined,
	values: T,
	errors: Errors,
): string | null {
	return (validate as WithFormRule<T> | undefined)?.[FORM_RULE]?.(values, errors) ?? null
}

/**
 * The output of the whole form from the function under {@link FORM_OUTPUT}, or
 * `values` when the map has no such function. Read it only for values that
 * pass validation.
 *
 * @internal
 */
export function runFormOutput<T, O>(
	validate: Validators<T> | SchemaValidators<T, O> | undefined,
	values: T,
): O {
	const output = (validate as Partial<SchemaValidators<T, O>> | undefined)?.[FORM_OUTPUT]

	return output ? output(values) : (values as unknown as O)
}

/**
 * Normalizes a validator return to a non-empty issue array or `undefined`.
 *
 * @internal
 */
export function normalizeIssues(out: string | string[] | undefined): string[] | undefined {
	if (out === undefined) return undefined

	if (typeof out === 'string') return [out]

	return out.length > 0 ? out : undefined
}

/**
 * Normalizes each entry of a loose error map, such as the argument of
 * `setErrors` or the `fieldErrors` of a submit result.
 *
 * @internal
 */
export function normalizeErrors(errors: Record<string, string | string[] | undefined>): Errors {
	const normalized: Errors = {}

	for (const key in errors) normalized[key] = normalizeIssues(errors[key])

	return normalized
}

/** The wait of a question after a change, in milliseconds, when its {@link FormCheck} sets none. */
const DEBOUNCE = 400

/** The issues of each field that ran, and the checks of the form after the run. @internal */
export type ValidationRun = {
	errors: Errors
	checks: Record<string, FieldCheck>
}

/** The names of the fields that have a rule or a question. @internal */
export function validatedFields<T>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
): string[] {
	const names = Object.keys(validate ?? {})

	for (const name in questions) if (!validate?.[name]) names.push(name)

	return names
}

/** The issues that the server gave for a check, or `undefined` for none or for no answer yet. @internal */
export function answeredIssues(result: CheckResult | undefined): string[] | undefined {
	return typeof result === 'object' ? result.issues : undefined
}

/** The value that the question of a field is about, or `undefined` for no question. @internal */
export function findQuestion<T, K extends keyof T>(
	question: FormCheck<T, K> | undefined,
	name: K,
	values: T,
): T[K] | undefined {
	if (!question) return undefined

	return question.about ? question.about(values[name], values) : values[name]
}

/**
 * The check of a field whose rule passes: the check that it holds while the
 * question stays the same, a new check for a new or a failed question, or
 * `undefined` for no question.
 *
 * @internal
 */
function nextCheck<T, K extends keyof T>(
	held: FieldCheck | undefined,
	question: FormCheck<T, K> | undefined,
	name: K,
	values: T,
	typing: boolean,
): FieldCheck | undefined {
	const about = findQuestion(question, name, values)

	if (!question || about === undefined) return undefined

	// A submit and the first blur of a field ask a failed question again. A
	// keystroke does not, so an outage gets no request for each key.
	const holds = typing || held?.result !== 'failed'

	if (held && holds && sameValues(held.about, about)) return held

	return {
		about,
		ask: async (signal) => normalizeIssues(await question.ask(about, signal)),
		wait: typing ? (question.debounce ?? DEBOUNCE) : 0,
	}
}

/**
 * Validates `names`: runs the rule of each field, then finds its question. A
 * field shows the issue of its rule, or else the issue that the server gave for
 * the question that it holds, or else nothing. A field keeps its check while
 * its rule passes and its question stays the same. It gives the same `checks`
 * reference when no field changes its check. It asks nothing: `useFormChecks`
 * asks the checks of the committed state.
 *
 * @param held - The checks of the form state.
 * @param typing - Whether a new question waits for its debounce.
 * @internal
 */
export function validateFields<T extends Record<string, unknown>>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
	held: Record<string, FieldCheck>,
	values: T,
	names: readonly string[],
	typing: boolean,
): ValidationRun {
	const errors: Errors = {}

	let checks = held

	for (const name of names) {
		const key: keyof T = name

		const issues = normalizeIssues(validate?.[key]?.(values[key], values))

		const check = issues ? undefined : nextCheck(held[name], questions?.[key], key, values, typing)

		if (check !== held[name]) {
			if (checks === held) checks = { ...held }

			if (check) checks[name] = check
			else delete checks[name]
		}

		errors[name] = issues ?? answeredIssues(check?.result)
	}

	return { errors, checks }
}
