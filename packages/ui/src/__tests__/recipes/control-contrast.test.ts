// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

import { colors, extendedColors } from '../../core/recipe'
import { k as checkbox } from '../../recipes/kata/checkbox'
import { k as colorPanel } from '../../recipes/kata/color-panel'
import { k as jsonTree } from '../../recipes/kata/json-tree'
import { k as radio } from '../../recipes/kata/radio'
import { k as rating } from '../../recipes/kata/rating'
import { k as slider } from '../../recipes/kata/slider'
import { k as rangeSlider } from '../../recipes/kata/slider-range'
import { k as stepper } from '../../recipes/kata/stepper'
import { k as switchKata } from '../../recipes/kata/switch'
import { k as text } from '../../recipes/kata/text'
import { kasane, sen } from '../../recipes/kiso'
import { check } from '../../recipes/kumi/check'
import { item } from '../../recipes/kumi/item'
import { WCAG_AA_TEXT, WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import { classNames } from '../helpers/class-stops'
import { SURFACE, getContrast, tinted } from '../helpers/contrast'

/**
 * Contrast guard for the marks that identify a control or carry a literal hue.
 * Each case reads its classes off the recipe and composites the translucent
 * layers over the page, as the browser does.
 *
 * Floors: 4.5:1 for text (WCAG 1.4.3), 3:1 for the edge of a control and for a
 * focus ring (1.4.11).
 */

/** The one class in `surface` that matches `pattern`. */
const only = vi.defineHelper((surface: unknown, pattern: RegExp): string => {
	const found = classNames([surface]).filter((className) => pattern.test(className))

	expect(found).toHaveLength(1)

	return found[0] as string
})

describe('Text color contrast', () => {
	it.each(colors)('%s clears text AA in each mode', (color) => {
		const classes = classNames([text({ color }).base])

		const light = only(classes, /^text-[a-z]+-\d+$/)

		const dark = only(classes, /^dark:text-[a-z]+-\d+$/)

		expect(getContrast(light, SURFACE.light)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)

		expect(getContrast(dark, SURFACE.dark)).toBeGreaterThanOrEqual(WCAG_AA_TEXT)
	})
})

describe('check surface edge contrast', () => {
	const surface = check.slots.base.base

	it.for([
		{ mode: 'light', fill: /^bg-white$/, edge: /^border-zinc-950\/\d+$/ },
		{ mode: 'dark', fill: /^dark:bg-white\/\d+$/, edge: /^dark:border-white\/\d+$/ },
	] as const)('the resting border clears 3:1 against the $mode page', ({ mode, fill, edge }) => {
		const filled = tinted(only(surface, fill), SURFACE[mode])

		const edged = tinted(only(surface, edge), filled)

		expect(contrastRatio(edged, SURFACE[mode])).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})

	it('the checked zinc radio fill clears 3:1 in each mode', () => {
		const classes = classNames([radio({ color: 'zinc' }).base])

		const light = only(classes, /^\[--check-bg:/)

		const dark = only(classes, /^dark:\[--check-bg:/)

		expect(getContrast(light, SURFACE.light)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)

		expect(getContrast(dark, SURFACE.dark)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})

/**
 * The light and the dark value of a variable in `classes`. A variable with no dark class keeps its
 * light value in dark mode.
 */
const variable = vi.defineHelper((classes: string[], name: string) => {
	const light = only(classes, new RegExp(`^\\[--${name}:`))

	const dark = classes.find((className) => className.startsWith(`dark:[--${name}:`)) ?? light

	return { light, dark }
})

describe('checked mark contrast', () => {
	// The mark is the one sign of a checked state, so it clears 3:1 on the fill (WCAG 1.4.11).
	it.for([
		...[...colors, ...extendedColors].flatMap((color) => [
			{
				control: 'check',
				color,
				classes: checkbox({ color }).base,
				mark: 'check-mark',
				fill: 'check-bg',
			},
			{
				control: 'radio',
				color,
				classes: radio({ color }).base,
				mark: 'check-mark',
				fill: 'check-bg',
			},
		]),
		...colors.map((color) => ({
			control: 'switch',
			color,
			classes: switchKata({ color }).base,
			mark: 'switch',
			fill: 'switch-bg',
		})),
	])('the $color $control mark clears 3:1 on its fill in each mode', ({ classes, mark, fill }) => {
		const names = classNames([classes])

		const marks = variable(names, mark)

		const fills = variable(names, fill)

		for (const mode of ['light', 'dark'] as const) {
			const ground = tinted(fills[mode], SURFACE[mode])

			expect(getContrast(marks[mode], ground)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
		}
	})
})

describe('checked fill contrast', () => {
	// The fill shows a checked control against the page (WCAG 1.4.11). These cases hold the hues of
	// the `check` group. Each control sets its own zinc fill, so these cases do not hold zinc.
	it.for(
		[...colors, ...extendedColors]
			.filter((color) => color !== 'zinc')
			.flatMap((color) => [
				{ control: 'check', color, classes: checkbox({ color }).base },
				{ control: 'radio', color, classes: radio({ color }).base },
			]),
	)('the $color $control fill clears 3:1 against the page in each mode', ({ classes }) => {
		const fills = variable(classNames([classes]), 'check-bg')

		for (const mode of ['light', 'dark'] as const) {
			expect(getContrast(fills[mode], SURFACE[mode])).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
		}
	})
})

describe('Switch track edge contrast', () => {
	const classes = classNames([switchKata({}).base])

	it.for([
		{ mode: 'light', fill: /^bg-zinc-\d+$/, edge: /^ring-zinc-950\/\d+$/ },
		{ mode: 'dark', fill: /^dark:bg-white\/\d+$/, edge: /^dark:ring-white\/\d+$/ },
	] as const)('the off ring clears 3:1 against the $mode page', ({ mode, fill, edge }) => {
		const track = tinted(only(classes, fill), SURFACE[mode])

		const edged = tinted(only(classes, edge), track)

		expect(contrastRatio(edged, SURFACE[mode])).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})

describe('Switch checked track edge contrast', () => {
	const classes = classNames([switchKata({ color: 'zinc' }).base])

	it.for([
		{ mode: 'light', fill: /^\[--switch-bg:/, edge: /^\[--switch-bg-ring:/ },
		{ mode: 'dark', fill: /^dark:\[--switch-bg:/, edge: /^dark:\[--switch-bg-ring:/ },
	] as const)(
		'the zinc checked track clears 3:1 against the $mode page',
		({ mode, fill, edge }) => {
			const track = tinted(only(classes, fill), SURFACE[mode])

			const edged = tinted(only(classes, edge), track)

			expect(contrastRatio(edged, SURFACE[mode])).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
		},
	)
})

describe('Slider edge contrast', () => {
	const group = classNames([slider({}).base])

	// At the minimum value the track has no fill, so the ring of the track and the
	// ring of the thumb are the only edges that show the control.
	it.for([
		{ mode: 'light', fill: /^\[--slider-track:/, edge: /^\[--slider-track-ring:/ },
		{ mode: 'dark', fill: /^dark:\[--slider-track:/, edge: /^dark:\[--slider-track-ring:/ },
	] as const)('the track ring clears 3:1 against the $mode page', ({ mode, fill, edge }) => {
		const track = tinted(only(group, fill), SURFACE[mode])

		const edged = tinted(only(group, edge), track)

		expect(contrastRatio(edged, SURFACE[mode])).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})

	it('each slider paints the ring of the track', () => {
		expect(classNames([slider({}).track])).toContain('ring-(--slider-track-ring)')

		expect(classNames([rangeSlider({}).track])).toContain('ring-(--slider-track-ring)')
	})

	it.for([
		{ name: 'Slider', classes: slider({}).thumb, ring: /^(dark:)?ring-(zinc|white)/ },
		{ name: 'RangeSlider', classes: rangeSlider({}).thumb, ring: /^(dark:)?ring-(zinc|white)/ },
	])('the $name thumb ring clears 3:1 against the page in each mode', ({ classes, ring }) => {
		const rings = classNames([classes]).filter((className) => ring.test(className))

		const light = only(rings, /^[^d]/)

		const dark = only(rings, /^dark:/)

		expect(contrastRatio(tinted(light, SURFACE.light), SURFACE.light)).toBeGreaterThanOrEqual(
			WCAG_NON_TEXT,
		)

		expect(contrastRatio(tinted(dark, SURFACE.dark), SURFACE.dark)).toBeGreaterThanOrEqual(
			WCAG_NON_TEXT,
		)
	})
})

describe('Rating empty star contrast', () => {
	const classes = classNames([rating({}).track])

	it('the empty star clears 3:1 against the page in each mode', () => {
		expect(getContrast(only(classes, /^text-zinc-\d+$/), SURFACE.light)).toBeGreaterThanOrEqual(
			WCAG_NON_TEXT,
		)

		expect(getContrast(only(classes, /^dark:text-zinc-\d+$/), SURFACE.dark)).toBeGreaterThanOrEqual(
			WCAG_NON_TEXT,
		)
	})
})

describe('ColorPanel handle contrast', () => {
	// The white corner of the area is the hardest ground of the handle. The white
	// border shows the handle on a dark color.
	it('the outer ring clears 3:1 on white', () => {
		const edge = only(colorPanel({}).handle, /^ring-black\/\d+$/)

		expect(contrastRatio(tinted(edge, SURFACE.light), SURFACE.light)).toBeGreaterThanOrEqual(
			WCAG_NON_TEXT,
		)
	})
})

describe('Control frame ring contrast', () => {
	const classes = classNames([kasane.layers])

	it.for([
		{ mode: 'light', ring: /^ring-zinc-\d+$/ },
		{ mode: 'dark', ring: /^dark:ring-zinc-\d+$/ },
	] as const)('the resting ring clears 3:1 against the $mode page', ({ mode, ring }) => {
		expect(getContrast(only(classes, ring), SURFACE[mode])).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})

	it('the dark resting ring clears 3:1 against the dark field fill', () => {
		const field = tinted('dark:bg-white/5', SURFACE.dark)

		expect(getContrast(only(classes, /^dark:ring-zinc-\d+$/), field)).toBeGreaterThanOrEqual(
			WCAG_NON_TEXT,
		)
	})
})

// The focus colors are the `focus-600` and `focus-500` pair of each hue of the
// Focus setting. `core/focus-hues.test.ts` measures the pair against each
// ground of a ring, the popover included, so these cases hold only that each
// row paints its ring in the pair.
describe('Focus ring color of a list row', () => {
	const rows = classNames([item.slots.base.base])

	it.for([
		/^data-active:outline-focus-600$/,
		/^dark:data-active:outline-focus-500$/,
		/^focus-visible:outline-focus-600$/,
		/^dark:focus-visible:outline-focus-500$/,
	])('the row paints %s', (ring) => {
		expect(only(rows, ring)).toBeTruthy()
	})

	it.for([
		/^has-\[>:focus-visible\]:ring-focus-600$/,
		/^dark:has-\[>:focus-visible\]:ring-focus-500$/,
	])('the JsonTree row paints %s', (ring) => {
		expect(only(classNames([jsonTree().row]), ring)).toBeTruthy()
	})
})

describe('Resize grip contrast', () => {
	const classes = classNames([sen.grip])

	it.for([
		{ mode: 'light', bar: /^after:bg-zinc-\d+$/ },
		{ mode: 'dark', bar: /^dark:after:bg-zinc-\d+$/ },
	] as const)('the resting bar clears 3:1 against the $mode page', ({ mode, bar }) => {
		expect(getContrast(only(classes, bar), SURFACE[mode])).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})

describe('Stepper completed check contrast', () => {
	const classes = classNames([stepper({ interactive: true }).indicator.base])

	const check = only(classes, /^group-data-\[state=completed\]:text-[a-z]+$/)

	// The hover class has no `dark:` form, so it paints the fill in each mode.
	it.for([
		{ state: 'rest', mode: 'light', fill: /^group-data-\[state=completed\]:bg-/ },
		{ state: 'rest', mode: 'dark', fill: /^dark:group-data-\[state=completed\]:bg-/ },
		{
			state: 'hover',
			mode: 'each',
			fill: /^group-enabled:group-hover:group-data-\[state=completed\]:bg-/,
		},
	] as const)('the check clears 3:1 on the $state fill in $mode mode', ({ fill }) => {
		const ground = tinted(only(classes, fill), SURFACE.light)

		expect(getContrast(check, ground)).toBeGreaterThanOrEqual(WCAG_NON_TEXT)
	})
})
