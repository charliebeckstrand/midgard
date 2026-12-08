// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createGroup, createRule } from '../../modules/query/engine/query-node'
import { setOperators } from '../../modules/query/engine/query-operators'
import type { QuerySummaryToken } from '../../modules/query/engine/query-summary'
import { formatQuerySummary, summarizeQuery } from '../../modules/query/engine/query-summary'
import type { QueryField, QueryNode, QueryRule } from '../../modules/query/engine/types'
import { localeIntl } from '../../primitives/intl/intl-catalog'

const nameField: QueryField = { name: 'name', label: 'Name', type: 'text' }

const ageField: QueryField = { name: 'age', label: 'Age', type: 'number' }

const statusField: QueryField = {
	name: 'status',
	label: 'Status',
	type: 'select',
	options: [
		{ value: 'active', label: 'Active' },
		{ value: 'pending', label: 'Pending' },
	],
}

const joinedField: QueryField = { name: 'joined', label: 'Joined', type: 'date' }

const verifiedField: QueryField = { name: 'verified', label: 'Verified', type: 'boolean' }

const fields = [nameField, ageField, statusField, joinedField, verifiedField]

const rule = (field: QueryField, patch: Partial<ReturnType<typeof createRule>>) => ({
	...createRule(field),
	...patch,
})

/** Summarizes an `and`-rooted group of `children` to its rendered line. */
const line = (children: QueryNode[]) => formatQuerySummary(createGroup('and', children), fields)

/** Summarizes an `and`-rooted group of `children` to its token stream. */
const stream = (children: QueryNode[]) => summarizeQuery(createGroup('and', children), fields)

