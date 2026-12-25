import {
	formatFormPath,
	parseFormPath,
	readField,
	readRows,
} from '../../../primitives/form/form-path'
import { isPlainObject } from '../../../utilities/is-record'
import { sameValues } from '../../../utilities/same-values'
import { hasRow } from './form-rows'
import type {
	CheckResult,
	Errors,
	FieldCheck,
	FormChecks,
	RequiredFields,
	SchemaValidators,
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

/** What a rule and an `about` get after the value. A field in a row also gets its row and the index of the row. */
type RuleContext = [values: unknown, row?: unknown, index?: number]

/** The rule of one field. */
type Rule = (value: unknown, ...rest: RuleContext) => ValidatorResult

/** The question of one field. */
type Question = {
	ask: (about: unknown, signal: AbortSignal) => Promise<ValidatorResult>
	about?: (value: unknown, ...rest: RuleContext) => unknown
	debounce?: number
}

/** An entry of a {@link Validators} map: a rule, or the rules of a list. */
type RuleEntry = Rule | { validate?: Rule; row: Record<string, Rule | undefined> } | undefined

/** An entry of a {@link FormChecks} map: a question, or the questions of a list. */
type QuestionEntry = Question | { row: Record<string, Question | undefined> } | undefined

/** The entries of one key of the values. */
function entriesFor<T>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
	key: string,
): { rule: RuleEntry; question: QuestionEntry } {
	return {
		rule: validate?.[key as keyof T] as RuleEntry,
		question: questions?.[key as keyof T] as QuestionEntry,
	}
}

/** The rule and the question of the whole field `key`, not of the fields of its rows. */
function ownRules({ rule, question }: ReturnType<typeof entriesFor>): {
	rule: Rule | undefined
	question: Question | undefined
} {
	return {
		rule: typeof rule === 'function' ? rule : rule?.validate,
		question: question && 'ask' in question ? question : undefined,
	}
}

/** The rules and the questions of the fields of a row, by the name of the field. */
function rowRules({ rule, question }: ReturnType<typeof entriesFor>): {
	rules: Record<string, Rule | undefined>
	questions: Record<string, Question | undefined>
} {
	return {
		rules: rule && 'row' in rule ? rule.row : {},
		questions: question && 'row' in question ? question.row : {},
	}
}

/**
 * The names of the required fields. The control of a removed row is on the page
 * until the next commit, so a field of an absent row does not count.
 */
function requiredNames(
	required: RequiredFields | undefined,
	values: Record<string, unknown>,
): string[] {
	return Object.keys(required?.fields ?? {}).filter((name) => hasRow(values, name))
}

/**
 * The names of the fields that have a rule or a question, or that are required.
 * A list gives the name of each such field in each of its rows.
 *
 * @internal
 */
export function validatedFields<T extends Record<string, unknown>>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
	values: T,
	required?: RequiredFields,
): string[] {
	const names = requiredNames(required, values)

	for (const key of new Set([...Object.keys(validate ?? {}), ...Object.keys(questions ?? {})])) {
		const entries = entriesFor(validate, questions, key)

		const own = ownRules(entries)

		if (own.rule || own.question) names.push(key)

		const items = values[key]

		if (!Array.isArray(items)) continue

		const row = rowRules(entries)

		const fields = new Set([...Object.keys(row.rules), ...Object.keys(row.questions)])

		for (const index of items.keys()) {
			for (const field of fields) names.push(formatFormPath({ list: key, index, field }))
		}
	}

	return [...new Set(names)]
}

/** The issues that the server gave for a check, or `undefined` for none or for no answer yet. @internal */
export function answeredIssues(result: CheckResult | undefined): string[] | undefined {
	return typeof result === 'object' ? result.issues : undefined
}

/**
 * The names of the fields in the rows of `list`: each key of a row, and each
 * field that has a rule or a question, or that is required. It is empty for a
 * field that holds no list of plain objects and has no such field.
 *
 * @internal
 */
