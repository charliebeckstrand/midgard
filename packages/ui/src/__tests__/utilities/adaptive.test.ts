// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import {
	BREAKPOINT_WIDTHS,
	SIZE_CLASSES,
	adaptive,
	mapResponsive,
	resolveResponsive,
	resolveVariant,
	valueAt,
	withInitial,
} from '../../utilities/responsive'

describe('adaptive', () => {
	it('keys each size class by the breakpoint where it starts', () => {
		expect(adaptive({ compact: 'vertical', medium: 'horizontal' })).toEqual({
			initial: 'vertical',
			[SIZE_CLASSES.medium]: 'horizontal',
		})

		expect(adaptive({ compact: 'col', expanded: 'row' })).toEqual({
			initial: 'col',
			[SIZE_CLASSES.expanded]: 'row',
		})
	})

	it('holds the value of the last smaller size class at each breakpoint', () => {
		const value = adaptive({ compact: 'bottom', medium: 'center', expanded: 'top' })

		expect(valueAt(value, 'initial', 'bottom')).toBe('bottom')

		expect(valueAt(value, 'md', 'bottom')).toBe('center')

		expect(valueAt(value, '2xl', 'bottom')).toBe('top')
	})

	it('keeps a falsy value of a size class', () => {
		expect(adaptive({ compact: 0, medium: false })).toEqual({
			initial: 0,
			[SIZE_CLASSES.medium]: false,
		})
	})
})

describe('BREAKPOINT_WIDTHS', () => {
	// A query of JavaScript and a prefix of CSS must change at the same width.
	it('gives the breakpoint widths of the Tailwind theme', () => {
		const css = readFileSync(
			createRequire(import.meta.url).resolve('tailwindcss/theme.css'),
			'utf8',
		)

		const theme = Object.fromEntries(
			[...css.matchAll(/--breakpoint-([\w-]+):\s*([^;]+);/g)].map(([, name, width]) => [
				name,
				width,
			]),
		)

		expect(theme).toEqual(BREAKPOINT_WIDTHS)
	})
})

describe('valueAt', () => {
	it('holds a falsy value that a breakpoint names', () => {
		expect(valueAt({ initial: 4, md: 0 }, 'xl', 4)).toBe(0)
	})
})

describe('resolveResponsive', () => {
	it('gives no breakpoint to the resolver for the initial entry', () => {
		expect(
			resolveResponsive({ initial: 'a', md: 'b' }, (value, bp) => `${bp ?? 'none'}:${value}`),
		).toEqual(['none:a', 'md:b'])
	})
})

describe('resolveVariant', () => {
	it('joins the prefixed classes of each breakpoint with a space', () => {
		expect(
			resolveVariant({ initial: 'row', md: 'col' }, { row: 'flex-row gap-1', col: 'flex-col' }),
		).toBe('flex-row gap-1 md:flex-col')
	})
})

describe('mapResponsive', () => {
	it('maps a falsy entry of a map', () => {
		expect(mapResponsive({ initial: 0, md: 2 }, (value) => value * 2)).toEqual({
			initial: 0,
			md: 4,
		})
	})
})

describe('withInitial', () => {
	it('names the fallback as `initial` in a map that names none', () => {
		expect(withInitial({ md: 'inline' }, 'drawer')).toEqual({ initial: 'drawer', md: 'inline' })
	})

	it('keeps a bare value and a map that names `initial`', () => {
		const named = { initial: 'inline', md: 'drawer' }

		expect(withInitial(named, 'drawer')).toBe(named)

		expect(withInitial('inline', 'drawer')).toBe('inline')
	})

	it('keeps a falsy value that the map names as `initial`', () => {
		expect(withInitial({ initial: 0, md: 2 }, 4)).toEqual({ initial: 0, md: 2 })
	})
})
