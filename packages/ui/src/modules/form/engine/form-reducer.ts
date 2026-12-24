import { hasFormIssues } from '../../../primitives/form/form-issues'
import { parseFormPath, readField } from '../../../primitives/form/form-path'
import { sameValues } from '../../../utilities/same-values'
import { changeRows, hasRow, replaceRows, seedRows, syncRows, writeField } from './form-rows'
import {
	answeredIssues,
	findQuestion,
	rowFields,
	validateFields,
	validatedFields,
} from './form-validate'
import type {
	Errors,
	FieldCheck,
	FormAction,
	FormChecks,
	FormRow,
	FormState,
	RequiredFields,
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
	const { validate, questions, required } = action

	// The name of a list covers the fields of its rows, so a step of a form that
	// marks the list shows the issue of an empty row.
	const covered = action.names.flatMap((name) => [
		name,
		...rowFields(validate, questions, state.values, name, required),
	])

	const names = covered.filter((name) => !state.touched[name] && hasRow(state.values, name))

	if (names.length === 0) return state

	const nextTouched = { ...state.touched }

	for (const name of names) nextTouched[name] = true

	if (action.validateOn === 'submit') {
		return { ...state, touched: nextTouched }
	}

	const run = validateFields(
		validate,
		questions,
		state.checks,
		state.values,
		names,
		false,
		required,
	)

	return {
		...state,
		errors: { ...state.errors, ...run.errors },
		touched: nextTouched,
		checks: run.checks,
	}
}

/**
 * The fields that a change of the fields in `names` validates. In the
 * `'change'` mode they are these fields, and each field that is touched or
 * already has a result in `errors`. In the `'touched'` mode they are the touched
 * fields. A validator gets all the values, so a change can make the result of a
 * validated field stale (a confirmation that compares to a password). A field
 * that the user has not used gets no result. A field in `external` keeps its
 * issue from `set-errors-external`, so it does not run.
 *
 * @internal
 */
function changeValidationFields<T extends Record<string, unknown>>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
	names: readonly string[],
	validateOn: 'touched' | 'change',
	state: FormState<T>,
	required: RequiredFields | undefined,
): string[] {
	return validatedFields(validate, questions, state.values, required).filter((key) => {
		if (Object.hasOwn(state.external, key)) return false

		if (state.touched[key]) return true

		return validateOn === 'change' && (names.includes(key) || Object.hasOwn(state.errors, key))
	})
}

/**
 * Gives `checks` without each check whose question changes with `values`. Its
 * answer is about the old values, so it must not land. Gives the same
 * reference when no check drops.
 *
 * @internal
 */
function keepSameQuestions<T extends Record<string, unknown>>(
	checks: Record<string, FieldCheck>,
	questions: FormChecks<T> | undefined,
	values: T,
): Record<string, FieldCheck> {
	const kept = Object.entries(checks).filter(([name, check]) =>
		sameValues(check.about, findQuestion(questions, values, name)),
	)

	return kept.length === Object.keys(checks).length ? checks : Object.fromEntries(kept)
}

/**
 * The value that `name` starts from, which its `dirty` flag compares to. A field
 * of a row starts from the start value of its row, because the row of the
 * defaults at that index can be a different one.
 *
 * @internal
 */
function startValue<T extends Record<string, unknown>>(state: FormState<T>, name: string): unknown {
	const path = parseFormPath(state.values, name)

	if (!path) return state.defaults[name]

	const start = state.rows[path.list]?.[path.index]?.start as Record<string, unknown> | undefined

	return start?.[path.field]
}

/**
 * Gives `dirty` with the flags of the fields in `names`, for the values of
 * `state`: a field joins it when its value differs from the value that it
 * starts from, and leaves it when the value is the same again. It gives the
 * same reference when each field keeps its flag.
 *
 * @internal
 */
function nextDirty<T extends Record<string, unknown>>(
	state: FormState<T>,
	names: readonly string[],
): Record<string, true> {
	let next = state.dirty

	for (const name of names) {
		const dirty = !sameValues(readField(state.values, name), startValue(state, name))

		if (Object.hasOwn(next, name) === dirty) continue

		if (next === state.dirty) next = { ...next }

		if (dirty) next[name] = true
		else delete next[name]
	}

	return next
}

