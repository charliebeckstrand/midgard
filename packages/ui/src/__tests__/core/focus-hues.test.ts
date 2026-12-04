// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FOCUS_HUES } from '../../core/focus/root'
import { contrastRatio, type Srgb, WCAG_NON_TEXT } from '../../utilities/contrast'
import { SURFACE, themeColor, tinted } from '../helpers/contrast'
import { srcDir } from '../helpers/walk-source'

/**
 * The colors of the focus ring keep 3:1 against each ground that carries a
 * ring (WCAG 1.4.11): each hue of the Focus setting, and each hue of the turn
 * of the `halo` setting. The light ring paints the 600 step, and the dark ring
 * paints the 500 step (`sen.focus`). The colors come from the theme of
 * Tailwind and from `core/focus/base.ts`, so a change to either one runs the
 * check again.
 */

const plugin = readFileSync(join(srcDir, 'core/focus/base.ts'), 'utf8')

/** The light grounds of a ring: the page, and the wash of a row (the darkest). */
const LIGHT: readonly Srgb[] = [SURFACE.light, tinted('bg-zinc-950/5', SURFACE.light)]

/** The dark grounds of a ring: the page, the popover, the field, and the soft fill (the lightest). */
const DARK: readonly Srgb[] = [
	SURFACE.dark,
	tinted('dark:bg-zinc-800/75', SURFACE.dark),
	tinted('dark:bg-white/5', SURFACE.dark),
	tinted('dark:bg-white/10', SURFACE.dark),
]

/** The least contrast of `color` against `grounds`. */
function least(color: string, grounds: readonly Srgb[]): number {
	return Math.min(...grounds.map((ground) => contrastRatio(color, ground)))
}

/** Whether the 600 step of `hue` keeps 3:1 on each light ground, and its 500 step on each dark ground. */
function meetsRule(hue: string): boolean {
	return (
		least(themeColor(`${hue}-600`), LIGHT) >= WCAG_NON_TEXT &&
		least(themeColor(`${hue}-500`), DARK) >= WCAG_NON_TEXT
	)
}

const TAILWIND_HUES = [
	'red',
	'orange',
	'amber',
	'yellow',
	'lime',
	'green',
	'emerald',
	'teal',
	'cyan',
	'sky',
	'blue',
	'indigo',
	'violet',
	'purple',
	'fuchsia',
	'pink',
	'rose',
]

/** The lightness and the chroma of a halo color in the `focus-hue` utility. */
function halo(name: string): [number, number] {
	const match = new RegExp(`'${name}': 'oklch\\(([\\d.]+) ([\\d.]+) var\\(--focus-hue\\)\\)'`).exec(
		plugin,
	)

	if (match === null) throw new Error(`No ${name} in the focus-hue utility`)

	return [Number(match[1]), Number(match[2])]
}

describe('the colors of the focus ring', () => {
	it('offers each hue of Tailwind that keeps 3:1 on each ground, and no other', () => {
		expect([...FOCUS_HUES]).toEqual(TAILWIND_HUES.filter(meetsRule))
	})

	it('keeps 3:1 on each ground at each hue of the turn of the halo', () => {
		const [lightL, lightC] = halo('--focus-halo-600')

		const [darkL, darkC] = halo('--focus-halo-500')

		for (let hue = 0; hue < 360; hue += 5) {
			expect(least(`oklch(${lightL} ${lightC} ${hue})`, LIGHT)).toBeGreaterThan(3.3)

			expect(least(`oklch(${darkL} ${darkC} ${hue})`, DARK)).toBeGreaterThan(4.5)
		}
	})
})
