// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { cn } from '../../core/cn'
import {
	activeCategory,
	categoryLegendId,
	paintFill,
	paintSwatch,
	regionCategoryIndexes,
	resolveCategories,
} from '../../modules/map/engine/map-region/category'
import { rowsByRegion } from '../../modules/map/engine/map-region/data'
import type { MapCategory } from '../../modules/map/engine/types'
import { paletteSlot } from '../../plot/color/palette'
import type { MapSeriesColor } from '../../recipes/kata/map'
import { k } from '../../recipes/kata/map'
import { FIXTURE_ROWS } from '../helpers/map-geography'

/**
 * The paint a category resolved from a given slot. The slot itself is spent
 * building this and kept nowhere, so the paint is where a color assertion
 * reads it back.
 */
const slotPaint = (color: MapSeriesColor) => ({
	kind: 'class',
	fill: k.series[color].fill,
	text: k.series[color].text,
	label: k.series[color].label,
})

describe('a category tone and stripes', () => {
	it('paints a soft category in the soft step of its slot', () => {
		const [meta] = resolveCategories(FIXTURE_ROWS, 'zone', [
			{ value: 'East', color: 'red', tone: 'soft' },
		])

		expect(meta?.paint).toEqual({ kind: 'class', ...k.soft.red })
	})

	it('paints a tinted category in the solid step of its slot at 35% alpha', () => {
		const [meta] = resolveCategories(FIXTURE_ROWS, 'zone', [
			{ value: 'East', color: 'green', tone: 'tint' },
		])

		expect(meta?.paint).toEqual({ kind: 'class', ...k.tint.green })

		// The tint is the solid class with an alpha, so it keeps the hue of the slot in each mode.
		expect(k.tint.green.fill).toEqual(k.series.green.fill.map((fill) => `${fill}/35`))

		expect(k.tint.green.text).toEqual(k.series.green.text.map((text) => `${text}/35`))
	})

	it('takes no stripes in the tint, because two inks at 35% blend in the swatch', () => {
		// @ts-expect-error A striped category takes `solid` or `soft` only.
		const striped: MapCategory = { value: 'East', color: 'blue', stripes: 'red', tone: 'tint' }

		expect(striped.stripes).toBe('red')
	})

	it('keeps the tint of each slot in step with the solid palette', () => {
		for (const slot of Object.keys(k.series) as (keyof typeof k.series)[]) {
			expect(k.tint[slot].fill).toEqual(k.series[slot].fill.map((fill) => `${fill}/35`))
		}
	})

	it('paints a striped category with both slots, in its tone', () => {
		const [solid, soft] = resolveCategories(FIXTURE_ROWS, 'zone', [
			{ value: 'East', color: 'blue', stripes: 'red' },
			{ value: 'West', color: 'blue', stripes: 'red', tone: 'soft' },
		])

		expect(solid?.paint).toEqual({
			kind: 'stripes',
			first: {
				fill: k.series.blue.fill,
				text: k.series.blue.text,
				label: k.series.blue.label,
			},
			second: { fill: k.series.red.fill, text: k.series.red.text, label: k.series.red.label },
		})

		expect(soft?.paint).toMatchObject({ kind: 'stripes', second: { fill: k.soft.red.fill } })
	})

	it('keys the swatch of a striped category to its first color, with the second as stripes', () => {
		const [striped, plain] = resolveCategories(FIXTURE_ROWS, 'zone', [
			{ value: 'East', color: 'blue', stripes: 'red' },
			{ value: 'West', color: 'blue' },
		])

		if (!striped || !plain) throw new Error('expected two categories')

		expect(paintSwatch(striped.paint)).toEqual({
			shape: 'rect',
			className: cn(...k.series.blue.text),
			stripes: cn(...k.series.red.text),
		})

		expect(paintSwatch(plain.paint)).toEqual({
			shape: 'rect',
			className: cn(...k.series.blue.text),
		})

		expect(paintFill(striped.paint)).toBeUndefined()
	})
})

