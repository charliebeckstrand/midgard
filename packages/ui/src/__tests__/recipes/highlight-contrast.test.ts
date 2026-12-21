// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { k as highlight } from '../../recipes/kata/highlight'
import type { Srgb } from '../../utilities/contrast'
import { WCAG_AA_TEXT, WCAG_NON_TEXT, contrastRatio, parseColor } from '../../utilities/contrast'
import { SURFACE, getContrast, tinted } from '../helpers/contrast'

/**
 * The lit word of a read-along holds a mark under its text. The outline sets
 * the ink of the word, so the ink must clear text AA on the fill of the mark
 * (WCAG 1.4.3), whatever the tone of the text around it. The underline keeps
 * the ink of the text, so its bar alone marks the word, and the bar clears
 * 3:1 against the page (1.4.11). The aurora color turns its hue, so each hue
 * of the turn must hold the same ratios.
 */

const MODES = ['light', 'dark'] as const

type Mode = (typeof MODES)[number]

/** The one class of `classes` that matches `pattern`, less its `dark:` prefix. */
function only(classes: string, pattern: RegExp): string {
	const found = classes.split(' ').filter((className) => pattern.test(className))

	expect(found).toHaveLength(1)

	return (found[0] as string).replace(/^dark:/, '')
}

/** The classes of the lit word with the outline, whose ink is on the fill. */
const word = highlight({ variant: 'outline', lit: true }).base

const ink = {
	light: only(word, /^text-/),
	dark: only(word, /^dark:text-/),
}

const solid = ['blue', 'violet', 'emerald'] as const

/** `color` at `alpha` over `base`, blended in sRGB as the browser does. */
function over(color: Srgb, alpha: number, base: Srgb): Srgb {
	return [0, 1, 2].map(
		(channel) => alpha * (color[channel] ?? 0) + (1 - alpha) * (base[channel] ?? 0),
	) as unknown as Srgb
}

/** The aurora colors of the kata at `hue`: the lightness, the chroma, and the alpha of the fill. */
const AURORA = {
	fill: { light: [0.62, 0.2, 0.16], dark: [0.62, 0.2, 0.3] },
	bar: { light: [0.48, 0.18], dark: [0.7, 0.16] },
} as const

const aurora = (lightness: number, chroma: number, hue: number) =>
	parseColor(`oklch(${lightness} ${chroma} ${hue}deg)`)

const HUES = Array.from({ length: 360 }, (_, hue) => hue)

describe('Highlight outline', () => {
	describe.each(solid)('%s', (color) => {
		const classes = highlight({ variant: 'outline', color }).mark

		it.each(MODES)('the ink of the word clears AA on the fill in %s', (mode: Mode) => {
			const fill = tinted(only(classes, mode === 'light' ? /^bg-/ : /^dark:bg-/), SURFACE[mode])

			expect(getContrast(ink[mode], fill)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
		})
	})

	it.each(MODES)('the ink of the word clears AA on each aurora fill in %s', (mode: Mode) => {
		const [lightness, chroma, alpha] = AURORA.fill[mode]

		const lowest = Math.min(
			...HUES.map((hue) =>
				getContrast(ink[mode], over(aurora(lightness, chroma, hue), alpha, SURFACE[mode])),
			),
		)

		expect(lowest).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
	})
})

describe('Highlight word under a mouse', () => {
	/** `className` with half of the alpha of its color. A color with no alpha has all of it. */
	const mute = (className: string): string => {
		const alpha = /(\/)([\d.]+)(\)?\]?)$/

		if (!/(?:^|:)(?:bg|outline)-(?:\[|[a-z]+-\d)/.test(className)) return className

		if (alpha.test(className)) {
			return className.replace(
				alpha,
				(_, slash, value, end) => `${slash}${Number(value) / 2}${end}`,
			)
		}

		return className.endsWith(')]') ? className.replace(/\)\]$/, '/0.5)]') : `${className}/50`
	}

	describe.each(['outline', 'underline'] as const)('%s', (variant) => {
		it.each([...solid, 'aurora'] as const)('shows the mark in %s at half its alpha', (color) => {
			const { mark, cue } = highlight({ variant, color })

			// The `Mark` component gives these classes to the mark.
			const place = ['pointer-events-none', 'absolute', 'inset-0']

			expect(cue.split(' ').toSorted()).toEqual([...place, ...mark.split(' ').map(mute)].toSorted())
		})
	})

	it('sets the ink of the lit word with the outline', () => {
		const classes = highlight({ lit: false, variant: 'outline' }).base.split(' ')

		expect(classes).toContain(`hover:${ink.light}`)

		expect(classes).toContain(`dark:hover:${ink.dark}`)
	})
})

describe('Highlight underline', () => {
	describe.each(solid)('%s', (color) => {
		const classes = highlight({ variant: 'underline', color }).mark

		it.each(MODES)('the bar clears 3:1 against the page in %s', (mode: Mode) => {
			const bar = only(classes, mode === 'light' ? /^bg-/ : /^dark:bg-/)

			expect(getContrast(bar, SURFACE[mode])).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
		})
	})

	it.each(MODES)('each aurora bar clears 3:1 against the page in %s', (mode: Mode) => {
		const [lightness, chroma] = AURORA.bar[mode]

		const lowest = Math.min(
			...HUES.map((hue) => contrastRatio(aurora(lightness, chroma, hue), SURFACE[mode])),
		)

		expect(lowest).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})

	it('holds the numbers of the aurora classes', () => {
		const { mark: fill } = highlight({ variant: 'outline', color: 'aurora' })

		const { mark: bar } = highlight({ variant: 'underline', color: 'aurora' })

		expect(fill).toContain('oklch(0.62_0.2_var(--focus-hue)/0.16)')

		expect(fill).toContain('oklch(0.62_0.2_var(--focus-hue)/0.3)')

		expect(bar).toContain('oklch(0.48_0.18_var(--focus-hue))')

		expect(bar).toContain('oklch(0.7_0.16_var(--focus-hue))')
	})
})
