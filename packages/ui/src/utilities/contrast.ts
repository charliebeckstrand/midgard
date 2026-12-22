/**
 * WCAG contrast utilities: measure the accessibility contrast between two
 * colors and pick a readable ink.
 *
 * The maths is WCAG 2.1 (1.4.3): a color's relative luminance from its
 * gamma-decoded sRGB channels, then the `(L₁ + 0.05) / (L₂ + 0.05)` ratio of
 * the lighter over the darker. An input parses from the forms the design system
 * writes (`#rrggbb`, `rgb(…)`, and the OKLCH of the Tailwind theme,
 * `oklch(…)`), or from an {@link Srgb} triple.
 *
 * The maths treats every color as opaque and ignores its alpha channel.
 * Composite a translucent wash over its surface before you measure it.
 */

import { clamp } from './clamp'

/**
 * An sRGB color as three gamma-encoded channels in `[0, 1]`: the space CSS colors live in.
 *
 * @internal
 */
export type Srgb = readonly [r: number, g: number, b: number]

/**
 * A color to measure: a CSS string (`#rgb` / `#rrggbb`, `rgb(…)`, `oklch(…)`,
 * or the keywords `white` / `black`) or an {@link Srgb} triple.
 *
 * @internal
 */
export type ColorInput = string | Srgb

/** WCAG 1.4.3 AA minimum contrast for normal-size text. @internal */
export const WCAG_AA_TEXT = 4.5

/** WCAG 1.4.11 minimum contrast for non-text UI components and graphical objects. @internal */
export const WCAG_NON_TEXT = 3

const clamp01 = (channel: number): number => clamp(channel, 0, 1)

/** Gamma-encode a linear-light channel to sRGB. */
const encodeGamma = (channel: number): number =>
	channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055

/** Gamma-decode an sRGB channel to linear light. */
const decodeGamma = (channel: number): number =>
	channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4

/** Split the inside of a `fn(a b c / d)` color into its component tokens. */
function fields(inside: string): string[] {
	return inside.split(/[\s,/]+/).filter(Boolean)
}

/** Parse `#rgb` / `#rgba` / `#rrggbb` / `#rrggbbaa`; alpha is dropped. */
function parseHex(css: string): Srgb | null {
	const digits = /^#([0-9a-f]{3,8})$/i.exec(css)?.[1]

	if (digits === undefined) return null

	const hex =
		digits.length === 3 || digits.length === 4
			? [...digits].map((digit) => digit + digit).join('')
			: digits

	if (hex.length !== 6 && hex.length !== 8) return null

	const channel = (at: number): number => Number.parseInt(hex.slice(at, at + 2), 16) / 255

	return [channel(0), channel(2), channel(4)]
}

/** Parse `rgb(…)` / `rgba(…)` with either `0–255` or `%` channels; alpha is dropped. */
function parseRgb(css: string): Srgb | null {
	const inside = /^rgba?\(([^)]+)\)$/i.exec(css)?.[1]

	if (inside === undefined) return null

	const [rp, gp, bp] = fields(inside)

	if (rp === undefined || gp === undefined || bp === undefined) return null

	const channel = (part: string): number =>
		part.endsWith('%') ? Number(part.slice(0, -1)) / 100 : Number(part) / 255

	const r = channel(rp)
	const g = channel(gp)
	const b = channel(bp)

	if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null

	return [clamp01(r), clamp01(g), clamp01(b)]
}

/** Convert OKLCH lightness / chroma / hue-degrees to gamut-clamped sRGB. */
function oklchToSrgb(lightness: number, chroma: number, hueDegrees: number): Srgb {
	const hue = (hueDegrees * Math.PI) / 180

	const a = chroma * Math.cos(hue)
	const b = chroma * Math.sin(hue)

	const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
	const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
	const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3

	const linear: [number, number, number] = [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	]

	return [
		encodeGamma(clamp01(linear[0])),
		encodeGamma(clamp01(linear[1])),
		encodeGamma(clamp01(linear[2])),
	]
}

