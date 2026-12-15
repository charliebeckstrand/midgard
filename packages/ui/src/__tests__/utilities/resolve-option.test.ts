// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { resolveOption } from '../../utilities/resolve-option'

type ClearableOptions = { label?: string | null; tooltip?: boolean }

const DEFAULTS = { label: 'Clear' }

/** A `clearable` prop of a control, read with the defaults. */
function clearable(value: boolean | ClearableOptions | null | undefined) {
	return resolveOption(value, DEFAULTS)
}

describe('resolveOption', () => {
	it('returns null when the feature is off', () => {
		expect(clearable(false)).toBeNull()

		expect(clearable(undefined)).toBeNull()

		expect(clearable(null)).toBeNull()
	})

	it('returns the defaults object for true', () => {
		expect(clearable(true)).toBe(DEFAULTS)
	})

	it('merges an object over the defaults', () => {
		expect(clearable({ tooltip: true })).toEqual({
			label: 'Clear',
			tooltip: true,
		})

		expect(clearable({ label: 'Reset' })).toEqual({
			label: 'Reset',
		})
	})

	it('turns the feature on for an empty object', () => {
		expect(clearable({})).toEqual(DEFAULTS)
	})

	it('keeps the default for a key with the value undefined', () => {
		expect(clearable({ label: undefined })).toEqual(DEFAULTS)
	})

	it('keeps a falsy option that is not undefined', () => {
		expect(clearable({ label: '' })).toEqual({ label: '' })

		expect(clearable({ label: null })).toEqual({ label: null })
	})

	it('does not change the defaults', () => {
		clearable({ label: 'Reset' })

		expect(DEFAULTS).toEqual({ label: 'Clear' })
	})
})
