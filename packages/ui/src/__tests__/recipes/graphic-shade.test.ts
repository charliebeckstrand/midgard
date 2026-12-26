// @vitest-environment node

import type { ClassValue } from 'clsx'
import clsx from 'clsx'
import { describe, expect, it } from 'vitest'
import { colors, extendedColors } from '../../core/recipe'
import { k as checkbox } from '../../recipes/kata/checkbox'
import { k as progress } from '../../recipes/kata/progress'
import { k as radio } from '../../recipes/kata/radio'
import { k as switchKata } from '../../recipes/kata/switch'
import { k as timeline } from '../../recipes/kata/timeline'
import { kasane, zu } from '../../recipes/kiso'
import { validation as checkValidation, validationBorder } from '../../recipes/kumi/check'
import { slider } from '../../recipes/kumi/slider'

/** The palette shade, such as `amber-600`, of a class: a color utility or a color variable. */
const parseShade = (name: string) =>
	/(?:^|:)(?:bg|text|fill|stroke)-([a-z]+-\d+)$/.exec(name)?.[1] ??
	/var\(--color-([a-z]+-\d+)\)/.exec(name)?.[1]

/** The light and the dark shade of a list of classes, each class of one hue. */
function readShades(classes: ClassValue, hue: string) {
	const names = clsx(classes)
		.split(' ')
		.filter((name) => parseShade(name)?.startsWith(`${hue}-`))

	const light = names.filter((name) => !name.startsWith('dark:')).map(parseShade)
	const dark = names.filter((name) => name.startsWith('dark:')).map(parseShade)

	return { light: [...new Set(light)], dark: [...new Set(dark)] }
}

/**
 * A hue that marks a value or a state as a graphic, not as text, has one shade in each mode: the
 * shade of its series slot (`zu.palette.series`). A dot, a timeline rail, a slider fill, a meter,
 * and a chart mark in one hue thus show one shade. `zu.marker` takes the text of the slot, which
 * must have the shade of its fill. The slider fill and the timeline rails are CSS that Tailwind
 * must find whole, so they copy the shade. Thus each one is held to the slot here.
 */
