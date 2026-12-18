// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	countMeaningful,
	cursorForCount,
	cursorPastSeparators,
	isDecimalDigit,
} from '../../utilities/caret'

// Stand-in for a formatted-input predicate: digits, minus, and the decimal
// separator count; grouping separators don't.
const keep = (char: string) => /[\d.-]/.test(char)

describe('countMeaningful', () => {
	it('counts meaningful characters up to a cursor', () => {
		expect(countMeaningful('1,234.56', 5, keep)).toBe(4) // 1, 2, 3, 4
	})

	it('clamps to the string length', () => {
		expect(countMeaningful('123', 99, keep)).toBe(3)
	})

	it('returns 0 when the cursor is at the start', () => {
		expect(countMeaningful('1,234.56', 0, keep)).toBe(0)
	})

	it('returns 0 for an empty string', () => {
		expect(countMeaningful('', 5, keep)).toBe(0)
	})

	it('returns 0 for a negative cursor', () => {
		expect(countMeaningful('1,234', -1, keep)).toBe(0)
	})

	it('returns 0 when no character is meaningful', () => {
		expect(countMeaningful(',,,', 3, keep)).toBe(0)
	})
})

describe('cursorForCount', () => {
	it('returns 0 when target is 0', () => {
		expect(cursorForCount('1,234.56', 0, keep)).toBe(0)
	})

	it('returns the index after the Nth meaningful character', () => {
		// "1,234.56": 1 -> pos 1; 2 -> pos 3; 3 -> pos 4; 4 -> pos 5; '.' -> pos 6; 5 -> pos 7; 6 -> pos 8
		expect(cursorForCount('1,234.56', 4, keep)).toBe(5)
	})

	it('returns the string length when target exceeds meaningful count', () => {
		expect(cursorForCount('1,234.56', 99, keep)).toBe('1,234.56'.length)
	})

	it('returns 0 for a negative target', () => {
		expect(cursorForCount('1,234', -1, keep)).toBe(0)
	})

	it('returns the string length when no character is meaningful', () => {
		expect(cursorForCount(',,,', 1, keep)).toBe(3)
	})
})

describe('cursorPastSeparators', () => {
	it('gives the offset after the run of separators at the start offset', () => {
		expect(cursorPastSeparators('(555) 123', 4, isDecimalDigit)).toBe(6)
	})

	it('stays at the start offset before a kept character', () => {
		expect(cursorPastSeparators('(555) 123', 6, isDecimalDigit)).toBe(6)
	})

	it('reaches the end of the text past a trailing run', () => {
		expect(cursorPastSeparators('123-', 3, isDecimalDigit)).toBe(4)
	})
})

describe('a position-aware keep', () => {
	// A format that keeps a sign only at the start: a sign at index 0 counts,
	// and a sign at a different index does not.
	const leadingSign = (char: string, index: number) =>
		/\d/.test(char) || (char === '-' && index === 0)

	it.each([
		[
			'countMeaningful',
			(keep: Parameters<typeof countMeaningful>[2]) => countMeaningful('ab', 2, keep),
		],
		[
			'cursorForCount',
			(keep: Parameters<typeof cursorForCount>[2]) => cursorForCount('ab', 2, keep),
		],
	])('%s gives keep each character, its index, and the text', (_name, run) => {
		const calls: [string, number, string][] = []

		run((char, index, text) => {
			calls.push([char, index, text])

			return true
		})

		expect(calls).toEqual([
			['a', 0, 'ab'],
			['b', 1, 'ab'],
		])
	})

	it('counts a sign at index 0 and not a sign after it', () => {
		expect(countMeaningful('-1-2', 4, leadingSign)).toBe(3) // -, 1, 2
	})

	it('puts the caret after a sign at index 0', () => {
		expect(cursorForCount('-1', 1, leadingSign)).toBe(1)
	})
})

describe('isDecimalDigit', () => {
	it.each([
		['an ASCII digit', '7'],
		['an Arabic-Indic digit', '٧'],
		['a Devanagari digit', '७'],
		['a fullwidth digit', '７'],
	])('counts %s', (_name, char) => {
		expect(isDecimalDigit(char)).toBe(true)
	})

	it.each([
		['a letter', 'x'],
		['a separator', '/'],
		['a space', ' '],
		['a numeral that is not a decimal digit', 'Ⅶ'],
	])('does not count %s', (_name, char) => {
		expect(isDecimalDigit(char)).toBe(false)
	})

	it('puts the caret after a digit that the mask changes to ASCII', () => {
		// A card mask changes "٤١٢٣٤" to "4123 4", and adds a space.
		const count = countMeaningful('٤١٢٣٤', 5, isDecimalDigit)

		expect(cursorForCount('4123 4', count, isDecimalDigit)).toBe(6)
	})
})
