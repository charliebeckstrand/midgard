// @vitest-environment node
import { normalizeTheme } from 'shiki/core'
import { bundledThemes } from 'shiki/themes'
import { describe, expect, it } from 'vitest'
import { k } from '../../recipes/kata/code'
import { WCAG_AA_TEXT, WCAG_NON_TEXT, contrastRatio, parseColor } from '../../utilities/contrast'
import { getContrast, tinted } from '../helpers/contrast'

/**
 * The line numbers and the bands of a code block, on the canvas of each theme
 * that Shiki bundles. A canvas does not follow the color mode, so a dark and a
 * light canvas have their own colors.
 */
const LIGHT = 'group-has-[[data-canvas=light]]/code-block:'

/** The class of `slot` that starts with `prefix`, without the variant of the light canvas. */
function readClass(slot: string, prefix: string): string {
	const found = slot.split(' ').find((name) => name.startsWith(prefix))

	if (!found) throw new Error(`expected a class that starts with ${prefix}`)

	return found.replace(LIGHT, '')
}

const { numbers, marks } = k().block

const themes = await Promise.all(
	Object.entries(bundledThemes).map(async ([name, load]) => {
		const { type, bg } = normalizeTheme((await load()).default)

		return { name, variant: type === 'light' ? LIGHT : '', canvas: parseColor(bg.slice(0, 7)) }
	}),
)

describe('the lines of a code block on the canvas of each bundled theme', () => {
	it.each(themes)('keeps the numbers readable, also on a band ($name, WCAG 1.4.3)', (theme) => {
		const { variant, canvas } = theme

		const ink = readClass(numbers, `${variant}text-zinc`)

		const band = tinted(readClass(marks.band, `${variant}bg-blue`), canvas)

		expect(getContrast(ink, canvas)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)

		expect(getContrast(ink, band)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
	})

	it.each(themes)('keeps the bar visible ($name, WCAG 1.4.11)', ({ variant, canvas }) => {
		const bar = readClass(marks.band, `${variant}border-blue`)

		expect(getContrast(bar, canvas)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})

it('keeps the comments of the default theme readable on a band (WCAG 1.4.3)', () => {
	const band = tinted(readClass(marks.band, 'bg-blue'), parseColor('#0d1117'))

	expect(contrastRatio('#8b949e', band)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
})
