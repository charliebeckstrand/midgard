// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { isScrollOverflow } from '../../utilities/scroll-overflow'

describe('isScrollOverflow', () => {
	it('accepts each value that lets the user scroll', () => {
		expect(isScrollOverflow('auto')).toBe(true)

		expect(isScrollOverflow('scroll')).toBe(true)

		expect(isScrollOverflow('overlay')).toBe(true)
	})

	it('rejects each value that stops a scroll, and a value that only starts with auto', () => {
		expect(isScrollOverflow('hidden')).toBe(false)

		expect(isScrollOverflow('clip')).toBe(false)

		expect(isScrollOverflow('visible')).toBe(false)

		expect(isScrollOverflow('auto hidden')).toBe(false)
	})
})
