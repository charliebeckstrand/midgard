import { foldText } from '../../../core/fold-text'
import { parseNumeric } from '../../../utilities/parse-numeric'
import type { QueryGroup, QueryNode } from './types'

/**
 * Whether a value counts as filled for an operator that needs one. Nullish,
 * blank or whitespace-only strings, and empty arrays read as empty.
 * {@link imposesConstraint} reads it, so an operator that needs a value puts no
 * constraint on the rows while its value is empty.
 *
 * @internal
 */
function isEmptyValue(value: unknown): boolean {
	// A range tuple is empty only when every bound is: an open-ended range with
	// one bound set still constrains rows.
	return Array.isArray(value) ? value.every((item) => isEmptyValue(item)) : isBlank(value)
}

/**
 * Operators that evaluate without a rule value: their matcher ignores the second
 * argument. Every other operator imposes no constraint when its value is empty.
 * A half-built or cleared rule therefore never hides rows, such as a date rule
 * whose value was cleared back to blank. Mirrors the `noValue` operator flag in
 * `getOperators`, and `query-operators.test.ts` holds the two equal.
 *
 * @internal
 */
export const VALUELESS_OPERATORS = new Set(['isEmpty', 'isNotEmpty', 'isTrue', 'isFalse'])

/**
 * Operators that read a `[min, max]` range ({@link isRange}) as their value.
 * Each other operator that reads a value reads a scalar ({@link isScalar}).
 * Mirrors the `range` operator flag in `getOperators`, and
 * `query-operators.test.ts` holds the two equal.
 *
 * @internal
 */
export const RANGE_OPERATORS = new Set(['between'])

/**
 * Operators that read a set ({@link isSet}) as their value. Mirrors the `set`
 * operator flag in `setOperators`, and `query-operators.test.ts` holds the two
 * equal.
 *
 * @internal
 */
export const SET_OPERATORS = new Set(['in', 'notIn'])

/**
 * Operators that compare a field value and the rule value as numbers. The
 * rule value, or each bound of a range, must convert to a finite number
 * ({@link isNumeric}).
 *
 * @internal
 */
const NUMERIC_OPERATORS = new Set(['gt', 'gte', 'lt', 'lte', 'between'])

/**
 * Coerces any value to a string for text operators; nullish becomes `''`. The
 * dashboard scope stores a selected value in this form, as `equals` reads it.
 *
 * @internal
 */
export function asText(value: unknown): string {
	return value == null ? '' : String(value)
}

/**
 * Reads a value as text in the form that the text operators compare: with no
 * accents and in lower case ({@link foldText}), as the grid quick search
 * reads it. So the rule value "cafe" finds the cell "Café".
 *
 * @internal
 */
function asFolded(value: unknown): string {
	return foldText(asText(value))
}

/**
 * Reads a cell or a bound as a number for numeric operators, through
 * {@link parseNumeric}, the rule the grid sorts by. A value that does not parse
 * is `NaN`, so a blank cell matches no comparison and is not read as `0`.
 *
 * @internal
 */
function asNumber(value: unknown): number {
	return parseNumeric(value) ?? Number.NaN
}

/**
 * Whether a range bound is blank, so that the bound is open-ended. A nullish
 * bound, and a string that is empty or holds only whitespace, are blank. The
 * evaluator and the summary both read a bound through it.
 *
 * @internal
 */
export function isBlank(value: unknown): boolean {
	return value == null || (typeof value === 'string' && value.trim() === '')
}

/**
 * Whether a cell holds the rule value, for `equals` and `notEquals`. A number
 * rule value, which the number input of the builder writes, reads the cell
 * through {@link asNumber}, as the order operators do. So the cell `$1,234.50`
 * holds `1234.5`, and a blank cell holds no number. Each other rule value reads
 * the cell as text, with the case and the accents ignored ({@link foldText}),
 * as the other text operators do. So the cell `Lee` holds `lee`, and the cell
 * `Café` holds `cafe`.
 *
 * @internal
 */
