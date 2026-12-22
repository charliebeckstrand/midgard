// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { k as loading } from '../../recipes/kata/loading'
import { WCAG_AA_TEXT, WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import { SURFACE } from '../helpers/contrast'

/**
 * The `aurora` color of a Loading turns its hue, so each hue of the turn must
 * clear 3:1 against the page (WCAG 1.4.11). The dark color holds more, 4.5:1,
 * as the dark color of the `aurora` focus ring does (`focus-hues.test.ts`), so
 * the light color in dark mode fails. `contrast.test.ts` measures the other
 * colors, which are the `zu.marker` shades.
 */

const HUES = Array.from({ length: 360 }, (_, hue) => hue)

/** The lightness and the chroma of the text color that `prefix` starts, such as `dark:`. */
function aurora(prefix: string): string {
	const start = `${prefix}text-[oklch(`

	const found = loading({ color: 'aurora' })
		.base.split(' ')
		.filter((className) => className.startsWith(start))

	expect(found).toHaveLength(1)

	return (found[0] as string)
		.slice(start.length)
		.replace('_var(--focus-hue))]', '')
		.replace('_', ' ')
}

describe('Loading aurora', () => {
	it.each([
		['light', '', WCAG_NON_TEXT],
		['dark', 'dark:', WCAG_AA_TEXT],
	] as const)('clears its floor against the page at each hue in %s', (mode, prefix, floor) => {
		const color = aurora(prefix)

		const lowest = Math.min(
			...HUES.map((hue) => contrastRatio(`oklch(${color} ${hue})`, SURFACE[mode])),
		)

		expect(lowest).toBeGreaterThanOrEqual(floor)
	})
})
