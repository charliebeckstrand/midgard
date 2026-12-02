// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { localeDirection } from '../../providers/locale/locale-direction'

describe('localeDirection', () => {
	it.each(['ar', 'ar-EG', 'he', 'fa-IR', 'ur', 'yi', 'dv', 'pa-Arab'])(
		'reads %s right to left',
		(locale) => {
			expect(localeDirection(locale)).toBe('rtl')
		},
	)

	it.each(['en-US', 'de', 'pa', 'zh-Hant', 'sr-Cyrl'])('reads %s left to right', (locale) => {
		expect(localeDirection(locale)).toBe('ltr')
	})

	it('reads a tag that is not valid left to right', () => {
		expect(localeDirection('not a tag')).toBe('ltr')
	})
})
