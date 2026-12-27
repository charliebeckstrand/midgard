// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { finiteOrUndefined, parseNumberText, parseNumeric } from '../../utilities/parse-numeric'

describe('parseNumeric', () => {
	it('parses plain numbers, comma grouping, currency, percent, and accounting negatives', () => {
		expect(parseNumeric(42)).toBe(42)

		expect(parseNumeric('1,234')).toBe(1234)

		expect(parseNumeric('$1,234.56')).toBe(1234.56)

		expect(parseNumeric('€90')).toBe(90)

		expect(parseNumeric('£90')).toBe(90)

		expect(parseNumeric('+5')).toBe(5)

		expect(parseNumeric('1_000')).toBe(1000)

		expect(parseNumeric('45%')).toBe(45)

		expect(parseNumeric('(1,234)')).toBe(-1234)

		expect(parseNumeric('-$50')).toBe(-50)

		// A leading decimal point and surrounding whitespace still read as numbers:
		// the shape test runs after the trim and admits a `.`-led value.
		expect(parseNumeric('.5')).toBe(0.5)

		expect(parseNumeric('  42  ')).toBe(42)
	})

	it('returns null for ambiguous or non-numeric values (kept as text)', () => {
		// Letters are never stripped: a trailing number does not make it a number.
		expect(parseNumeric('Item 10')).toBeNull()

		expect(parseNumeric('USD 90')).toBeNull()

		expect(parseNumeric('2024-01-05')).toBeNull()

		expect(parseNumeric('555-1234')).toBeNull()

		// A paren on one side only is not an accounting negative.
		expect(parseNumeric('(1,234')).toBeNull()

		expect(parseNumeric('1,234)')).toBeNull()

		expect(parseNumeric('abc')).toBeNull()

		// A value not starting like a number is fast-rejected (a text column's case).
		expect(parseNumeric('LAX')).toBeNull()

		expect(parseNumeric('N/A')).toBeNull()

		expect(parseNumeric('')).toBeNull()

		expect(parseNumeric(null)).toBeNull()

		expect(parseNumeric(Number.NaN)).toBeNull()
	})

	it.each([
		['1,234,567', 1_234_567],
		['1 234 567', 1_234_567],
		['1\u00a0234', 1234],
		['1\u202f234', 1234],
		['1_000_000', 1_000_000],
		['1,23,456', 123_456],
		['12,34,567.5', 1_234_567.5],
		['₹1,23,456.50', 123_456.5],
		['-1,234.50', -1234.5],
		['$-1,234', -1234],
		['- $ 1,234', -1234],
		['1,234 €', 1234],
		['( $1,234.50 )', -1234.5],
		['45 %', 45],
		['1,234%', 1234],
		['0042', 42],
		['1,234.', 1234],
	])('reads the digit groups and the symbols of %j as %j', (text, number) => {
		expect(parseNumeric(text)).toBe(number)
	})

	it.each([
		['a list', '1,2,3'],
		['a list of two', '1,5'],
		['a list with spaces', '1, 2, 3'],
		['a list of long items', '1, 234, 567'],
		['a list that starts with 0', '0,100,200'],
		['a trailing separator', '1,234,'],
		['a phone number', '555 1234'],
		['two lines', '100\n200'],
		['two fields with a tab', '1\t234'],
		['a wide first group', '1234,567'],
		['a wide last group', '1,2345'],
		['two kinds of separator', '1,234 567'],
		['Indian groups with spaces', '1 23 456'],
		['Indian groups with a wide first group', '123,45,678'],
		['Indian groups that end in two digits', '1,23,45'],
		['groups in the fraction', '1.234,567'],
		['a decimal comma', '1.234,56'],
		['a symbol between digits', '5$3'],
		['a percent before the digits', '%45'],
	])('returns null for %s', (_, text) => {
		expect(parseNumeric(text)).toBeNull()
	})

	it('returns null for a numeric string too large to hold exactly, and keeps the number', () => {
		const max = Number.MAX_SAFE_INTEGER

		expect(parseNumeric(String(max))).toBe(max)

		expect(parseNumeric(`-${max}`)).toBe(-max)

		expect(parseNumeric('9007199254740992')).toBeNull()

		expect(parseNumeric('-9007199254740992')).toBeNull()

		expect(parseNumeric('(9,007,199,254,740,993)')).toBeNull()

		expect(parseNumeric('9'.repeat(400))).toBeNull()

		expect(parseNumeric(2 ** 60)).toBe(2 ** 60)
	})

	it('returns null for a blank, a boolean, and a non-finite number, never a 0', () => {
		// A bare Number() reads '', null, false, and [] as a finite 0, which buckets
		// a no-value cell as a real zero.
		for (const blank of ['', '   ', null, undefined, false, true, [], {}]) {
			expect(parseNumeric(blank)).toBeNull()
		}

		expect(parseNumeric(Number.POSITIVE_INFINITY)).toBeNull()
	})
})

describe('parseNumberText', () => {
	it.each([2 ** 60, -(2 ** 60), 1e21, 1e-7, 1234.5, 0])('reads back the text of %d', (number) => {
		expect(parseNumberText(String(number))).toBe(number)
	})

	it.each(['Infinity', 'NaN', '90071992547409931', '1,5', ''])('gives null for %j', (text) => {
		expect(parseNumberText(text)).toBeNull()
	})
})

describe('finiteOrUndefined', () => {
	it.each([0, -1.5, 42])('keeps the finite number %d', (value) => {
		expect(finiteOrUndefined(value)).toBe(value)
	})

	it.each([undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
		'reads %s as no value',
		(value) => {
			expect(finiteOrUndefined(value)).toBeUndefined()
		},
	)
})