export function rowFields<T extends Record<string, unknown>>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
	values: T,
	list: string,
	required?: RequiredFields,
): string[] {
	const items = values[list]

	if (!Array.isArray(items)) return []

	const { rules, questions: asked } = rowRules(entriesFor(validate, questions, list))

	const names = items.flatMap((row, index) => {
		const fields = { ...(isPlainObject(row) ? row : undefined), ...rules, ...asked }

		return Object.keys(fields).map((field) => formatFormPath({ list, index, field }))
	})

	const needed = requiredNames(required, values).filter(
		(name) => parseFormPath(values, name)?.list === list,
	)

	return [...new Set([...names, ...needed])]
}

/**
 * The rule and the question of the field `name`, with the arguments that each
 * one gets after the value.
 */
function resolveRules<T extends Record<string, unknown>>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
	values: T,
	name: string,
): {
	rule: Rule | undefined
	question: Question | undefined
	rest: RuleContext
} {
	const path = parseFormPath(values, name)

	if (!path) return { ...ownRules(entriesFor(validate, questions, name)), rest: [values] }

	const { list, index, field } = path

	const row = rowRules(entriesFor(validate, questions, list))

	return {
		rule: row.rules[field],
		question: row.questions[field],
		rest: [values, readRows(values, path)[index], index],
	}
}

/** The value that `question` is about, or `undefined` for no question. */
function questionAbout(question: Question | undefined, value: unknown, rest: RuleContext): unknown {
	if (!question) return undefined

	return question.about ? question.about(value, ...rest) : value
}

/**
 * The value that the question of the field `name` is about, or `undefined` for
 * no question.
 *
 * @internal
 */
export function findQuestion<T extends Record<string, unknown>>(
	questions: FormChecks<T> | undefined,
	values: T,
	name: string,
): unknown {
	const { question, rest } = resolveRules(undefined, questions, values, name)

	return questionAbout(question, readField(values, name), rest)
}

/**
 * The check of a field whose rule passes: the check that it holds while the
 * question stays the same, a new check for a new or a failed question, or
 * `undefined` for no question.
 *
 * @internal
 */
function nextCheck(
	held: FieldCheck | undefined,
	question: Question | undefined,
	about: unknown,
	typing: boolean,
): FieldCheck | undefined {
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
 * Validates `names`: refuses each required field that is empty, runs the rule of
 * each other field, then finds its question. A field shows the issue of its
 * empty value or of its rule, or else the issue that the server gave for the
 * question that it holds, or else nothing. A field keeps its check while
 * its rule passes and its question stays the same. It gives the same `checks`
 * reference when no field changes its check. It asks nothing: `useFormChecks`
 * asks the checks of the committed state.
 *
 * @param held - The checks of the form state.
 * @param typing - Whether a new question waits for its debounce.
 * @param required - The fields whose control is `required`.
 * @internal
 */
export function validateFields<T extends Record<string, unknown>>(
	validate: Validators<T> | undefined,
	questions: FormChecks<T> | undefined,
	held: Record<string, FieldCheck>,
	values: T,
	names: readonly string[],
	typing: boolean,
	required?: RequiredFields,
): ValidationRun {
	const errors: Errors = {}

	let checks = held

	for (const name of names) {
		const value = readField(values, name)

		const { rule, question, rest } = resolveRules(validate, questions, values, name)

		const issues = required?.fields[name]?.(value)
			? [required.issue]
			: normalizeIssues(rule?.(value, ...rest))

		const about = issues ? undefined : questionAbout(question, value, rest)

		const check = nextCheck(held[name], question, about, typing)

		if (check !== held[name]) {
			if (checks === held) checks = { ...held }

			if (check) checks[name] = check
			else delete checks[name]
		}

		errors[name] = issues ?? answeredIssues(check?.result)
	}

	return { errors, checks }
}
