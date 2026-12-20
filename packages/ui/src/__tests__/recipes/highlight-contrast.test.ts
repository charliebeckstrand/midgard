// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { k as highlight } from '../../recipes/kata/highlight'
import { WCAG_AA_TEXT, WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import { classNames } from '../helpers/class-stops'
import { SURFACE, getContrast, tinted } from '../helpers/contrast'

/**
 * The lit word of a read-along sets its own ink, so the ink of the word must
 * clear text AA on the fill (WCAG 1.4.3), whatever the tone of the text around
 * it. In dark mode, the fill also clears 3:1 against the page (1.4.11). A light
 * fill on white cannot clear 3:1, so in light mode the hue marks the word.
 */
describe('Highlight lit word', () => {
	const fills = classNames([highlight.lit])
		.flatMap((className) => className.split(' '))
		.filter((className) => /^(dark:)?bg-/.test(className))

	const fill = {
		light: tinted(
			fills.find((className) => !className.startsWith('dark:')) as string,
			SURFACE.light,
		),
		dark: tinted(
			(fills.find((className) => className.startsWith('dark:')) as string).slice(5),
			SURFACE.dark,
		),
	}

	const inks = classNames([highlight.lit])

	it.each(['light', 'dark'] as const)('the ink of the word clears AA on the fill in %s', (mode) => {
		const tones = inks
			.flatMap((className) => className.split(' '))
			.filter((className) => className.startsWith('dark:') === (mode === 'dark'))
			.map((className) => className.replace(/^dark:/, ''))
			.filter((className) => /^text-[a-z]+-\d+$/.test(className))

		expect(tones).not.toEqual([])

		for (const tone of tones)
			expect(getContrast(tone, fill[mode]), tone).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
	})

	it('the dark fill clears 3:1 against the page', () => {
		expect(contrastRatio(fill.dark, SURFACE.dark)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})