function holdsValue(fieldValue: unknown, ruleValue: unknown): boolean {
	return typeof ruleValue === 'number'
		? asNumber(fieldValue) === ruleValue
		: asFolded(fieldValue) === asFolded(ruleValue)
}

/**
 * Whether a cell holds one member of a set, for `in` and `notIn`. Each member
 * reads through {@link holdsValue}, as `equals` reads it. A cell that is an
 * array, such as the tags of a row, holds the set when one of its items holds
 * a member.
 *
 * @internal
 */
function holdsMember(fieldValue: unknown, set: unknown): boolean {
	const cells = Array.isArray(fieldValue) ? fieldValue : [fieldValue]

	return (set as unknown[]).some((member) => cells.some((cell) => holdsValue(cell, member)))
}

/**
 * Predicate per operator value, over a field value and the rule's value. Mirrors
 * the default operator sets in {@link getOperators}; text matches ignore the
 * case and the accents ({@link asFolded}), date comparisons rely on ISO (`YYYY-MM-DD`) string order.
 * A blank date cell is not before or after a date, as a blank number cell
 * matches no comparison. A predicate gets only a rule value that
 * {@link imposesConstraint} accepts, so it does not check the shape of that
 * value.
 *
 * @internal
 */
const matchers: Record<string, (fieldValue: unknown, ruleValue: unknown) => boolean> = {
	equals: (a, b) => holdsValue(a, b),
	notEquals: (a, b) => !holdsValue(a, b),
	contains: (a, b) => asFolded(a).includes(asFolded(b)),
	startsWith: (a, b) => asFolded(a).startsWith(asFolded(b)),
	endsWith: (a, b) => asFolded(a).endsWith(asFolded(b)),
	isEmpty: (a) => asText(a) === '',
	isNotEmpty: (a) => asText(a) !== '',
	gt: (a, b) => asNumber(a) > asNumber(b),
	gte: (a, b) => asNumber(a) >= asNumber(b),
	lt: (a, b) => asNumber(a) < asNumber(b),
	lte: (a, b) => asNumber(a) <= asNumber(b),
	between: (a, b) => {
		const [low, high] = b as unknown[]

		// A blank bound is open-ended (±∞), so one-sided ranges still constrain.
		const lo = isBlank(low) ? Number.NEGATIVE_INFINITY : asNumber(low)
		const hi = isBlank(high) ? Number.POSITIVE_INFINITY : asNumber(high)

		const value = asNumber(a)

		return value >= lo && value <= hi
	},
	before: (a, b) => !isBlank(a) && asText(a) < asText(b),
	after: (a, b) => !isBlank(a) && asText(a) > asText(b),
	isTrue: (a) => a === true,
	isFalse: (a) => a === false,
	in: (a, b) => holdsMember(a, b),
	notIn: (a, b) => !holdsMember(a, b),
}

/**
 * The name of each operator that the evaluator knows, one for each matcher. A
 * parity test holds it equal to the built-in operator sets, so the summary
 * finds a label for each operator that the evaluator applies.
 *
 * @internal
 */
export const KNOWN_OPERATORS: ReadonlySet<string> = new Set(Object.keys(matchers))

/**
 * Whether a value is a scalar that JSON can hold: a string, a number, or a
 * boolean. An array, an object, and a `Date` are not scalars.
 *
 * @internal
 */
function isScalar(value: unknown): boolean {
	return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
}

/**
 * Whether a value is a range: a `[min, max]` pair whose bounds are each blank
 * ({@link isBlank}) or a scalar ({@link isScalar}). A blank bound is open.
 *
 * @internal
 */
function isRange(value: unknown): boolean {
	return (
		Array.isArray(value) &&
		value.length === 2 &&
		value.every((bound) => isBlank(bound) || isScalar(bound))
	)
}

