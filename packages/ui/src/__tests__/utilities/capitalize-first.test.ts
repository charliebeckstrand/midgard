// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { capitalizeFirst } from '../../utilities/capitalize-first'

describe('capitalizeFirst', () => {
	it('uppercases the first letter and keeps the case of the rest', () => {
		expect(capitalizeFirst('item')).toBe('Item')

		expect(capitalizeFirst('aBC')).toBe('ABC')
	})

	it('gives an empty string for an empty string', () => {
		expect(capitalizeFirst('')).toBe('')
	})
})
