// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FOCUS_DEFAULT, FOCUS_PRESETS } from '../../core/focus/root'
import type { Srgb } from '../../utilities/contrast'
import { WCAG_NON_TEXT, contrastRatio } from '../../utilities/contrast'
import { SURFACE, themeColor, tinted } from '../helpers/contrast'
import { srcDir } from '../helpers/walk-source'

/**
 * The colors of the focus ring keep 3:1 against each ground that carries a
 * ring (WCAG 1.4.11): the default blue, each preset of the Focus setting, and
 * each hue of the turn of the `aurora` setting. Each color takes the first step
 * from 600 on light, and from 500 on dark, that keeps 3:1. The colors come from the theme of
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

/** The first step of `steps` of `hue` that keeps 3:1 on each of `grounds`. */
function firstStep(
	hue: string,
	steps: readonly number[],
	grounds: readonly Srgb[],
): number | undefined {
	return steps.find((step) => least(themeColor(`${hue}-${step}`), grounds) >= WCAG_NON_TEXT)
}

/** The lightness and the chroma of an aurora color in the `focus-hue` utility. */
function aurora(name: string): [number, number] {
	const match = new RegExp(`'${name}': 'oklch\\(([\\d.]+) ([\\d.]+) var\\(--focus-hue\\)\\)'`).exec(
		plugin,
	)

	if (match === null) throw new Error(`No ${name} in the focus-hue utility`)

	return [Number(match[1]), Number(match[2])]
}

describe('the colors of the focus ring', () => {
	it.for([FOCUS_DEFAULT, ...Object.values(FOCUS_PRESETS)])(
		'gives $hue the first steps that keep 3:1 on each ground',
		({ hue, light, dark }) => {
			expect(light).toBe(firstStep(hue, [600, 700, 800], LIGHT))

			expect(dark).toBe(firstStep(hue, [500, 400, 300], DARK))
		},
	)

	it('keeps 3:1 on each ground at each hue of the turn of the aurora', () => {
		const [lightL, lightC] = aurora('--focus-aurora-600')

		const [darkL, darkC] = aurora('--focus-aurora-500')

		for (let hue = 0; hue < 360; hue += 5) {
			expect(least(`oklch(${lightL} ${lightC} ${hue})`, LIGHT)).toBeGreaterThan(3.3)

			expect(least(`oklch(${darkL} ${darkC} ${hue})`, DARK)).toBeGreaterThan(4.5)
		}
	})
})