describe('a raw CSS color', () => {
	const resolvePaint = (category: Omit<MapCategory, 'value'>) =>
		resolveCategories(FIXTURE_ROWS, 'zone', [{ value: 'East', ...category } as MapCategory])[0]
			?.paint

	it('paints the region and its swatch in the color', () => {
		const paint = resolvePaint({ color: '#ffcc00' })

		if (!paint) throw new Error('expected a paint')

		expect(paint).toEqual({ kind: 'value', color: '#ffcc00' })

		expect(paintFill(paint)).toBeUndefined()

		expect(paintSwatch(paint)).toEqual({ shape: 'rect', color: '#ffcc00' })
	})

	it('mixes the soft tone with white and the tint with transparent', () => {
		expect(resolvePaint({ color: '#ffcc00', tone: 'soft' })).toEqual({
			kind: 'value',
			color: 'color-mix(in oklab, #ffcc00 45%, white)',
			label: k.soft.blue.label,
		})

		expect(resolvePaint({ color: '#ffcc00', tone: 'tint' })).toEqual({
			kind: 'value',
			color: 'color-mix(in oklab, #ffcc00 35%, transparent)',
			label: k.tint.blue.label,
		})
	})

	it('reads a name of Object.prototype as a color, not as a slot', () => {
		expect(resolvePaint({ color: 'toString' })).toEqual({ kind: 'value', color: 'toString' })
	})

	it('takes no raw color in stripes', () => {
		// @ts-expect-error The stripes are two palette slots.
		const striped: MapCategory = { value: 'East', color: '#ffcc00', stripes: 'red' }

		expect(striped.stripes).toBe('red')
	})
})

describe('paletteSlot', () => {
	it('walks the fixed order and wraps past the eighth slot', () => {
		expect(paletteSlot(0)).toBe('blue')

		expect(paletteSlot(1)).toBe('orange')

		expect(paletteSlot(8)).toBe('blue')
	})
})

describe('resolveCategories', () => {
	it('derives categories from the rows in first-appearance order', () => {
		const rows = [
			{ id: '1', kind: 'b' },
			{ id: '2', kind: 'a' },
			{ id: '3', kind: 'b' },
		]

		const metas = resolveCategories(rows, 'kind')

		expect(metas.map((meta) => meta.value)).toEqual(['b', 'a'])

		expect(metas.map((meta) => meta.paint)).toEqual([slotPaint('blue'), slotPaint('orange')])
	})

	it('lets an explicit list set the order, labels, and colors', () => {
		const metas = resolveCategories(FIXTURE_ROWS, 'zone', [
			{ value: 'West', label: 'Western', color: 'rose' },
			{ value: 'East' },
		])

		expect(metas[0]).toMatchObject({ value: 'West', label: 'Western', paint: slotPaint('rose') })

		// An explicit color still occupies its slot position.
		expect(metas[1]).toMatchObject({ value: 'East', label: 'East', paint: slotPaint('orange') })
	})
})

describe('regionCategoryIndexes', () => {
	const metas = resolveCategories(FIXTURE_ROWS, 'zone')

	const rows = rowsByRegion(FIXTURE_ROWS, 'state')

	it('matches each region to its category by row id', () => {
		expect(regionCategoryIndexes(['A', 'B'], rows, 'zone', metas)).toEqual([0, 1])
	})

	it('leaves unmatched regions null', () => {
		expect(regionCategoryIndexes(['C'], rows, 'zone', metas)).toEqual([null])
	})

	it('leaves a region null when its value names no listed category', () => {
		const limited = resolveCategories(FIXTURE_ROWS, 'zone', [{ value: 'East' }])

		expect(regionCategoryIndexes(['A', 'B'], rows, 'zone', limited)).toEqual([0, null])
	})
})

describe('activeCategory', () => {
	const metas = resolveCategories(FIXTURE_ROWS, 'zone')

	const [east, west] = metas

	if (!east || !west) throw new Error('expected two categories')

	const shown: ReadonlySet<string> = new Set()

	it('gives the category of a matched region while the legend shows it', () => {
		expect(activeCategory(0, metas, shown)).toBe(east)

		expect(activeCategory(1, metas, shown)).toBe(west)
	})

	it('gives nothing for a region that matches no category', () => {
		// A no-data region holds `null`, and an index past the regions reads `undefined`.
		expect(activeCategory(null, metas, shown)).toBeNull()

		expect(activeCategory(undefined, metas, shown)).toBeNull()

		expect(activeCategory(metas.length, metas, shown)).toBeNull()
	})

	it('gives nothing for a category that the legend holds off, and keeps the others', () => {
		const hidden = new Set([categoryLegendId(west.value)])

		expect(activeCategory(1, metas, hidden)).toBeNull()

		expect(activeCategory(0, metas, hidden)).toBe(east)
	})
})