/**
 * Ends a change of the fields in `names`, whose new values `state` holds. The
 * fields leave `external` and take their `dirty` flags, and then the fields that
 * {@link changeValidationFields} gives validate. A field in `external` does not
 * run.
 *
 * @internal
 */
function commitChange<T extends Record<string, unknown>>(
	state: FormState<T>,
	names: readonly string[],
	{
		validate,
		questions,
		required,
		validateOn,
	}: Pick<
		Extract<FormAction<T>, { type: 'set-value' }>,
		'validate' | 'questions' | 'required' | 'validateOn'
	>,
): FormState<T> {
	const left = names.filter((name) => Object.hasOwn(state.external, name))

	const external = left.length > 0 ? { ...state.external } : state.external

	for (const name of left) delete external[name]

	const next = { ...state, external, dirty: nextDirty(state, names) }

	if (validateOn === 'submit') {
		// The issues stay until the next submit, but the answer to an old question
		// must not land on the new value.
		return { ...next, checks: keepSameQuestions(next.checks, questions, next.values) }
	}

	const fields = changeValidationFields(validate, questions, names, validateOn, next, required)

	const { errors, checks } = validateFields(
		validate,
		questions,
		next.checks,
		next.values,
		fields,
		true,
		required,
	)

	// A changed field left `external`, so its issue goes. A validator result
	// replaces it, and with no result (no validator for the field) the field has
	// no issue.
	for (const name of left) if (!Object.hasOwn(errors, name)) errors[name] = undefined

	return {
		...next,
		errors: Object.keys(errors).length > 0 ? { ...next.errors, ...errors } : next.errors,
		checks,
	}
}

/**
 * Applies the `set-value` action: writes the value, and commits the change of
 * its field. A write of a field in a row is also a change of the list, and a
 * write to a row that is not there changes nothing. A write of a whole list
 * makes new rows ({@link replaceRows}).
 *
 * @internal
 */
function setFieldValue<T extends Record<string, unknown>>(
	state: FormState<T>,
	action: Extract<FormAction<T>, { type: 'set-value' }>,
): FormState<T> {
	const { name, value } = action

	const path = parseFormPath(state.values, name)

	if (path && !hasRow(state.values, name)) return state

	const base = path ? state : replaceRows(state, name, value)

	const next = { ...base, values: writeField(state.values, name, value) }

	return commitChange(next, path ? [name, path.list] : [name], action)
}

/**
 * Applies the `check-required` action: validates again each named field that
 * became required, or that is no longer required. As a change does, it leaves a
 * field that the reader has not used, and a field in `external`.
 *
 * @internal
 */
function checkRequired<T extends Record<string, unknown>>(
	state: FormState<T>,
	{
		names,
		validate,
		questions,
		required,
		validateOn,
	}: Extract<FormAction<T>, { type: 'check-required' }>,
): FormState<T> {
	if (validateOn === 'submit') return state

	const fields = names.filter((name) => {
		if (!hasRow(state.values, name) || Object.hasOwn(state.external, name)) return false

		if (state.touched[name]) return true

		return validateOn === 'change' && Object.hasOwn(state.errors, name)
	})

	if (fields.length === 0) return state

	const { errors, checks } = validateFields(
		validate,
		questions,
		state.checks,
		state.values,
		fields,
		true,
		required,
	)

	return { ...state, errors: { ...state.errors, ...errors }, checks }
}

/**
 * Applies the `change-rows` action: changes the rows, marks the list touched,
 * and commits the change of the list. Thus a rule that compares rows stays
 * current. A question of a row that moved is the same question, so the form does
 * not ask it again.
 *
 * @internal
 */
function changeListRows<T extends Record<string, unknown>>(
	state: FormState<T>,
	action: Extract<FormAction<T>, { type: 'change-rows' }>,
): FormState<T> {
	const { list, change } = action

	const next = changeRows(state, list, change)

	if (next === state) return state

	return commitChange({ ...next, touched: { ...next.touched, [list]: true } }, [list], action)
}

/**
 * Gives `errors` with each issue of an absent row at its list. No control shows
 * a field of such a row, and an issue that the reader cannot see still fails
 * the submit.
 *
 * @internal
 */
