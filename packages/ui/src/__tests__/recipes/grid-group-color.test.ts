// @vitest-environment node

import type { ClassValue } from 'clsx'
import clsx from 'clsx'
import { describe, expect, it } from 'vitest'
import { colors, extendedColors } from '../../core/recipe'
import { k as grid } from '../../recipes/kata/grid'
import { k as gridGroup } from '../../recipes/kata/grid-group'

/**
 * The hue of a grid group changes only the color of its classes. The maps are
 * literals, because Tailwind must find each class whole, so a new hue is held
 * to the classes of blue here.
 */
describe('the colors of a grid group', () => {
	const hues = [...colors, ...extendedColors]

	const toHue = (classes: ClassValue, hue: string) => clsx(classes).replaceAll('-blue-', `-${hue}-`)

	it.each(hues)('gives a column group in %s the classes of blue in its hue', (hue) => {
		const { rule, outline } = gridGroup({ color: hue })

		const blue = gridGroup({ color: 'blue' })

		expect(clsx(rule)).toBe(toHue(blue.rule, hue))

		expect(clsx(outline)).toBe(toHue(blue.outline, hue))
	})

	it.each(hues)('gives the rail of a row group in %s the classes of blue in its hue', (hue) => {
		const { rail } = grid.row.group

		expect(clsx(rail[hue])).toBe(toHue(rail.blue, hue))
	})
})
