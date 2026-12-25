// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { k } from '../../recipes/kata/code'
import { WCAG_AA_TEXT, WCAG_NON_TEXT, contrastRatio, parseColor } from '../../utilities/contrast'
import { getContrast, tinted } from '../helpers/contrast'

/**
 * The line numbers and the bands of a code block, on the canvas of the default
 * theme and on a white canvas. A canvas does not follow the color mode, so each
 * canvas has its own colors.
 */
const LIGHT = 'group-has-[[data-canvas=light]]/code-block:'

/** The class of `slot` that starts with `prefix`, without the variant of the light canvas. */
function readClass(slot: string, prefix: string): string {
	const found = slot.split(' ').find((name) => name.startsWith(prefix))

	if (!found) throw new Error(`expected a class that starts with ${prefix}`)

	return found.replace(LIGHT, '')
}

const { numbers, marks } = k().block

describe.each([
	['dark', '#0d1117', ''],
	['light', '#ffffff', LIGHT],
])('the lines of a code block on a %s canvas', (_type, color, variant) => {
	const canvas = parseColor(color)

	const band = tinted(readClass(marks.band, `${variant}bg-blue`), canvas)

	it('keeps the numbers readable on the canvas and on a band (WCAG 1.4.3)', () => {
		const ink = readClass(numbers, `${variant}text-zinc`)

		expect(getContrast(ink, canvas)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)

		expect(getContrast(ink, band)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
	})

	it('keeps the bar visible on the canvas (WCAG 1.4.11)', () => {
		const bar = readClass(marks.band, 'border-blue')

		expect(getContrast(bar, canvas)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})

it('keeps the comments of the default theme readable on a band (WCAG 1.4.3)', () => {
	const band = tinted(readClass(k().block.marks.band, 'bg-blue'), parseColor('#0d1117'))

	expect(contrastRatio('#8b949e', band)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
})
