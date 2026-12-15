// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isApplePlatform } from '../../utilities/apple-platform'

describe('isApplePlatform', () => {
	it('accepts each Apple platform', () => {
		expect(isApplePlatform('MacIntel')).toBe(true)

		expect(isApplePlatform('iPhone')).toBe(true)

		expect(isApplePlatform('iPad')).toBe(true)

		expect(isApplePlatform('iPod touch')).toBe(true)
	})

	it('rejects another platform', () => {
		expect(isApplePlatform('Win32')).toBe(false)

		expect(isApplePlatform('Linux x86_64')).toBe(false)
	})
})
