// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { MapCategory } from '../../modules/map'
import type { MapReadoutPaint } from '../../modules/map/engine/map-region/category'
import { resolveCategories } from '../../modules/map/engine/map-region/category'
import { emphasisOutline, resolveRegionPaints } from '../../modules/map/engine/map-region/paint'
import { k } from '../../recipes/kata/map'
import { WCAG_NON_TEXT, parseColor } from '../../utilities/contrast'
import { getContrast } from '../helpers/contrast'

describe('emphasisOutline', () => {
	it('gives a light fill the dark outline and a dark fill the white one, in both modes', () => {
		expect(emphasisOutline('#fffbeb')).toBe('stroke-zinc-900')

		expect(emphasisOutline('rgb(245 197 66)')).toBe('stroke-zinc-900')

		expect(emphasisOutline('#451a03')).toBe('stroke-white')

		expect(emphasisOutline('oklch(0.3 0.1 50)')).toBe('stroke-white')
	})

	it('gives a class fill the selection ink of the mode', () => {
		expect(emphasisOutline(undefined)).toBe('stroke-zinc-900 dark:stroke-white')
	})

	it('gives a light-dark color the outline that contrasts with its step in each mode', () => {
		expect(emphasisOutline('light-dark(#30306c, #ffcc00)')).toBe(
			'stroke-white dark:stroke-zinc-900',
		)

		expect(emphasisOutline('light-dark(rgb(255, 204, 0), oklch(0.3 0.1 50))')).toBe(
			'stroke-zinc-900 dark:stroke-white',
		)
	})

	it('gives a stop it cannot measure the selection ink of the mode', () => {
		// A stop passes through verbatim, so a CSS color name reaches the outline.
		expect(emphasisOutline('steelblue')).toBe('stroke-zinc-900 dark:stroke-white')
	})
})

describe('the ink of a text on a region', () => {
	/** The classes of the text on a region with a paint. */
	const inkOn = (paint: MapReadoutPaint, hidden: ReadonlySet<string> = new Set()) =>
		resolveRegionPaints([{ value: 'a', label: 'A', paint }], 'map', hidden, false, false)
			.byCategory[0]?.label

	/** The paint of a category, as the map resolves it. */
	const paintWith = (options: Partial<MapCategory>) => {
		const [meta] = resolveCategories([], 'zone' as never, [
			{ value: 'a', color: 'blue', ...options } as MapCategory,
		])

		if (meta === undefined) throw new Error('The category has no paint.')

		return meta.paint
	}

	it('takes the pole that contrasts with the color of a bin', () => {
		expect(inkOn({ kind: 'value', color: '#fffbeb' })).toBe('fill-zinc-900')

		expect(inkOn({ kind: 'value', color: '#451a03' })).toBe('fill-white')
	})

	it('clears the non-text 3:1 floor on a bin of any lightness', () => {
		for (let level = 0; level <= 255; level++) {
			const color = `rgb(${level} ${level} ${level})`

			const ink = inkOn({ kind: 'value', color })

			expect(getContrast(ink ?? '', parseColor(color))).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
		}
	})

	it('takes the pole of each mode on a light-dark color', () => {
		expect(inkOn(paintWith({ color: 'light-dark(#30306c, #ffcc00)' }))).toBe(
			'fill-white dark:fill-zinc-900',
		)
	})

	it('takes the label of the tone on a soft raw color', () => {
		expect(inkOn(paintWith({ color: '#30306c', tone: 'soft' }))).toBe(k.soft.blue.label.join(' '))
	})

	it('takes the ink of the surface on a color that it cannot measure', () => {
		expect(inkOn({ kind: 'value', color: 'steelblue' })).toBe(k.region.label.ground.join(' '))
	})

	it('follows the slot and the tone of a category, and the first color of its stripes', () => {
		const solid = k.series.blue.label.join(' ')

		expect(inkOn(paintWith({}))).toBe(solid)

		// The label of `zinc` differs from the label of `blue`.
		expect(k.series.zinc.label.join(' ')).not.toBe(solid)

		expect(inkOn(paintWith({ stripes: 'zinc' }))).toBe(solid)

		expect(inkOn(paintWith({ tone: 'soft' }))).toBe(k.soft.blue.label.join(' '))

		expect(inkOn(paintWith({ tone: 'tint' }))).toBe(k.tint.blue.label.join(' '))
	})

	it('takes the ink of the surface on a category that the legend toggled off', () => {
		expect(inkOn(paintWith({}), new Set(['category:a']))).toBe(k.region.label.ground.join(' '))
	})
})
