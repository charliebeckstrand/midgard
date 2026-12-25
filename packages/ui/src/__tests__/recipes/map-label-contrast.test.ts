// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { MapSeriesColor } from '../../recipes/kata/map'
import { k } from '../../recipes/kata/map'
import { WCAG_NON_TEXT } from '../../utilities/contrast'
import { SURFACE, getContrast, tinted } from '../helpers/contrast'

/**
 * The text of a region (`regionText`) reads on the soft and the tinted fill of
 * each slot, in both modes. `chart-label-contrast.test.ts` holds the solid
 * slots, whose inks the map takes from the same palette, to the same floor.
 */
const HUES = Object.keys(k.soft) as MapSeriesColor[]

/** The class for one mode. A list of one class holds in both. */
function classAt(classes: readonly string[], mode: 'light' | 'dark'): string {
	const className =
		classes.find((name) => name.startsWith('dark:') === (mode === 'dark')) ?? classes[0]

	if (className === undefined) throw new Error('The slot has no class.')

	return className
}

describe.each(['soft', 'tint'] as const)('k.%s label contrast', (tone) => {
	for (const mode of ['light', 'dark'] as const) {
		it.each(HUES)(`reads on the %s fill in ${mode} mode`, (hue) => {
			const { fill, label } = k[tone][hue]

			// A tint shows the surface through its fill, and a soft fill is opaque.
			const ground = tinted(classAt(fill, mode), SURFACE[mode])

			expect(getContrast(classAt(label, mode), ground)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
		})
	}
})
