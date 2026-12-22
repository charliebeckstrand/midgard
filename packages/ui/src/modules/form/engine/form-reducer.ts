import { hasFormIssues } from '../../../primitives/form/form-issues'
import { sameValues } from '../../../utilities/same-values'
import type { ValidationRun } from './form-validate'
import { isSharedValidator, runValidators } from './form-validate'
import type { Errors, FieldCheck, FormAction, FormState, SettledCheck, Validators } from './types'

/**
 * Gives `checks` after a validation run: a field that the run validated at once
 * drops its check, and a field whose validation waits takes its new check. It
 * gives the same reference when the run changes no check.
 *
 * @internal
 */
function nextChecks(
	checks: Record<string, FieldCheck>,
	run: ValidationRun,
): Record<string, FieldCheck> {
	let next = checks

	for (const key in run.errors) {
		if (!Object.hasOwn(next, key)) continue

		if (next === checks) next = { ...checks }

		delete next[key]
	}

	for (const key in run.checks) {
		if (next === checks) next = { ...checks }

		next[key] = run.checks[key] as FieldCheck
	}

	return next
}

/**
 * Gives `waits` after a validation run: a field whose validation waits joins
 * it, and a field that the run validated at once leaves it. It gives the same
 * reference when the run changes no entry.
 *
 * @internal
 */
function nextWaits(waits: Record<string, true>, run: ValidationRun): Record<string, true> {
	let next = waits

	for (const key in run.errors) {
		if (!Object.hasOwn(next, key)) continue

		if (next === waits) next = { ...waits }

		delete next[key]
	}

	for (const key in run.checks) {
		if (Object.hasOwn(next, key)) continue

		if (next === waits) next = { ...waits }

		next[key] = true
	}

	return next
}

/**
 * Applies the `set-touched` action: marks the named fields touched, then
 * validates each field that it marks unless `validateOn` is `'submit'`. A field
 * that is already touched keeps its result, and a field whose check is in
 * flight keeps its check, which already validates the current value.
 *
 * @internal
 */
function touchFields<T extends Record<string, unknown>>(
	state: FormState<T>,
	action: Extract<FormAction<T>, { type: 'set-touched' }>,
): FormState<T> {
	const names = action.names.filter((name) => !state.touched[name])

	if (names.length === 0) return state

	const nextTouched = { ...state.touched }

	for (const name of names) nextTouched[name] = true

	// The `fields` argument below forces the run, so guard the submit mode here.
	if (action.validateOn === 'submit') {
		return { ...state, touched: nextTouched }
	}

	const fields = names.filter((name) => !Object.hasOwn(state.checks, name))

	const run = runValidators(action.validate, state.values, nextTouched, action.validateOn, fields)

	return {
		...state,
		errors: { ...state.errors, ...run.errors },
		touched: nextTouched,
		checks: nextChecks(state.checks, run),
		waits: nextWaits(state.waits, run),
	}
}

/**
 * Whether the validator of `key` runs again only on a change of its own field,
 * and so not on a change of `name`. Such a validator waited on its last run, so
 * a check on the server does not run on each keystroke in another field. A
 * field validator of `schemaResolver` reads one validation of the schema for
 * each values object, so a run for another field costs no new validation, and
 * it always runs.
 *
 * @internal
 */
function isOwnChangeOnly<T>(
	validate: Validators<T>,
	key: string,
	name: string,
	waits: Record<string, true>,
): boolean {
	return key !== name && Object.hasOwn(waits, key) && !isSharedValidator(validate[key as keyof T])
}

/**
 * The fields that a change of `name` validates. In the `'change'` mode they are
 * that field, and each field that is touched, already has a result in `errors`,
 * or has a check in flight. In the `'touched'` mode they are the touched
 * fields. A validator gets all the values, so a change can make the result of a
 * validated field stale (a confirmation that compares to a password). A field
 * that the user has not used gets no result. A field in `external` keeps its
 * issue from `set-errors-external`, so it does not run. A validator that
 * {@link isOwnChangeOnly} runs only for its own field.
 *
 * @internal
 */
function changeValidationFields<T>(
	validate: Validators<T>,
	name: string,
	validateOn: 'touched' | 'change',
	state: FormState<T>,
	external: Record<string, true>,
): string[] {
	return Object.keys(validate).filter((key) => {
		if (Object.hasOwn(external, key)) return false

		if (isOwnChangeOnly(validate, key, name, state.waits)) return false

		if (validateOn === 'touched') return state.touched[key] === true

		return (
			key === name ||
			state.touched[key] === true ||
			Object.hasOwn(state.errors, key) ||
			Object.hasOwn(state.checks, key)
		)
	})
}

/**
 * Gives `checks` without the check of each field whose value changes from
 * `prev` to `next`. Such a check validates the old value, so its result must
 * not land. A field that keeps its value keeps its check, as it keeps its
 * issues. Gives the same reference when no check drops.
 *
 * @internal
 */
function keepSameValueChecks<T>(
	checks: Record<string, FieldCheck>,
	prev: T,
	next: T,
): Record<string, FieldCheck> {
	let kept = checks

	for (const key in checks) {
		if (Object.is(prev[key as keyof T], next[key as keyof T])) continue

		if (kept === checks) kept = { ...checks }

		delete kept[key]
	}

	return kept
}

/** Gives `external` without `name`, or the same reference when `name` is not in it. @internal */
function dropExternal(external: Record<string, true>, name: string): Record<string, true> {
	if (!Object.hasOwn(external, name)) return external

	const next = { ...external }

	delete next[name]

	return next
}