function placeErrors<T extends Record<string, unknown>>(
	state: FormState<T>,
	errors: Errors,
): Errors {
	const placed: Errors = {}

	const absent: Errors = {}

	for (const name in errors) (hasRow(state.values, name) ? placed : absent)[name] = errors[name]

	for (const name in absent) {
		const path = parseFormPath(state.values, name)

		const issues = absent[name]

		if (path && issues) placed[path.list] = [...(placed[path.list] ?? []), ...issues]
	}

	return placed
}

/**
 * Applies the `set-errors-external` action: merges the errors, and marks each
 * field with an issue touched and external. A field that the action clears
 * leaves `external`. A cleared field that has no entry in `errors` gets no
 * entry. Thus the `'change'` mode does not validate a field that the user did
 * not use ({@link changeValidationFields}). The list takes an issue of an absent
 * row ({@link placeErrors}).
 *
 * @internal
 */
function setExternalErrors<T extends Record<string, unknown>>(
	state: FormState<T>,
	errors: Errors,
): FormState<T> {
	const nextErrors = { ...state.errors }
	const nextTouched = { ...state.touched }
	const nextExternal = { ...state.external }
	const nextChecks = { ...state.checks }

	const placed = placeErrors(state, errors)

	for (const key in placed) {
		if (hasFormIssues(placed[key])) {
			nextErrors[key] = placed[key]

			nextTouched[key] = true

			nextExternal[key] = true

			// The external issue replaces the answer of a check.
			delete nextChecks[key]
		} else {
			if (Object.hasOwn(nextErrors, key)) nextErrors[key] = placed[key]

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

/**
 * Applies the `sync-values` action: `values` replaces the values and the
 * defaults, and the rows fit to it ({@link syncRows}).
 *
 * @internal
 */
function syncValues<T extends Record<string, unknown>>(
	state: FormState<T>,
	values: T,
	questions: FormChecks<T> | undefined,
): FormState<T> {
	const next = syncRows(state, values)

	return {
		...next,
		values,
		defaults: values,
		dirty: {},
		checks: keepSameQuestions(next.checks, questions, values),
		submitted: null,
	}
}

/**
 * Applies the `save` action: the values that a submit saved become the
 * defaults, and each field compares to them. A reset, a sync, or a newer submit
 * since that submit set a newer baseline, so the action then changes nothing.
 *
 * @internal
 */
function saveValues<T extends Record<string, unknown>>(
	state: FormState<T>,
	values: T,
): FormState<T> {
	if (state.submitted !== values) return state

	const rows = { ...state.rows }

	for (const list in rows) {
		// A list that changed after the submit does not tell which row is which.
		if (state.values[list] !== values[list]) continue

		const items = values[list] as readonly unknown[]

		rows[list] = (rows[list] as readonly FormRow[]).map((row, index) => ({
			...row,
			start: items[index],
		}))
	}

	const next = { ...state, defaults: values, rows, submitted: null }

	return {
		...next,
		dirty: nextDirty(next, [...Object.keys(state.values), ...Object.keys(state.dirty)]),
	}
}

/** Reducer for `Form` state: applies value/touched/error/form-error/sync/reset/submit/settle/save actions, re-validating per `validateOn`. A submit sets the issue of the whole form to the result of its client rule, and so clears an issue of the last attempt. @internal */
export function formReducer<T extends Record<string, unknown>>(
	state: FormState<T>,
	action: FormAction<T>,
): FormState<T> {
	switch (action.type) {
		case 'set-value':
			return setFieldValue(state, action)
		case 'change-rows':
			return changeListRows(state, action)
		case 'set-touched':
			return touchFields(state, action)
		case 'check-required':
			return checkRequired(state, action)
		case 'set-errors-external':
			return setExternalErrors(state, action.errors)
		case 'set-form-error':
			return state.formError === action.formError
				? state
				: { ...state, formError: action.formError }
		case 'sync-values':
			if (state.values === action.values && state.defaults === action.values) return state

			return syncValues(state, action.values, action.questions)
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
				submitted: null,
				...seedRows(defaults, state.nextRow),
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
				submitted: action.values,
			}
		case 'settle-checks':
			return settleChecks(state, action.settled)
		case 'save':
			return saveValues(state, action.values)
	}
}
