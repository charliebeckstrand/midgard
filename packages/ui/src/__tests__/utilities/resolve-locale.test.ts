// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { resolveLocale } from '../../utilities/resolve-locale'

describe('resolveLocale', () => {
	it('gives an explicit tag as it is', () => {
		expect(resolveLocale('en-US')).toBe('en-US')
	})

	it('gives the locale of the runtime for no tag', () => {
		expect(resolveLocale()).toBe(new Intl.DateTimeFormat().resolvedOptions().locale)
	})
})
