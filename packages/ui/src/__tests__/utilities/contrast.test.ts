// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ColorInput } from '../../utilities/contrast'
import { contrastRatio, parseColor, readableInk, relativeLuminance } from '../../utilities/contrast'

describe('parseColor', () => {
	it('reads the white / black keywords', () => {
		expect(parseColor('white')).toEqual([1, 1, 1])

		expect(parseColor('black')).toEqual([0, 0, 0])
	})

	it('reads 3- and 6-digit hex, ignoring case and whitespace', () => {
		expect(parseColor('#fff')).toEqual([1, 1, 1])

		expect(parseColor('  #FFFFFF ')).toEqual([1, 1, 1])

		expect(parseColor('#f00')).toEqual([1, 0, 0])
	})

	it('drops the hex alpha channel', () => {
		expect(parseColor('#ff000080')).toEqual(parseColor('#ff0000'))

		expect(parseColor('#f008')).toEqual(parseColor('#f00'))
	})

	it('reads rgb() with 0–255 or percentage channels, comma- or space-separated', () => {
		expect(parseColor('rgb(255, 0, 0)')).toEqual([1, 0, 0])

		expect(parseColor('rgb(255 0 0)')).toEqual([1, 0, 0])

		expect(parseColor('rgb(100% 0% 0%)')).toEqual([1, 0, 0])
	})

	it('drops the rgb() alpha channel', () => {
		expect(parseColor('rgba(255 0 0 / 0.5)')).toEqual(parseColor('rgb(255 0 0)'))
	})

	it('reads oklch() lightness as a fraction or a percentage', () => {
		const black: ColorInput = 'oklch(0% 0 0)'
		const white: ColorInput = 'oklch(1 0 0)'

		expect(relativeLuminance(black)).toBeCloseTo(0, 5)

		expect(relativeLuminance(white)).toBeCloseTo(1, 5)
	})

	it('reads an oklch() hue with or without a deg unit', () => {
		expect(parseColor('oklch(0.6 0.1 200deg)')).toEqual(parseColor('oklch(0.6 0.1 200)'))
	})

	it('clamps an Srgb triple into range and passes it through', () => {
		expect(parseColor([0.5, 0.25, 0.75])).toEqual([0.5, 0.25, 0.75])

		expect(parseColor([2, -1, 0.5])).toEqual([1, 0, 0.5])
	})

	it('throws on an unparseable string', () => {
		expect(() => parseColor('not-a-color')).toThrow(/unparseable/)
	})
})

describe('relativeLuminance', () => {
	it('is 1 for white and 0 for black', () => {
		expect(relativeLuminance('white')).toBeCloseTo(1, 5)

		expect(relativeLuminance('black')).toBeCloseTo(0, 5)
	})
})

describe('contrastRatio', () => {
	it('is 21:1 for black on white', () => {
		expect(contrastRatio('white', 'black')).toBeCloseTo(21, 5)
	})

	it('is 1:1 for a color against itself', () => {
		expect(contrastRatio('#336699', '#336699')).toBeCloseTo(1, 5)
	})

	it('is order-independent', () => {
		expect(contrastRatio('white', '#767676')).toBeCloseTo(contrastRatio('#767676', 'white'), 10)
	})

	it('reproduces the WebAIM reference ratio for #777 on white', () => {
		// #777777 on #ffffff is the canonical ~4.48:1 example.
		expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
	})
})

describe('readableInk', () => {
	it('returns the leading candidate when it clears the floor', () => {
		// On near-black, white leads the list and clears (18.9:1), so it wins outright.
		expect(readableInk('#111111', ['white', 'black'])).toBe('white')
	})

	it('skips a candidate that fails and takes the next that clears', () => {
		// On mid-gray white fails (3.95:1) but black clears (5.32:1); white-first, black wins.
		expect(readableInk('#808080', ['white', 'black'])).toBe('black')
	})

	it('falls back to the highest-contrast candidate when none clears', () => {
		// No candidate clears 7:1 on mid-gray; black (5.32:1) is the fallback. Black
		// sits between the others, so a fallback to the first or the last fails here.
		expect(readableInk('#808080', ['white', 'black', '#a0a0a0'], 7)).toBe('black')

		// Of two candidates with the same contrast, the first wins.
		expect(readableInk('#808080', ['black', '#000000'], 7)).toBe('black')
	})

	it('respects the floor it is given', () => {
		// At 3:1 white already clears on the same gray, so it stays first. The
		// default 4.5 fails it and flips to black, as the case above shows.
		expect(readableInk('#808080', ['white', 'black'], 3)).toBe('white')

		// A candidate that meets the floor exactly clears it.
		expect(readableInk('white', ['#777777', 'black'], contrastRatio('#777777', 'white'))).toBe(
			'#777777',
		)
	})

	it('throws on an empty candidate list', () => {
		expect(() => readableInk('white', [])).toThrow(/at least one/)
	})
})
