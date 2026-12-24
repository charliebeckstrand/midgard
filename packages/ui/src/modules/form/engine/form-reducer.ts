import { hasFormIssues } from '../../../primitives/form/form-issues'
import { sameValues } from '../../../utilities/same-values'
import { answeredIssues, findQuestion, validateFields, validatedFields } from './form-validate'
import type {
	Errors,
	FieldCheck,
	FormAction,
	FormChecks,
	FormState,
	SettledCheck,
	Validators,
} from './types'

/**
 * Applies the `set-touched` action: marks the named fields touched, then
 * validates each field that it marks unless `validateOn` is `'submit'`. A field
 * that is already touched keeps its result.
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

	if (action.validateOn === 'submit') {
		return { ...state, touched: nextTouched }
	}

	const run = validateFields(
		action.validate,
		action.questions,
		state.checks,
		state.values,
		names,
		false,
	)

	return {
		...state,
		errors: { ...state.errors, ...run.errors },
		touched: nextTouched,
		checks: run.checks,
	}
}

/**
 * The fields that a change of `name` validates. In the `'change'` mode they are
 * that field, and each field that is touched or already has a result in
 * `errors`. In the `'touched'` mode they are the touched
 * fields. A validator gets all the values, so a change can make the result of a
 * validated field stale (a confirmation that compares to a password). A field
 * that the user has not used gets no result. A field in `external` keeps its
 * issue from `set-errors-external`, so it does not run.
 *
 * @internal
 */
function changeValidationFields<T>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
	name: string,
	validateOn: 'touched' | 'change',
	state: FormState<T>,
	external: Record<string, true>,
): string[] {
	return validatedFields(validate, questions).filter((key) => {
		if (Object.hasOwn(external, key)) return false

		if (state.touched[key]) return true

		return validateOn === 'change' && (key === name || Object.hasOwn(state.errors, key))
	})
}

/**
 * Gives `checks` without each check whose question changes with `values`. Its
 * answer is about the old values, so it must not land. Gives the same
 * reference when no check drops.
 *
 * @internal
 */
function keepSameQuestions<T>(
	checks: Record<string, FieldCheck>,
	questions: FormChecks<T> | undefined,
	values: T,
): Record<string, FieldCheck> {
	const kept = Object.entries(checks).filter(([name, check]) =>
		sameValues(check.about, findQuestion(questions?.[name as keyof T], name as keyof T, values)),
	)

	return kept.length === Object.keys(checks).length ? checks : Object.fromEntries(kept)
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
		// The issues stay until the next submit, but the answer to an old question
		// must not land on the new value.
		const checks = keepSameQuestions(state.checks, action.questions, nextValues)

		return { ...state, values: nextValues, external, dirty, checks }
	}

	const fields = changeValidationFields(
		action.validate,
		action.questions,
		action.name,
		action.validateOn,
		state,
		external,
	)

	const run = validateFields(
		action.validate,
		action.questions,
		state.checks,
		nextValues,
		fields,
		true,
	)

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
		checks: run.checks,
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

			// The external issue replaces the answer of a check.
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
 * field still holds. A later question of the field replaced each other check,
 * so its result does not land. `settledIssues` gets the first issue of each
 * field that the action gives an issue.
 *
 * @internal
 */
function settleChecks<T>(state: FormState<T>, settled: readonly SettledCheck[]): FormState<T> {
	const results = new Map(settled.map(({ check, result }) => [check, result]))

	// The object finds the field, not a name: the name of a field can change.
	const landed = Object.entries(state.checks).filter(([, check]) => results.has(check))

	if (landed.length === 0) return state

	const errors = { ...state.errors }
	const checks = { ...state.checks }

	const settledIssues: Record<string, string> = {}

	for (const [name, check] of landed) {
		const result = results.get(check)

		const issues = answeredIssues(result)

		checks[name] = { ...check, result }

		errors[name] = issues

		// The message of a field shows its first issue.
		if (issues?.[0]) settledIssues[name] = issues[0]
	}

	return { ...state, errors, checks, settledIssues }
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
				checks: keepSameQuestions(state.checks, action.questions, action.values),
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
				settledIssues: {},
				formError: null,
			}
		}
		case 'submit-validate':
			return {
				...state,
				errors: action.errors,
				touched: action.touched,
				external: {},
				checks: action.checks,
				formError: action.formError,
			}
		case 'settle-checks':
			return settleChecks(state, action.settled)
	}
}
