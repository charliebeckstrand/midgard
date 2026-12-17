// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { toAsciiDigits } from '../../utilities/to-ascii-digits'

// The decimal digits of other scripts, each by the code point of its zero.
const scripts: [string, number][] = [
	['Arabic-Indic', 0x0660],
	['Extended Arabic-Indic', 0x06f0],
	['Devanagari', 0x0966],
	['fullwidth', 0xff10],
]

describe('toAsciiDigits', () => {
	it.each(scripts)('changes each %s digit to its ASCII digit', (_name, zero) => {
		const digits = Array.from({ length: 10 }, (_, value) => String.fromCodePoint(zero + value))

		expect(toAsciiDigits(digits.join(''))).toBe('0123456789')
	})

	it('keeps ASCII digits, letters, and separators', () => {
		expect(toAsciiDigits('a1-2/3.4')).toBe('a1-2/3.4')
	})

	it('keeps a digit outside the Basic Multilingual Plane', () => {
		expect(toAsciiDigits('1\u{1d7f7}2')).toBe('1\u{1d7f7}2')
	})

	it('keeps the length of the text', () => {
		const text = '٤x４/٢'

		expect(toAsciiDigits(text)).toHaveLength(text.length)
	})
})
