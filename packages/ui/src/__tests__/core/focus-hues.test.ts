// @vitest-environment node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { FOCUS_HUES } from '../../core/focus/root'
import { srcDir } from '../helpers/walk-source'

/**
 * The colors of the focus ring keep 3:1 against each surface that carries a
 * ring (WCAG 1.4.11): each hue of the Focus setting, and each hue of the turn
 * of the `halo` setting. On light, the darkest surface is the wash
 * (`zinc-950/5` on white, about `zinc-100`). On dark, the lightest surface is
 * the popover (`zinc-800` at 75%), so the check uses an opaque `zinc-800`.
 * The colors come from the theme of Tailwind and from `core/focus/base.ts`, so
 * a change to either one runs the check again.
 */

const theme = readFileSync(createRequire(import.meta.url).resolve('tailwindcss/theme.css'), 'utf8')

const plugin = readFileSync(join(srcDir, 'core/focus/base.ts'), 'utf8')

/** The lightness, the chroma, and the hue of an `oklch()` color of the theme. */
function themeColor(name: string): [number, number, number] {
	const match = new RegExp(`--color-${name}: oklch\\(([\\d.]+)% ([\\d.]+) ([\\d.]+)\\)`).exec(theme)

	if (match === null) throw new Error(`No color ${name} in the theme`)

	return [Number(match[1]) / 100, Number(match[2]), Number(match[3])]
}

/** The relative luminance of an `oklch()` color, with each sRGB channel held inside the gamut. */
function luminance([lightness, chroma, hue]: [number, number, number]): number {
	const a = chroma * Math.cos((hue * Math.PI) / 180)

	const b = chroma * Math.sin((hue * Math.PI) / 180)

	const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3

	const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3

	const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3

	const channel = (value: number) => Math.min(Math.max(value, 0), 1)

	const red = channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)

	const green = channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)

	const blue = channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)

	return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

/** The contrast ratio of two luminances. */
function contrast(one: number, two: number): number {
	return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05)
}

const LIGHT_SURFACE = luminance(themeColor('zinc-100'))

const DARK_SURFACE = luminance(themeColor('zinc-800'))

/** Whether the 600 step of `hue` keeps 3:1 on the light surface, and its 500 step on the dark surface. */
function meetsRule(hue: string): boolean {
	return (
		contrast(luminance(themeColor(`${hue}-600`)), LIGHT_SURFACE) >= 3 &&
		contrast(luminance(themeColor(`${hue}-500`)), DARK_SURFACE) >= 3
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

describe('the colors of the focus ring', () => {
	it('offers each hue of Tailwind that keeps 3:1 on each surface, and no other', () => {
		expect([...FOCUS_HUES]).toEqual(TAILWIND_HUES.filter(meetsRule))
	})

	it('keeps 3:1 on each surface at each hue of the turn of the halo', () => {
		const halo = (name: string): [number, number] => {
			const match = new RegExp(
				`'${name}': 'oklch\\(([\\d.]+) ([\\d.]+) var\\(--focus-hue\\)\\)'`,
			).exec(plugin)

			if (match === null) throw new Error(`No ${name} in the focus-hue utility`)

			return [Number(match[1]), Number(match[2])]
		}

		const [lightL, lightC] = halo('--focus-halo-600')

		const [darkL, darkC] = halo('--focus-halo-500')

		for (let hue = 0; hue < 360; hue += 5) {
			expect(contrast(luminance([lightL, lightC, hue]), LIGHT_SURFACE)).toBeGreaterThan(3.4)

			expect(contrast(luminance([darkL, darkC, hue]), DARK_SURFACE)).toBeGreaterThan(5)
		}
	})
})