describe('formatQuerySummary', () => {
	it('is empty for a query with no rules', () => {
		expect(line([])).toBe('')
	})

	it('is empty when every rule is blank', () => {
		expect(
			line([
				rule(nameField, { operator: 'contains', value: '' }),
				rule(ageField, { operator: 'gt', value: '' }),
			]),
		).toBe('')
	})

	it.for<[name: string, field: QueryField, patch: Partial<QueryRule>, text: string]>([
		[
			'renders a text rule as field, operator, and value',
			nameField,
			{ operator: 'contains', value: 'lee' },
			'Name contains lee',
		],
		[
			'resolves a select value to its option label',
			statusField,
			{ operator: 'equals', value: 'active' },
			'Status is Active',
		],
		[
			'falls back to the raw value when a select option is unknown',
			statusField,
			{ operator: 'equals', value: 'gone' },
			'Status is gone',
		],
		[
			'renders a number operator by its symbol',
			ageField,
			{ operator: 'gt', value: 30 },
			'Age > 30',
		],
		[
			'renders a two-bound range',
			ageField,
			{ operator: 'between', value: [10, 20] },
			'Age between 10 and 20',
		],
		[
			'renders a lower-bound-only range as ≥',
			ageField,
			{ operator: 'between', value: [18, ''] },
			'Age ≥ 18',
		],
		[
			'renders an upper-bound-only range as ≤',
			ageField,
			{ operator: 'between', value: ['', 65] },
			'Age ≤ 65',
		],
		[
			'renders a whitespace-only bound as open, as the evaluator reads it',
			ageField,
			{ operator: 'between', value: ['  ', 65] },
			'Age ≤ 65',
		],
		[
			'renders a date value verbatim',
			joinedField,
			{ operator: 'before', value: '2026-01-01' },
			'Joined before 2026-01-01',
		],
	])('%s', ([, field, patch, text]) => {
		expect(line([rule(field, patch)])).toBe(text)
	})

	it('omits the value for a value-less operator', () => {
		expect(line([createRule(verifiedField)])).toBe('Verified is true')
	})

	it('renders a value-less operator’s fixed value label', () => {
		expect(line([rule(nameField, { operator: 'isEmpty', value: '' })])).toBe('Name is Empty')

		expect(line([rule(nameField, { operator: 'isNotEmpty', value: '' })])).toBe('Name is not Empty')
	})

	// The evaluator reads each such value as no constraint.
	it.each([
		[
			'a numeric operator whose value is not numeric',
			rule(ageField, { operator: 'gt', value: 'abc' }),
		],
		[
			'a scalar operator whose value is an array',
			rule(ageField, { operator: 'gt', value: [1, 2] }),
		],
		[
			'a range with a bound that is not a scalar',
			rule(ageField, { operator: 'between', value: [[10], 20] }),
		],
		['a range that is not a pair', rule(ageField, { operator: 'between', value: [10] })],
		['a range whose value is not an array', rule(ageField, { operator: 'between', value: 5 })],
	])('drops %s, along with its combinator', (_, dropped) => {
		expect(
			line([
				rule(nameField, { operator: 'contains', value: 'lee' }),
				{ ...dropped, combinator: 'or' },
			]),
		).toBe('Name contains lee')
	})

	it('formats a number value and each range bound as a number of the locale', () => {
		expect(line([rule(ageField, { operator: 'gt', value: 2500000 })])).toBe('Age > 2,500,000')

		expect(line([rule(ageField, { operator: 'between', value: [1000, 2500000.5] })])).toBe(
			'Age between 1,000 and 2,500,000.5',
		)

		expect(line([rule(ageField, { operator: 'between', value: ['', 1000] })])).toBe('Age ≤ 1,000')

		// A string value stays as the app wrote it.
		expect(line([rule(ageField, { operator: 'gt', value: '$1,000' })])).toBe('Age > $1,000')
	})

	it('formats each range bound through the formatValue of the field, as a single value', () => {
		const priceField: QueryField = {
			name: 'price',
			label: 'Price',
			type: 'number',
			formatValue: (value) => `$${value}`,
		}

		const format = (patch: Partial<ReturnType<typeof createRule>>) =>
			formatQuerySummary(createGroup('and', [rule(priceField, patch)]), [priceField])

		expect(format({ operator: 'equals', value: 10 })).toBe('Price = $10')

		expect(format({ operator: 'between', value: [10, 20] })).toBe('Price between $10 and $20')

		expect(format({ operator: 'between', value: [10, ''] })).toBe('Price ≥ $10')
	})

	it('joins active rules by the later rule’s combinator', () => {
		expect(
			line([
				rule(nameField, { operator: 'contains', value: 'lee' }),
				rule(ageField, { operator: 'gt', value: 30, combinator: 'or' }),
			]),
		).toBe('Name contains lee OR Age > 30')
	})

	it('drops a blank middle rule along with its combinator', () => {
		expect(
			line([
				rule(nameField, { operator: 'contains', value: 'lee' }),
				rule(ageField, { operator: 'gt', value: '', combinator: 'or' }),
				rule(statusField, { operator: 'equals', value: 'pending', combinator: 'and' }),
			]),
		).toBe('Name contains lee AND Status is Pending')
	})

	it('brackets a nested group and joins it by its own combinator', () => {
		expect(
			line([
				rule(nameField, { operator: 'contains', value: 'lee' }),
				createGroup('or', [
					rule(ageField, { operator: 'gt', value: 30 }),
					rule(statusField, { operator: 'equals', value: 'pending', combinator: 'or' }),
				]),
			]),
		).toBe('Name contains lee OR (Age > 30 OR Status is Pending)')
	})

	it('drops a nested group with no active rules', () => {
		expect(
			line([
				rule(nameField, { operator: 'contains', value: 'lee' }),
				createGroup('and', [rule(ageField, { operator: 'gt', value: '' })]),
			]),
		).toBe('Name contains lee')
	})

	it('renders an unknown field by its name, and its operator by the built-in label', () => {
		expect(line([rule(nameField, { field: 'gone', operator: 'contains', value: 'x' })])).toBe(
			'gone contains x',
		)

		expect(line([rule(ageField, { field: 'gone', operator: 'gt', value: 30 })])).toBe('gone > 30')
	})

	it('renders a value-less operator that the field does not offer by its built-in label', () => {
		// The evaluator applies `isEmpty` to any field, so the rule is active.
		expect(line([rule(verifiedField, { operator: 'isEmpty', value: undefined })])).toBe(
			'Verified is Empty',
		)
	})

	it('renders isEmpty on a number, date, or select field by its built-in label', () => {
		// A blank dashboard selection makes an `isEmpty` rule on a field of any type.
		expect(line([rule(ageField, { operator: 'isEmpty', value: null })])).toBe('Age is Empty')

		expect(line([rule(joinedField, { operator: 'isEmpty', value: null })])).toBe('Joined is Empty')

		expect(line([rule(statusField, { operator: 'isNotEmpty', value: null })])).toBe(
			'Status is not Empty',
		)
	})

	it('takes the first built-in label for an operator that more than one set holds', () => {
		// The text set comes first, so `notEquals` reads as it does on a text field.
		expect(line([rule(verifiedField, { operator: 'notEquals', value: 'x' })])).toBe(
			'Verified does not equal x',
		)
	})

	it('renders an operator that the field does not offer by the default label of its type', () => {
		// The custom operators leave out `equals`, but the evaluator applies it.
		const dayField: QueryField = {
			...joinedField,
			operators: [{ value: 'before', label: 'before' }],
		}

		const stateField: QueryField = {
			...statusField,
			operators: [{ value: 'notEquals', label: 'is not' }],
		}

		const day = createGroup('and', [rule(dayField, { operator: 'equals', value: '2026-01-01' })])

		const state = createGroup('and', [rule(stateField, { operator: 'equals', value: 'active' })])

		expect(formatQuerySummary(day, [dayField])).toBe('Joined on 2026-01-01')

		expect(formatQuerySummary(state, [stateField])).toBe('Status is Active')
	})

	it('renders a range on an unknown field as a range', () => {
		expect(line([rule(ageField, { field: 'gone', operator: 'between', value: [10, 20] })])).toBe(
			'gone between 10 and 20',
		)

		expect(line([rule(ageField, { field: 'gone', operator: 'between', value: [10, ''] })])).toBe(
			'gone ≥ 10',
		)
	})

	it('renders between as a range when the field set does not flag it as one', () => {
		const scoreField: QueryField = {
			name: 'score',
			label: 'Score',
			type: 'number',
			operators: [{ value: 'between', label: 'in' }],
		}

		const group = createGroup('and', [rule(scoreField, { operator: 'between', value: [1, 2] })])

		expect(formatQuerySummary(group, [scoreField])).toBe('Score in 1 and 2')
	})

	it('renders a scalar operator as a scalar when the field set flags it as a range', () => {
		// The evaluator reads `gt` as a scalar comparison, whatever the flag says.
		const scoreField: QueryField = {
			name: 'score',
			label: 'Score',
			type: 'number',
			operators: [{ value: 'gt', label: 'more than', range: true }],
		}

		const group = createGroup('and', [rule(scoreField, { operator: 'gt', value: 5 })])

		expect(formatQuerySummary(group, [scoreField])).toBe('Score more than 5')
	})

	it('drops an operator that the field offers but the evaluator does not know', () => {
		const codeField: QueryField = {
			name: 'code',
			label: 'Code',
			type: 'text',
			operators: [{ value: 'matches', label: 'matches' }],
		}

		const group = createGroup('and', [
			rule(nameField, { operator: 'contains', value: 'lee' }),
			rule(codeField, { operator: 'matches', value: '^a', combinator: 'or' }),
		])

		expect(formatQuerySummary(group, [...fields, codeField])).toBe('Name contains lee')
	})
})

