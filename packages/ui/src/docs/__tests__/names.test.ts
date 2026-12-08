// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { formatValue } from '../kit/names.ts'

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
