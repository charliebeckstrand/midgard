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
	const classes = classNames([highlight.lit, highlight.fill]).flatMap((className) =>
		className.split(' '),
	)

	/** The one class of the lit word that matches `pattern`, less its `dark:` prefix. */
	const only = (pattern: RegExp): string => {
		const found = classes.filter((className) => pattern.test(className))

		expect(found).toHaveLength(1)

		return (found[0] as string).replace(/^dark:/, '').replace(/^before:/, '')
	}

	const fill = {
		light: tinted(only(/^before:bg-/), SURFACE.light),
		dark: tinted(only(/^dark:before:bg-/), SURFACE.dark),
	}

	// The word sets one ink for both modes.
	const ink = only(/^(dark:)?text-[a-z]+-\d+$/)

	it.each(['light', 'dark'] as const)('the ink of the word clears AA on the fill in %s', (mode) => {
		expect(getContrast(ink, fill[mode])).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
	})

	it('the dark fill clears 3:1 against the page', () => {
		expect(contrastRatio(fill.dark, SURFACE.dark)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})