describe('summarizeQuery', () => {
	it('returns an empty stream for an inactive query', () => {
		expect(stream([])).toEqual([])
	})

	it('returns one rule token carrying the resolved parts', () => {
		const status = rule(statusField, { operator: 'equals', value: 'active' })

		expect(stream([status])).toEqual<QuerySummaryToken[]>([
			{ kind: 'rule', id: status.id, field: 'Status', operator: 'is', value: 'Active' },
		])
	})

	it('omits the value key for a value-less operator naming no value label', () => {
		const verified = createRule(verifiedField)

		const [token] = stream([verified])

		expect(token).toEqual({ kind: 'rule', id: verified.id, field: 'Verified', operator: 'is true' })
	})

	it('carries a value-less operator’s value label as the token value', () => {
		const [token] = stream([rule(nameField, { operator: 'isEmpty', value: '' })])

		expect(token).toMatchObject({ kind: 'rule', field: 'Name', operator: 'is', value: 'Empty' })
	})

	it('carries the built-in value label when the field does not offer the operator', () => {
		const [token] = stream([rule(ageField, { operator: 'isEmpty', value: null })])

		expect(token).toMatchObject({ kind: 'rule', field: 'Age', operator: 'is', value: 'Empty' })
	})

	it('resolves the combinator to its AND/OR label, and names the node that holds it', () => {
		const age = rule(ageField, { operator: 'gt', value: 30, combinator: 'or' })

		const tokens = stream([rule(nameField, { operator: 'contains', value: 'lee' }), age])

		expect(tokens[1]).toEqual({ kind: 'combinator', id: age.id, combinator: 'or', label: 'OR' })
	})

	it('names the next active node in a combinator token, past an inactive one', () => {
		const age = rule(ageField, { operator: 'gt', value: 30, combinator: 'and' })

		const tokens = stream([
			rule(nameField, { operator: 'contains', value: 'lee' }),
			rule(nameField, { operator: 'contains', value: '', combinator: 'or' }),
			age,
		])

		expect(tokens[1]).toEqual({ kind: 'combinator', id: age.id, combinator: 'and', label: 'AND' })
	})

	it('names the group in each bracket token', () => {
		const group = createGroup('or', [rule(ageField, { operator: 'gt', value: 30 })])

		const tokens = stream([rule(nameField, { operator: 'contains', value: 'lee' }), group])

		expect(tokens.at(2)).toEqual({ kind: 'group-open', id: group.id })

		expect(tokens.at(-1)).toEqual({ kind: 'group-close', id: group.id })
	})

	it('emits combinator and bracket tokens in order for a nested group', () => {
		const tokens = stream([
			rule(nameField, { operator: 'contains', value: 'lee' }),
			createGroup('or', [rule(ageField, { operator: 'gt', value: 30 })]),
		])

		expect(tokens.map((token) => token.kind)).toEqual([
			'rule',
			'combinator',
			'group-open',
			'rule',
			'group-close',
		])
	})
})