/**
 * Whether a value is a set: a list of one or more members, each a string or a
 * number that is not blank ({@link isBlank}). A set holds no `boolean`, no
 * blank member, and no nested list, so each member is a value that a row can
 * hold.
 *
 * @internal
 */
function isSet(value: unknown): boolean {
	return (
		Array.isArray(value) &&
		value.length > 0 &&
		value.every(
			(member) => (typeof member === 'string' || typeof member === 'number') && !isBlank(member),
		)
	)
}

/**
 * Whether a value converts to a finite number, as a numeric operator reads it.
 * For a range, each bound must convert, or be blank. So `18` and `'18'` are
 * numeric, and `'abc'` and `NaN` are not.
 *
 * @internal
 */
function isNumeric(value: unknown): boolean {
	const items = Array.isArray(value) ? value : [value]

	return items.every((item) => isBlank(item) || Number.isFinite(asNumber(item)))
}

/**
 * Whether a rule with this operator and value puts a constraint on the rows.
 * It does when the evaluator has a matcher for the operator, and the operator
 * reads no value or its value is filled ({@link isEmptyValue}). A filled value
 * must also have the shape that the operator reads: a range for an operator in
 * {@link RANGE_OPERATORS}, a set ({@link isSet}) for an operator in
 * {@link SET_OPERATORS}, else a scalar. For an operator in
 * {@link NUMERIC_OPERATORS}, the value must also be numeric. The field set has
 * no part in the judgment, because the evaluator reads no field set.
 *
 * @remarks This is the one definition of an active rule. The fold, the active
 * judgment, and the summary all read it, so they give the same reading of a
 * rule. The own-key test stops an inherited name, such as `toString`, from
 * reading as a matcher. A `between` value that is not a range
 * ({@link isRange}), such as `5`, `[10]`, or `[[1], 5]`, reads as no
 * constraint. So does a `gt` value that is not a scalar, such as `[1, 2]`, or
 * a `gt` value that is not numeric, such as `'abc'`. An `in` value that is not
 * a set, such as `'a'`, `[]`, or `['a', '']`, reads as no constraint too.
 *
 * @internal
 */
export function imposesConstraint(operator: string, value: unknown): boolean {
	if (!Object.hasOwn(matchers, operator)) return false

	if (VALUELESS_OPERATORS.has(operator)) return true

	const listShape = SET_OPERATORS.has(operator) ? isSet : isScalar

	const hasShape = RANGE_OPERATORS.has(operator) ? isRange : listShape

	if (isEmptyValue(value) || !hasShape(value)) return false

	return !NUMERIC_OPERATORS.has(operator) || isNumeric(value)
}

/**
 * Tests one operator against a field value and a rule value, or gives
 * `undefined` when the rule puts no constraint on the rows. See
 * {@link matchQueryRule} for the cases. The fold in {@link evaluateQuery} drops
 * such a rule.
 *
 * @internal
 */
function testRule(operator: string, fieldValue: unknown, ruleValue: unknown): boolean | undefined {
	if (!imposesConstraint(operator, ruleValue)) return undefined

	return matchers[operator]?.(fieldValue, ruleValue)
}

/**
 * Tests one operator against a field value and a rule value. Four cases pass as
 * "no constraint", so a half-built or cleared rule never hides rows:
 *
 * - an unknown operator;
 * - a value-requiring operator whose value is empty (a blank text box, a
 *   cleared date, an all-blank range);
 * - a value of the wrong shape for its operator, such as `5`, `[10]`, or
 *   `[[1], 5]` for `between`, or `[1, 2]` for `gt`;
 * - a value that is not numeric for a numeric operator, such as `'abc'` for
 *   `gt`, or `['abc', 10]` for `between`.
 *
 * Value-less operators (`is Empty`, `is true`, …) evaluate regardless.
 *
 * @internal
 */
