// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { formatLiteral, formatValue } from '../kit/names.ts'

describe('formatValue', () => {
	it('gives the name of a size, and the words of another value', () => {
		expect(formatValue('xs')).toBe('Extra small')

		expect(formatValue('bottom-start')).toBe('Bottom start')
	})

	// `constructor` is a key of each object by inheritance, and not a size.
	it('gives the words of a value that has the name of an inherited key', () => {
		expect(formatValue('constructor')).toBe('Constructor')
	})
})

describe('formatLiteral', () => {
	it('puts a string in single quotes, and a string with a character to escape in double quotes', () => {
		expect(formatLiteral('md')).toBe("'md'")

		expect(formatLiteral("It's")).toBe('"It\'s"')

		expect(formatLiteral('a\\b')).toBe('"a\\\\b"')
	})
})