/** Parse `oklch(…)`; lightness reads `0–1` or `%`, hue reads plain or `deg`; alpha is dropped. */
function parseOklch(css: string): Srgb | null {
	const inside = /^oklch\(([^)]+)\)$/i.exec(css)?.[1]

	if (inside === undefined) return null

	const [lp, cp, hp] = fields(inside)

	if (lp === undefined || cp === undefined || hp === undefined) return null

	const lightness = lp.endsWith('%') ? Number(lp.slice(0, -1)) / 100 : Number(lp)
	const chroma = Number(cp)
	const hue = Number(hp.replace(/deg$/i, ''))

	return [lightness, chroma, hue].every(Number.isFinite)
		? oklchToSrgb(lightness, chroma, hue)
		: null
}

/**
 * Read a CSS color string as gamma-encoded {@link Srgb}, or `null` for a form
 * that only a browser can resolve, such as a named color or `var(…)`.
 *
 * @internal
 */
export function readColor(color: string): Srgb | null {
	const css = color.trim().toLowerCase()

	if (css === 'white') return [1, 1, 1]
	if (css === 'black') return [0, 0, 0]

	return parseHex(css) ?? parseRgb(css) ?? parseOklch(css)
}

/**
 * Resolve a {@link ColorInput} to gamma-encoded {@link Srgb}.
 *
 * @throws If a string can't be parsed as a supported color form.
 * @internal
 */
export function parseColor(color: ColorInput): Srgb {
	if (typeof color !== 'string') return [clamp01(color[0]), clamp01(color[1]), clamp01(color[2])]

	const parsed = readColor(color)

	if (!parsed) throw new Error(`unparseable color: ${color}`)

	return parsed
}

/** The WCAG relative luminance of a color, in `[0, 1]`. @internal */
export function relativeLuminance(color: ColorInput): number {
	const [r, g, b] = parseColor(color)

	return 0.2126 * decodeGamma(r) + 0.7152 * decodeGamma(g) + 0.0722 * decodeGamma(b)
}

/** The WCAG ratio between two relative luminances, lighter over darker. @internal */
function luminanceRatio(a: number, b: number): number {
	return a > b ? (a + 0.05) / (b + 0.05) : (b + 0.05) / (a + 0.05)
}

/**
 * The WCAG contrast ratio between two colors, from `1` (identical) to `21`
 * (black on white). Order-independent.
 *
 * @internal
 */
export function contrastRatio(a: ColorInput, b: ColorInput): number {
	return luminanceRatio(relativeLuminance(a), relativeLuminance(b))
}

/**
 * Pick the readable ink for a `background` from an ordered list of candidates.
 * The first candidate that clears the `floor` against the background wins. Lead
 * the list with the preferred ink (white, say) to get it wherever the ink stays
 * legible. When none clears it, the highest-contrast candidate wins.
 *
 * @param floor - The ratio an ink must clear to win outright. Name the floor the
 * surface answers to: {@link WCAG_AA_TEXT} for normal text, {@link WCAG_NON_TEXT}
 * for large text or a non-text component.
 * @defaultValue {@link WCAG_AA_TEXT}
 * @returns The chosen candidate, from `inks`.
 * @throws If `inks` is empty.
 * @internal
 */
export function readableInk<Ink extends ColorInput>(
	background: ColorInput,
	inks: readonly Ink[],
	floor = WCAG_AA_TEXT,
): Ink {
	// Parse and gamma-decode the background once; only the candidate varies
	// per iteration.
	const backgroundLuminance = relativeLuminance(background)

	let best: Ink | undefined
	let bestRatio = Number.NEGATIVE_INFINITY

	for (const ink of inks) {
		const ratio = luminanceRatio(backgroundLuminance, relativeLuminance(ink))

		if (ratio >= floor) return ink

		if (ratio > bestRatio) {
			best = ink
			bestRatio = ratio
		}
	}

	if (best === undefined) throw new Error('readableInk needs at least one candidate ink')

	return best
}