describe('a field with a custom value editor', () => {
	const names: Record<string, string> = { c1: 'Acme', c2: 'Globex', c3: 'Initech' }

	const customerField: QueryField = {
		name: 'customer',
		label: 'Customer',
		type: 'select',
		editor: 'customer',
		operators: [...setOperators],
		formatValue: (value) => names[value],
	}

	const summary = (value: unknown, operator = 'in') =>
		formatQuerySummary(
			createGroup('and', [{ ...createRule(customerField), operator, value } as QueryRule]),
			[customerField],
		)

	it('names each member of a set by formatValue, as one list', () => {
		expect(summary(['c1', 'c2', 'c3'])).toBe('Customer is any of Acme, Globex, or Initech')

		expect(summary(['c2'], 'notIn')).toBe('Customer is none of Globex')
	})

	it('shows the value as it is for a member that has no label yet', () => {
		expect(summary(['c1', 'c9'])).toBe('Customer is any of Acme or c9')
	})

	it('names a scalar value by formatValue before the options', () => {
		const field: QueryField = {
			...customerField,
			operators: undefined,
			options: [{ value: 'c1', label: 'Option label' }],
		}

		const group = createGroup('and', [{ ...createRule(field), value: 'c1' }])

		expect(formatQuerySummary(group, [field])).toBe('Customer is Acme')
	})

	it('drops a set rule whose value is not a set', () => {
		expect(summary([])).toBe('')

		expect(summary('c1')).toBe('')
	})

	it('joins the values of a set in the list format of the intl', () => {
		const group = createGroup('and', [
			{ ...createRule(customerField), operator: 'in', value: ['c1', 'c2'] } as QueryRule,
		])

		// ui has no Spanish translation, so the operator is English. The list
		// takes the conjunction of the locale.
		expect(formatQuerySummary(group, [customerField], localeIntl('es'))).toBe(
			'Customer is any of Acme o Globex',
		)
	})
})

describe('formatQuerySummary in a locale', () => {
	it('gives a number value in the number form of the intl', () => {
		const group = createGroup('and', [rule(ageField, { operator: 'gt', value: 2500000.5 })])

		expect(formatQuerySummary(group, fields, localeIntl('es'))).toBe('Age > 2.500.000,5')
	})

	it('keeps an operator of the app as the app wrote it', () => {
		const codeField: QueryField = {
			name: 'code',
			label: 'Code',
			type: 'text',
			operators: [{ value: 'equals', label: 'matches' }],
		}

		const group = createGroup('and', [rule(codeField, { operator: 'equals', value: 'A1' })])

		expect(formatQuerySummary(group, [codeField], localeIntl('es'))).toBe('Code matches A1')
	})
})