export function matchQueryRule(operator: string, fieldValue: unknown, ruleValue: unknown): boolean {
	return testRule(operator, fieldValue, ruleValue) ?? true
}

/**
 * Folds a group's children left to right, or gives `undefined` when no child
 * puts a constraint on the rows. A child with no constraint drops out, and its
 * combinator drops with it.
 *
 * @internal
 */
function foldGroup(group: QueryGroup, getValue: (field: string) => unknown): boolean | undefined {
	let result: boolean | undefined

	for (const node of group.children) {
		const value =
			node.type === 'group'
				? foldGroup(node, getValue)
				: testRule(node.operator, getValue(node.field), node.value)

		if (value === undefined) continue

		if (result === undefined) result = value
		else result = (node.combinator ?? 'and') === 'and' ? result && value : result || value
	}

	return result
}

/**
 * Evaluates a query tree against a row, reading each rule's field through
 * `getValue`. Children fold left-to-right by their `combinator` (no AND/OR
 * precedence: sequential, matching the builder's visual order).
 *
 * @remarks A child that puts no constraint on the rows drops out of the fold,
 * with its combinator. Such a child is a rule that {@link matchQueryRule} passes
 * as no constraint, or a group of such children. So `A OR (blank rule)` reads
 * as `A`, as the summary shows it. A query with no constraint matches every row.
 *
 * @param group - The query group (typically the root) to evaluate.
 * @param getValue - Resolves a field name to that row's value.
 * @returns Whether the row satisfies the query.
 */
export function evaluateQuery(group: QueryGroup, getValue: (field: string) => unknown): boolean {
	return foldGroup(group, getValue) ?? true
}

/**
 * A compiled query: it tests one row, and reads each field of the row through
 * `getValue`.
 *
 * @internal
 */
export type CompiledQuery = (getValue: (field: string) => unknown) => boolean

/** One constrained child of a compiled group, and the combinator that joins it. @internal */
type CompiledStep = { and: boolean; test: CompiledQuery }

/**
 * Compiles one node, or gives `null` when the node puts no constraint on the
 * rows. {@link imposesConstraint} reads only the operator and the rule value,
 * so the compile makes that judgment one time, not one time for each row.
 *
 * @internal
 */
function compileNode(node: QueryNode): CompiledQuery | null {
	if (node.type === 'group') return compileGroup(node)

	if (!imposesConstraint(node.operator, node.value)) return null

	const match = matchers[node.operator] as (fieldValue: unknown, ruleValue: unknown) => boolean

	const { field, value } = node

	return (getValue) => match(getValue(field), value)
}

/**
 * Compiles a group into one test. The steps fold left to right, as in
 * {@link foldGroup}. A step whose result cannot change the fold does not run:
 * `false` stays `false` under `and`, and `true` stays `true` under `or`.
 *
 * @internal
 */
function compileGroup(group: QueryGroup): CompiledQuery | null {
	const steps: CompiledStep[] = []

	for (const node of group.children) {
		const test = compileNode(node)

		if (test) steps.push({ and: (node.combinator ?? 'and') === 'and', test })
	}

	const [first, ...rest] = steps

	if (!first) return null

	if (rest.length === 0) return first.test

	return (getValue) => {
		let result = first.test(getValue)

		for (const step of rest) {
			if (step.and === result) result = step.test(getValue)
		}

		return result
	}
}

/**
 * Compiles a query tree into a test that gives the result of
 * {@link evaluateQuery}. It gives `null` when the tree puts no constraint on
 * the rows.
 *
 * @remarks
 * Use it to test many rows against one tree. The compile drops each child
 * that puts no constraint on the rows. The test then walks only the rules that
 * remain, and reads the matcher of each rule directly.
 *
 * @param group - The query group (typically the root) to compile.
 * @internal
 */
export function compileQuery(group: QueryGroup): CompiledQuery | null {
	return compileGroup(group)
}
