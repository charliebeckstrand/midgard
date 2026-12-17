import { isThenable } from '../../../utilities/is-thenable'
import { noop } from '../../../utilities/noop'
import type {
	Errors,
	FieldCheck,
	SchemaValidators,
	Touched,
	ValidateOn,
	Validator,
	ValidatorResult,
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

/**
 * The field validators of {@link schemaResolver}. Each one reads one
 * validation of the whole schema for each values object.
 *
 * @internal
 */
const sharedValidators = new WeakSet<object>()

/**
 * Marks `validator` as a reader of one validation that the fields share, such
 * as a field validator of {@link schemaResolver}. A run of it for another field
 * starts no new validation.
 *
 * @internal
 */
export function shareValidation<V extends object>(validator: V): V {
	sharedValidators.add(validator)

	return validator
}

/** Whether `entry` reads a validation that the fields share ({@link shareValidation}). @internal */
export function readsSharedValidation(entry: unknown): boolean {
	return typeof entry === 'function' && sharedValidators.has(entry)
}

/** A validators map that can carry the rule of the whole form under {@link FORM_RULE}. @internal */
export type WithFormRule<T> = Validators<T> & {
	[FORM_RULE]?: (values: T) => string | undefined | Promise<string | undefined>
}

/**
 * The issue of the whole form from the rule under {@link FORM_RULE}, or `null`
 * when the map has no rule or the rule passes. A rule that waits gives a
 * promise of the issue.
 *
 * @internal
 */
export function runFormRule<T>(
	validate: Validators<T> | undefined,
	values: T,
): string | null | Promise<string | null> {
	const rule = (validate as WithFormRule<T> | undefined)?.[FORM_RULE]

	const out = rule?.(values)

	return isThenable(out) ? Promise.resolve(out).then((issue) => issue ?? null) : (out ?? null)
}

/**
 * The output of the whole form from the function under {@link FORM_OUTPUT}, or
 * `values` when the map has no such function. Read it only for values that
 * pass validation. An output that waits gives a promise.
 *
 * @internal
 */
export function runFormOutput<T, O>(
	validate: Validators<T> | SchemaValidators<T, O> | undefined,
	values: T,
): O | Promise<O> {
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

/**
 * The {@link FieldCheck} of a validator that returned a promise. The check
 * holds the started promise. Its rejection is handled at once, so a check that
 * no field holds, such as the check of a render that React discards, gives no
 * unhandled rejection. The runner of a held check still sees the rejection.
 *
 * @internal
 */
function startedCheck(out: PromiseLike<ValidatorResult>): FieldCheck {
	const issues = Promise.resolve(out).then(normalizeIssues)

	issues.catch(noop)

	return { run: () => issues, wait: 0 }
}

/**
 * The {@link FieldCheck} of a debounced validator. Its `run` calls the
 * validator with the values of the change. The runner of a field waits `wait`
 * before it calls `run`, and a submit calls it at once.
 *
 * @internal
 */
function deferredCheck<T>(
	validate: Validator<T, never>,
	key: string,
	values: T,
	wait: number,
): FieldCheck {
	return {
		run: () =>
			Promise.resolve()
				.then(() => (validate as Validator<T, keyof T>)(values[key as keyof T], values))
				.then(normalizeIssues),
		wait,
	}
}

/** The issues of the validators that gave them at once, and the checks of the validators that wait. @internal */
export type ValidationRun = {
	errors: Errors
	checks: Record<string, FieldCheck>
}

/**
 * Runs one entry of a {@link Validators} map into `run`: the issues of a
 * validator that gives them at once, or a check for a validation that waits.
 *
 * @internal
 */
function runEntry<T>(
	entry: NonNullable<Validators<T>[keyof T]>,
	key: string,
	values: T,
	run: ValidationRun,
): void {
	if (typeof entry !== 'function') {
		run.checks[key] = deferredCheck(entry.validate, key, values, entry.debounce)

		return
	}

	const out = (entry as Validator<T, keyof T>)(values[key as keyof T], values)

	if (isThenable(out)) run.checks[key] = startedCheck(out)
	else run.errors[key] = normalizeIssues(out)
}

/**
 * Runs the applicable field validators. It gives the normalized issues of each
 * validator that gives them at once, and a {@link FieldCheck} for each
 * validation that waits. Runs a field when `fields` forces it, when
 * `validateOn` is `'change'`, or when `'touched'` and the field is touched.
 *
 * @param fields - The field keys to run, each of them even when its trigger has not come. Leave it out to consider each validator.
 * @internal
 */
export function runValidators<T extends Record<string, unknown>>(
	validate: Validators<T> | undefined,
	values: T,
	touched: Touched,
	validateOn: ValidateOn,
	fields?: string[],
): ValidationRun {
	const run: ValidationRun = { errors: {}, checks: {} }

	if (!validate) return run

	const forced = fields !== undefined

	const keys = fields ?? Object.keys(validate)

	for (const key of keys) {
		const entry = validate[key as keyof T]

		if (!entry) continue

		if (forced || validateOn === 'change' || (validateOn === 'touched' && touched[key])) {
			runEntry(entry, key, values, run)
		}
	}

	return run
}
