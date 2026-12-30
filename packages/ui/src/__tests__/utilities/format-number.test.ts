// @vitest-environment node
import { fc } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'
import {
	compactTickFormat,
	formatFraction,
	formatInteger,
	fractionFormat,
	percentFormat,
	readoutFormat,
	tickFormat,
} from '../../utilities/format-number'
import { test } from '../helpers/property'

// Assertions assume the en-US default locale, matching the existing Odometer
// corpus; a different runtime locale would change the grouping/decimal glyphs.
describe('formatInteger', () => {
	it('groups thousands', () => {
		expect(formatInteger(1234)).toBe('1,234')

		expect(formatInteger(1000000)).toBe('1,000,000')
	})

	it('formats zero and negatives', () => {
		expect(formatInteger(0)).toBe('0')

		expect(formatInteger(-1234)).toBe('-1,234')
	})

	it('rounds a fraction to a whole number', () => {
		expect(formatInteger(1.4)).toBe('1')

		expect(formatInteger(1234.5)).toBe('1,235')
	})
})

describe('formatFraction', () => {
	it('keeps up to two fraction digits and groups thousands', () => {
		expect(formatFraction(1234.5)).toBe('1,234.5')
	})

	it('rounds to two fraction digits', () => {
		expect(formatFraction(1.2345)).toBe('1.23')

		expect(formatFraction(1.236)).toBe('1.24')
	})

	it('omits trailing fraction digits for whole numbers', () => {
		expect(formatFraction(2)).toBe('2')
	})
})

describe('readoutFormat', () => {
	it('keeps the cents of a large value', () => {
		expect(readoutFormat(undefined)(48213.456)).toBe('48,213.46')

		expect(readoutFormat(undefined)(123456789012)).toBe('123,456,789,012')
	})

	it('keeps the digits of a small or fine value', () => {
		expect(readoutFormat(undefined)(0.0001)).toBe('0.0001')

		expect(readoutFormat(undefined)(1.0842)).toBe('1.0842')
	})

	it('stops at six significant digits past the cents', () => {
		expect(readoutFormat(undefined)(1 / 3)).toBe('0.333333')
	})
})

describe('tickFormat', () => {
	it('writes the digits of a fine step', () => {
		expect([1.0845, 1.085, 1.0855].map(tickFormat(undefined))).toEqual([
			'1.0845',
			'1.085',
			'1.0855',
		])
	})

	it('writes a whole tick with no fraction', () => {
		expect(tickFormat(undefined)(40000)).toBe('40,000')
	})
})

describe('compactTickFormat', () => {
	it('keeps the digits of the step in the unit of the notation', () => {
		expect([1200000, 1250000, 1300000].map(compactTickFormat(undefined))).toEqual([
			'1.2M',
			'1.25M',
			'1.3M',
		])

		expect(compactTickFormat(undefined)(1.0845)).toBe('1.0845')
	})
})

// The tables above hold the documented examples. The properties below read the
// same three functions over a generated domain, so a rounding or grouping break
// shrinks to the smallest number that shows it.
//
// The scale cap is 1e15, which is past any number a chart or a grid formats.
const SCALE = 1e15

/** A finite double in the band the properties read. */
const scaled = () => fc.double({ min: -SCALE, max: SCALE, noNaN: true })

/**
 * A band where the gap between neighboring doubles stays well under the
 * rounding error, so the round trip below measures the rounding alone.
 *
 * Above about 2.2e13 the gap passes 0.005. A value there reads back as the
 * neighboring double rather than itself, and the error is the gap, not the
 * rounding. The cap is 1e12, where the gap is about 0.00012.
 */
const ROUNDED = 1e12

/**
 * The number a formatted string states, read back through the en-US grouping.
 * It is an independent reader, so the properties never compare a format against
 * itself.
 */
function parseFormatted(text: string): number {
	return Number(text.replaceAll(',', '').replace('%', ''))
}

/** The integer part of a formatted number, sign and grouping intact. */
function integerPart(text: string): string {
	return text.split('.')[0] as string
}

/** Digits in groups of three, from an optional sign. */
const GROUPED = /^-?\d{1,3}(?:,\d{3})*$/

describe('formatInteger · properties', () => {
	test.prop([scaled()])('groups the integer part in threes', (value) => {
		expect(integerPart(formatInteger(value))).toMatch(GROUPED)
	})

	test.prop([fc.double({ min: 1e-6, max: SCALE, noNaN: true })])(
		'negates by a leading sign alone',
		(value) => {
			expect(formatInteger(-value)).toBe(`-${formatInteger(value)}`)
		},
	)
})

describe('formatFraction · properties', () => {
	test.prop([scaled()])('groups the integer part in threes', (value) => {
		expect(integerPart(formatFraction(value))).toMatch(GROUPED)
	})

	test.prop([scaled()])('keeps two fraction digits at most', (value) => {
		expect((formatFraction(value).split('.')[1] ?? '').length).toBeLessThanOrEqual(2)
	})

	// Half-expand rounding to two digits moves a value by half of the last digit
	// kept. The format rounds the shortest decimal of the double, which can sit
	// one ulp from the double itself, so the slack grows with the magnitude.
	test.prop([fc.double({ min: -ROUNDED, max: ROUNDED, noNaN: true })])(
		'states the value inside half of the digit it drops',
		(value) => {
			expect(Math.abs(parseFormatted(formatFraction(value)) - value)).toBeLessThanOrEqual(
				0.005 + Math.max(1e-7, Math.abs(value) * Number.EPSILON),
			)
		},
	)

	test.prop([scaled(), scaled()])('holds the order of two values', (a, b) => {
		const [low, high] = a <= b ? [a, b] : [b, a]

		expect(parseFormatted(formatFraction(low))).toBeLessThanOrEqual(
			parseFormatted(formatFraction(high)),
		)
	})
})

describe('percentFormat · properties', () => {
	// A share is a 0..1 fraction, so the band below covers the whole documented
	// domain and the over-100% readings a computed share reaches.
	const share = () => fc.double({ min: -10, max: 10, noNaN: true })

	test.prop([share()])('ends in a percent sign over a grouped number', (value) => {
		const text = percentFormat(undefined)(value)

		expect(text.endsWith('%')).toBe(true)

		expect(integerPart(text.slice(0, -1))).toMatch(GROUPED)
	})

	test.prop([share()])('states the share times a hundred, rounded whole', (value) => {
		expect(
			Math.abs(parseFormatted(percentFormat(undefined)(value)) - value * 100),
		).toBeLessThanOrEqual(0.5000001)
	})

	test.prop([fc.double({ min: 1e-9, max: 0.01, noNaN: true })])(
		'never reads a share that is not zero as 0%',
		(value) => {
			expect(parseFormatted(percentFormat(undefined)(value))).toBeGreaterThan(0)
		},
	)

	it('keeps one significant digit under one percent and whole percents above', () => {
		const percent = percentFormat(undefined)

		expect([0.0001, 0.004, 0.0291, 0.9707].map(percent)).toEqual(['0.01%', '0.4%', '3%', '97%'])
	})
})

describe('with a locale', () => {
	it('writes the numbers of that locale', () => {
		expect(formatInteger(1234, 'de-DE')).toBe('1.234')

		expect(formatFraction(1234.5, 'de-DE')).toBe('1.234,5')

		expect(percentFormat('de-DE')(0.6)).toBe('60\u00a0%')
	})

	it('hands the same formatter back for the same locale', () => {
		expect(fractionFormat('de-DE')).toBe(fractionFormat('de-DE'))

		expect(fractionFormat('de-DE')).not.toBe(fractionFormat(undefined))
	})
})