/**
 * Gives `dirty` after `name` takes `value`: the field joins it when the value
 * differs from its default, and leaves it when the value is the default again.
 * It gives the same reference when the field keeps its flag.
 *
 * @internal
 */
function nextDirty<T>(state: FormState<T>, name: string, value: unknown): Record<string, true> {
	const dirty = !sameValues(value, state.defaults[name as keyof T])

	if (Object.hasOwn(state.dirty, name) === dirty) return state.dirty

	const next = { ...state.dirty }

	if (dirty) next[name] = true
	else delete next[name]

	return next
}

/**
 * Applies the `set-value` action: writes the value, then validates the fields
 * that {@link changeValidationFields} gives. A field in `external` does not
 * run, except for the changed field, which leaves `external`.
 *
 * @internal
 */
function setFieldValue<T extends Record<string, unknown>>(
	state: FormState<T>,
	action: Extract<FormAction<T>, { type: 'set-value' }>,
): FormState<T> {
	const nextValues = { ...state.values, [action.name]: action.value } as T

	const external = dropExternal(state.external, action.name)

	const dirty = nextDirty(state, action.name, action.value)

	if (action.validateOn === 'submit') {
		return { ...state, values: nextValues, external, dirty }
	}

	const fields = action.validate
		? changeValidationFields(action.validate, action.name, action.validateOn, state, external)
		: undefined

	const run = runValidators(action.validate, nextValues, state.touched, action.validateOn, fields)

	const { errors } = run

	// The changed field left `external`, so its issue goes. A validator result
	// replaces it, and with no result (no validator for the field) the field has
	// no issue.
	if (external !== state.external && !Object.hasOwn(errors, action.name)) {
		errors[action.name] = undefined
	}

	return {
		...state,
		values: nextValues,
		errors: Object.keys(errors).length > 0 ? { ...state.errors, ...errors } : state.errors,
		external,
		dirty,
		checks: nextChecks(state.checks, run),
		waits: nextWaits(state.waits, run),
	}
}

/**
 * Applies the `set-errors-external` action: merges the errors, and marks each
 * field with an issue touched and external. A field that the action clears
 * leaves `external`. A cleared field that has no entry in `errors` gets no
 * entry. Thus the `'change'` mode does not validate a field that the user did
 * not use ({@link changeValidationFields}).
 *
 * @internal
 */
function setExternalErrors<T>(state: FormState<T>, errors: Errors): FormState<T> {
	const nextErrors = { ...state.errors }
	const nextTouched = { ...state.touched }
	const nextExternal = { ...state.external }
	const nextChecks = { ...state.checks }

	for (const key in errors) {
		if (hasFormIssues(errors[key])) {
			nextErrors[key] = errors[key]

			nextTouched[key] = true

			nextExternal[key] = true

			// The external issue replaces the result of a check in flight.
			delete nextChecks[key]
		} else {
			if (Object.hasOwn(nextErrors, key)) nextErrors[key] = errors[key]

			delete nextExternal[key]
		}
	}

	return {
		...state,
		errors: nextErrors,
		touched: nextTouched,
		external: nextExternal,
		checks: nextChecks,
	}
}

/**
 * Applies the `settle-checks` action: lands the result of each check that its
 * field still holds, and drops the check. A later validation of the field
 * replaced each other check, so its result does not land. A check that
 * rejected leaves the issues of its field as they were. `settledIssues` gets
 * each field whose first issue the action changes to a new issue.
 *
 * @internal
 */
function settleChecks<T>(state: FormState<T>, settled: readonly SettledCheck[]): FormState<T> {
	let errors = state.errors
	let checks = state.checks

	const settledIssues: Record<string, string> = {}

	for (const { name, check, issues } of settled) {
		if (checks[name] !== check) continue

		if (checks === state.checks) checks = { ...checks }

		delete checks[name]

		if (issues === null) continue

		// The message of a field shows its first issue.
		const issue = issues?.[0]

		if (issue && issue !== errors[name]?.[0]) settledIssues[name] = issue

		if (errors === state.errors) errors = { ...errors }

		errors[name] = issues
	}

	return checks === state.checks ? state : { ...state, errors, checks, settledIssues }
}

/** Reducer for `Form` state: applies value/touched/error/form-error/sync/reset/submit/settle actions, re-validating per `validateOn`. A submit sets the issue of the whole form to the result of its client rule, and so clears an issue of the last attempt. @internal */
export function formReducer<T extends Record<string, unknown>>(
	state: FormState<T>,
	action: FormAction<T>,
): FormState<T> {
	switch (action.type) {
		case 'set-value':
			return setFieldValue(state, action)
		case 'set-touched':
			return touchFields(state, action)
		case 'set-errors-external':
			return setExternalErrors(state, action.errors)
		case 'set-form-error':
			return state.formError === action.formError
				? state
				: { ...state, formError: action.formError }
		case 'sync-values':
			if (state.values === action.values && state.defaults === action.values) return state

			return {
				...state,
				values: action.values,
				defaults: action.values,
				dirty: {},
				checks: keepSameValueChecks(state.checks, state.values, action.values),
			}
		case 'reset': {
			const defaults = action.defaults ?? state.defaults

			return {
				values: { ...defaults },
				defaults,
				errors: {},
				touched: {},
				external: {},
				dirty: {},
				checks: {},
				waits: {},
				settledIssues: {},
				formError: null,
			}
		}
		case 'submit-validate':
			// The submit validated each field, so it drops each check in flight.
			return {
				...state,
				errors: action.errors,
				touched: action.touched,
				external: {},
				checks: {},
				waits: action.waits,
				formError: action.formError,
			}
		case 'settle-checks':
			return settleChecks(state, action.settled)
	}
}