describe('one graphic shade for each hue', () => {
	it.each(colors)('gives %s the shade of its series slot in each copy', (hue) => {
		const slot = readShades(zu.palette.series[hue].bg, hue)

		expect(slot.light).toHaveLength(1)

		expect(slot.dark).toHaveLength(1)

		expect(readShades(zu.marker[hue], hue)).toEqual(slot)

		expect(readShades(zu.meter[hue].fill, hue)).toEqual(slot)

		expect(readShades(slider.slots.base.color[hue], hue)).toEqual(slot)
	})

	it.each(extendedColors)('gives %s the shade of its series slot in the meter', (hue) => {
		const slot = readShades(zu.palette.series[hue].bg, hue)

		expect(readShades(zu.meter[hue].fill, hue)).toEqual(slot)

		expect(clsx(progress({ color: hue }).bar.fill).split(' ')).toEqual(
			expect.arrayContaining(zu.meter[hue].bg),
		)
	})

	// The zinc rail is a structural line, not a mark of a state, so it takes the zinc border tone.
	it.each(colors.filter((hue) => hue !== 'zinc'))(
		'gives the %s timeline rails the shade of the slot',
		(hue) => {
			const slot = readShades(zu.palette.series[hue].bg, hue)

			expect(readShades(timeline({ lineBefore: hue, lineAfter: hue }).marker.base, hue)).toEqual(
				slot,
			)
		},
	)

	it('gives the disc of a timeline icon the fill of the zinc rail', () => {
		const fills = (classes: ClassValue) =>
			clsx(classes)
				.split(' ')
				.filter((name) => /(?:^|:)bg-zinc-/.test(name))
				.map((name) => name.replace('before:', ''))

		const { marker } = timeline({ lineBefore: 'zinc' })

		const rail = fills(marker.base).filter((name) => !name.includes('after:'))

		expect(rail).toHaveLength(2)

		expect(fills(timeline.tint.solid.zinc)).toEqual(rail)
	})

	// A checked control marks its state as a graphic, so its fill takes the slot shade. The zinc
	// fill is a neutral accent that each control sets on its own.
	it.each(colors.filter((hue) => hue !== 'zinc'))(
		'gives the checked %s fill of a check, a radio, and a switch the shade of the slot',
		(hue) => {
			const slot = readShades(zu.palette.series[hue].bg, hue)

			for (const [fill, classes] of [
				['--check-bg', checkbox({ color: hue }).base],
				['--check-bg', radio({ color: hue }).base],
				['--switch-bg', switchKata({ color: hue }).base],
			] as const) {
				const fills = clsx(classes)
					.split(' ')
					.filter((name) => name.includes(`[${fill}:`))

				const { light, dark } = readShades(fills, hue)

				// A fill with no dark class keeps its light shade in dark mode.
				expect({ fill, light, dark: dark.length > 0 ? dark : light }).toEqual({ fill, ...slot })
			}
		},
	)

	it.each(extendedColors)(
		'gives the checked %s fill of a check and a radio the shade of the slot',
		(hue) => {
			const slot = readShades(zu.palette.series[hue].bg, hue)

			for (const classes of [checkbox({ color: hue }).base, radio({ color: hue }).base]) {
				const fills = clsx(classes)
					.split(' ')
					.filter((name) => name.includes('[--check-bg:'))

				const { light, dark } = readShades(fills, hue)

				// A fill with no dark class keeps its light shade in dark mode.
				expect({ light, dark: dark.length > 0 ? dark : light }).toEqual(slot)
			}
		},
	)

	// Each hue of the check group draws a white mark and a border in the 800 of its hue. A black mark
	// can clear 3:1 on a fill too, so the contrast cases do not hold the mark color.
	it.each([...colors, ...extendedColors].filter((hue) => hue !== 'zinc'))(
		'gives the checked %s check and radio a white mark and the 800 border of the hue',
		(hue) => {
			for (const classes of [checkbox({ color: hue }).base, radio({ color: hue }).base]) {
				const names = clsx(classes).split(' ')

				expect(names.filter((name) => name.includes('[--check-mark:'))).toEqual([
					'[--check-mark:var(--color-white)]',
				])

				expect(names.filter((name) => name.startsWith('[--check-border:'))).toEqual([
					`[--check-border:var(--color-${hue}-800)]/90`,
				])
			}
		},
	)

	// A validation ring or border marks the state of a control as a graphic, so it takes the slot
	// shade too.
	it.each([
		['a control frame', kasane.layers],
		['a check and a radio', validationBorder],
		['a switch and a signature pad', checkValidation],
	] as const)('gives the validation edge of %s the shade of its slot', (_, layers) => {
		for (const [state, hue] of [
			['invalid', 'red'],
			['warning', 'amber'],
			['valid', 'green'],
		] as const) {
			expectEdge(clsx(layers), state, hue)
		}
	})
})

/** Expects the `state` ring or border classes in `classes` to take the shade of the `hue` slot in each mode. */
function expectEdge(classes: string, state: string, hue: 'red' | 'amber' | 'green') {
	const slot = readShades(zu.palette.series[hue].bg, hue)

	const edges = classes.split(' ').filter((name) => name.includes(`has-[[data-${state}]]:`))

	const shades = (names: string[]) => [
		...new Set(
			names
				.filter((name) => /:ring-|--check-border:/.test(name))
				.flatMap((name) => /:ring-([a-z]+-\d+)$/.exec(name)?.[1] ?? parseShade(name) ?? []),
		),
	]

	const light = shades(edges.filter((name) => !name.startsWith('dark:')))
	const dark = shades(edges.filter((name) => name.startsWith('dark:')))

	// An edge with no dark class keeps its light shade in dark mode.
	expect({ state, light, dark: dark.length > 0 ? dark : light }).toEqual({ state, ...slot })
}
