// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { MapSeriesColor } from '../../recipes/kata/map'
import { k } from '../../recipes/kata/map'
import { WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import { themeColor } from '../helpers/contrast'

/**
 * The text of a region (`regionText`) reads on the soft fill of each slot, in
 * both modes. `chart-label-contrast.test.ts` holds the solid slots, whose inks
 * the map takes from the same palette, to the same floor.
 */
const HUES = Object.keys(k.soft) as MapSeriesColor[]

/** The color of the class for one mode. A list of one class holds in both. */
function colorAt(classes: readonly string[], dark: boolean): string {
	const className = classes.find((name) => name.startsWith('dark:') === dark) ?? classes[0]

	if (className === undefined) throw new Error('The slot has no class.')

	const token = className.replace(/^dark:/, '').replace(/^fill-/, '')

	return token === 'white' ? token : themeColor(token)
}

describe('k.soft label contrast', () => {
	for (const mode of ['light', 'dark']) {
		it.each(HUES)(`reads on the soft %s fill in ${mode} mode`, (hue) => {
			const { fill, label } = k.soft[hue]

			const dark = mode === 'dark'

			expect(contrastRatio(colorAt(label, dark), colorAt(fill, dark))).toBeGreaterThanOrEqual(
				WCAG_NON_TEXT,
			)
		})
	}
})
