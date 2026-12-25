/**
 * WCAG contrast helpers for the color ramp guard.
 *
 * Reads Tailwind's `theme.css` at test time and resolves each token through
 * `utilities/contrast`, which already parses `oklch(…)` and owns the WCAG
 * maths. What lives here is what that utility does not know: the theme map, the
 * Tailwind class a guard names a color by, and the translucent wash a surface
 * composites before anything measures it.
 *
 * Compositing runs in gamma-encoded sRGB, which mirrors how a browser (and axe)
 * flattens a semi-transparent layer.
 *
 * Calibration: `text-green-600` on white resolves to 3.21:1 (see
 * `contrast.test.ts`).
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import type { Srgb } from '../../utilities/contrast'
import { contrastRatio, parseColor } from '../../utilities/contrast'

const require = createRequire(import.meta.url)

/** `name-shade` → its `oklch(…)` string, lifted from Tailwind's theme. */
const THEME: Map<string, string> = (() => {
	const css = readFileSync(require.resolve('tailwindcss/theme.css'), 'utf8')

	const map = new Map<string, string>()

	for (const [, token, value] of css.matchAll(/--color-([a-z]+-\d{2,3}):\s*(oklch\([^;]+\))/g)) {
		if (token === undefined || value === undefined) continue

		map.set(token, value)
	}

	return map
})()

/**
 * A shade and its alpha. The alpha follows the token (`ring-zinc-950/40`), or
 * it follows the arbitrary property that holds the token as a theme variable
 * (`[--ring:var(--color-zinc-950)]/40`).
 */
const SHADE =
	/(zinc|red|orange|amber|green|emerald|blue|rose|violet|sky)-(\d{2,3})(?:\)\])?(?:\/(\d{1,3}))?/

/** The two shadeless tokens, which carry their alpha the same way (`bg-white/10`, `[--bg:var(--color-white)]/10`). */
const NEUTRAL = /\b(white|black)(?:\)\])?(?:\/(\d{1,3}))?\b/

/** A Tailwind `/alpha` suffix as a fraction; absent means opaque. */
const parseAlpha = (suffix: string | undefined): number => (suffix ? Number(suffix) / 100 : 1)

/**
 * The raw `oklch(…)` string of a Tailwind color token in the theme, such as
 * `green-600` or `orange-600`. A guard can then measure each token with the
 * shared `contrast` utility. This includes the chart hues (`orange`, `sky`)
 * that are not in the iro palette.
 */
export function themeColor(token: string): string {
	const oklch = THEME.get(token)

	if (!oklch) throw new Error(`unknown color token: ${token}`)

	return oklch
}

/** A `name-shade` / `white` / `black` token → gamma-encoded sRGB. */
function toSrgb(token: string): Srgb {
	// `parseColor` owns the keywords; the theme map owns the ramp. A miss in both
	// surfaces as its unparseable-color throw.
	return parseColor(THEME.get(token) ?? token)
}

/**
 * Pull the color token (and any `/alpha`) out of a Tailwind class, ignoring
 * its utility + state prefixes. A shade wins over `white`/`black` wherever
 * both appear, so a joined `[light, dark]` pair resolves to its shade rather
 * than to whichever token sits leftmost.
 */
function parseToken(className: string): { token: string; alpha: number } {
	const shade = SHADE.exec(className)

	if (shade) return { token: `${shade[1]}-${shade[2]}`, alpha: parseAlpha(shade[3]) }

	const neutral = NEUTRAL.exec(className)

	if (neutral?.[1]) return { token: neutral[1], alpha: parseAlpha(neutral[2]) }

	throw new Error(`no color in class: ${className}`)
}

/** The page / card surfaces a foreground sits on. */
export const SURFACE: { light: Srgb; dark: Srgb } = {
	light: toSrgb('white'),
	dark: toSrgb('zinc-900'),
}

/** Composite a translucent wash class (e.g. `bg-green-500/15`) over a base surface, blending in sRGB like the browser. */
export function tinted(washClass: string, base: Srgb): Srgb {
	const { token, alpha } = parseToken(washClass)

	const [wr, wg, wb] = toSrgb(token)
	const [br, bg, bb] = base

	const blend = (wash: number, surface: number): number => alpha * wash + (1 - alpha) * surface

	return [blend(wr, br), blend(wg, bg), blend(wb, bb)]
}

/** WCAG contrast ratio of a foreground class against a (possibly tinted) surface. */
export function getContrast(fgClass: string, surface: Srgb): number {
	return contrastRatio(toSrgb(parseToken(fgClass).token), surface)
}
