// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { invalidAttrs } from '../../utilities/invalid-attrs'

describe('invalidAttrs', () => {
	it('returns the attribute pair when invalid is true', () => {
		expect(invalidAttrs(true)).toEqual({ 'data-invalid': '', 'aria-invalid': true })
	})

	it.each([false, undefined])('returns undefined when invalid is %s', (invalid) => {
		expect(invalidAttrs(invalid)).toBeUndefined()
	})

	it('returns the same INVALID reference on repeated truthy calls', () => {
		expect(invalidAttrs(true)).toBe(invalidAttrs(true))
	})

	it('returns a frozen object', () => {
		expect(Object.isFrozen(invalidAttrs(true))).toBe(true)
	})
})
