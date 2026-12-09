/**
 * Writes the font files of ui, `src/fonts/fonts.css`, and the table of text
 * widths (`text-metrics.ts`) from the source fonts.
 *
 * Run `pnpm fonts` after a change to a source font or to a setting in this
 * file. The script formats the stylesheet with Biome. The test
 * `fonts-boundary.test.ts` compares the font files and the stylesheet with the
 * output of this script. A font file or a stylesheet that does not agree with
 * the source fonts thus fails.
 *
 * ui has two families: Google Sans Flex for `font-sans` ({@link SANS}) and
 * Google Sans Code for `font-mono` ({@link MONO}). The source fonts are
 * outside `src`, so no app ships them. The script divides each source font
 * into subsets by script, as Google Fonts does. Each subset is a face of the
 * family with a `unicode-range`. The browser thus downloads only the subsets
 * that the text of a page uses, and it downloads no subset of a family that
 * the page does not use. Each subset keeps the weights and the optical sizes
 * of its family, and only the layout features that ui uses.
 *
 * Both families are under the SIL Open Font License 1.1. The license must go
 * with each copy of the font files. Each subset keeps the copyright notice,
 * the license description, and the license URL of its font as metadata
 * ({@link LICENSE_NAME_IDS}), so each copy that an app serves carries them.
 * `src/fonts/OFL.txt` holds the copyright notices and the full license next
 * to the font files. A new family adds its notice to that file.
 *
 * Most text of a page uses only the characters of a keyboard. The `basic`
 * subset of each family holds them ({@link BASIC}), and the stylesheet holds
 * its bytes as a `data:` URL ({@link EMBEDDED_SUBSET}). The browser does not
 * paint a page before its stylesheets load, so the basic faces are ready at
 * the first paint. The basic faces thus need no font request, and the cache
 * headers of a host cannot make a reload paint a fallback face first. The
 * basic subset is small, because each byte of it comes before the first
 * paint. Brotli and gzip compress the base64 text to about the size of the
 * font file. The other subsets stay files, which the browser downloads only
 * for a page that uses them. The docs server sends the bytes of the basic
 * faces only until the reader gets them as files, and then the cache of the
 * browser gives the faces (`src/docs/plugin/font-files.ts`).
 *
 * Capsize reads the metrics of a font: the ascent, the descent, the line
 * gap, and the average width of the letters by their frequency in text. It
 * then gives a fallback face for each system font, with overrides that give
 * the system font the same metrics. Text in a fallback face thus takes the
 * same space as text in the font, and the swap to the font moves no layout.
 * For the sans family, Arial is on Apple and Windows devices, and Roboto is on
 * Android devices. For the mono family, Courier New is on Apple and Windows
 * devices.
 *
 * The faces of the sans family use `font-display: block`. Text in a subset
 * that is a file does not paint until the file loads, for a maximum of 3
 * seconds. Thus the text never paints in a fallback face before the font,
 * unless the load takes more than 3 seconds. Safari does not apply the
 * ascent, descent, and line gap overrides, and it applies only `size-adjust`.
 * With `swap`, an iPhone thus paints text in Arial for a short time before the
 * font loads.
 *
 * The faces of the mono family use `font-display: swap`. Code in a subset that
 * is a file thus paints at once in the fallback face, and the swap to the font
 * moves little, because the fallback face has the metrics of the font. When the
 * docs server sends a basic face as a file only, it changes the face to
 * `block` (`src/docs/plugin/font-files.ts`).
 */

import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import type { FontMetrics } from '@capsizecss/core'
import { createFontStack } from '@capsizecss/core'
import arial from '@capsizecss/metrics/arial'
import courierNew from '@capsizecss/metrics/courierNew'
import roboto from '@capsizecss/metrics/roboto'
import { fromFile } from '@capsizecss/unpack/fs'
import { create } from 'fontkitten'
import subsetFont from 'subset-font'
import { textMetrics } from './text-metrics.ts'

/** A range of an axis of a variable font. */
type Range = { min: number; max: number }

/** One family of ui, with the settings of its subsets. */
export type FontFamily = {
	/** The start of the name of the source font file and of each subset file. */
	name: string
	/** The path of the source font. It is outside `src`, so no app ships it. */
	source: string
	/** The theme variable of Tailwind that the font stack sets. */
	variable: '--font-sans' | '--font-mono'
	/** The generic family at the end of the font stack. */
	generic: 'sans-serif' | 'monospace'
	/** The weights that the subsets keep. */
	weight: Range
	/** The optical sizes that the subsets keep, for a font with an `opsz` axis. */
	opticalSize?: Range
	/** The `font-display` of the faces in the stylesheet. */
	display: 'block' | 'swap'
	/** The metrics of the system fonts that the fallback faces use. */
	fallbacks: FontMetrics[]
	/**
	 * The custom property that takes the cap height of the font, in `em`. An
	 * inline mark that trims its text box to the cap height reads it, so the mark
	 * has one height in the font and in a fallback face ({@link capHeight}).
	 */
	capHeight?: `--${string}`
}

/** The folder of the source fonts. */
const SOURCE_DIR = new URL('../../fonts/', import.meta.url)

/**
 * The family of `font-sans`. The weights are those that ui and the apps use,
 * from `font-light` to `font-black`.
 *
 * The optical sizes: the browser sets the optical size from the font size, in
 * pixels, and holds it inside this range. The smallest text of ui is 10 px, so
 * text from 10 to 18 px renders as in the source font. Larger text uses the
 * design for 18 px. A line at 24 px is 0.4% wider, and the largest text of ui,
 * at 48 px, is about 2% wider. The cap removes the large designs, so the
 * subsets are about a third smaller.
 */
export const SANS: FontFamily = {
	name: 'google-sans-flex',
	source: fileURLToPath(new URL('google-sans-flex.woff2', SOURCE_DIR)),
	variable: '--font-sans',
	generic: 'sans-serif',
	weight: { min: 300, max: 900 },
	opticalSize: { min: 10, max: 18 },
	display: 'block',
	fallbacks: [arial, roboto],
}

/**
 * The family of `font-mono`. Code in ui uses the weights from `font-normal`
 * to `font-bold`, so the subsets keep only those, and each subset is smaller
 * than a subset with each weight of the source font.
 */
export const MONO: FontFamily = {
	name: 'google-sans-code',
	source: fileURLToPath(new URL('google-sans-code.ttf', SOURCE_DIR)),
	variable: '--font-mono',
	generic: 'monospace',
	weight: { min: 400, max: 700 },
	display: 'swap',
	fallbacks: [courierNew],
	capHeight: '--font-mono-cap-height',
}

/** The families of ui, in the order of the stylesheet. */
export const FAMILIES = [SANS, MONO]

/** The folder of the files that the script writes. */
const OUTPUT_DIR = new URL('../../src/fonts/', import.meta.url)

/** The path of the stylesheet that {@link fontsCss} gives. */
export const FONTS_CSS = fileURLToPath(new URL('fonts.css', OUTPUT_DIR))

/** The subset of each family whose bytes `fonts.css` holds as a `data:` URL. */
export const EMBEDDED_SUBSET = 'basic'

/** The path of the table of text widths that {@link textMetricsSource} gives. */
export const TEXT_METRICS_TS = fileURLToPath(new URL('text-metrics.ts', OUTPUT_DIR))

/**
 * The layout features that the subsets keep. A browser applies the first
 * seven to Latin text by default. The `tabular-nums` utility applies `tnum`.
 */
const FEATURES = ['ccmp', 'locl', 'mark', 'mkmk', 'calt', 'kern', 'liga', 'tnum']

/**
 * The script ranges of Google Fonts that the source font has code points in.
 * For a code point in two ranges, the browser tries the last face first, so
 * `latin` is the last script. A script subset holds no code point of the
 * `basic` subset ({@link BASIC}) except the combining marks ({@link MARKS}),
 * and the `basic` face comes after each script face. The `symbols` subset holds each other code point.
 */
const SCRIPTS = {
	vietnamese:
		'U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB',
	'latin-ext':
		'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF',
	latin:
		'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
}

/**
 * The code points of the `basic` subset: the printable ASCII characters, the
 * no-break space, the quotes, dashes, bullet, and ellipsis of typeset text,
 * and the arrows and modifier glyphs that a key of the keyboard (`Kbd`)
 * shows. Most text of a page uses only these, so the stylesheet holds their
 * faces ({@link EMBEDDED_SUBSET}).
 */
const BASIC =
	'U+0020-007E, U+00A0, U+2013-2014, U+2018-2019, U+201C-201D, U+2022, U+2026, U+2190-2193, U+2318, U+2325'

/**
 * The combining marks, and the dotted circle that HarfBuzz shows under a mark
 * with no letter. Each script subset also holds the marks of the source font.
 * The browser renders a letter and its marks in one face, so text in the
 * decomposed form (NFD) keeps the font.
 */
const MARKS = 'U+0300-036F, U+25CC'

/**
 * The name IDs of the license description (13) and the license URL (14).
 * HarfBuzz keeps only the IDs from 0 to 6, so a subset keeps these only on
 * request. Each font file, and the bytes of each basic face in the stylesheet,
 * thus carry the license that the OFL requires on each copy.
 */
const LICENSE_NAME_IDS = [13, 14]

/** One font file of ui: a subset of the source font of a family. */
export type FontSubset = {
	/** The family of the subset. */
	family: FontFamily
	/** The name of the subset: `basic`, `symbols`, or a key of {@link SCRIPTS}. */
	name: string
	/** The name of the file, which the stylesheet uses. */
	file: string
	/** The path of the file. */
	path: string
	/** The code points of the source font that the subset holds, in ascending order. */
	codePoints: number[]
}

/** Returns the code points of the source font of `family`, in ascending order. */
export async function sourceCodePoints(family: FontFamily): Promise<number[]> {
	const font = create(await readFile(family.source))

	if (font.isCollection) throw new Error(`${family.source} is a font collection, not one font.`)

	return font.characterSet.toSorted((a, b) => a - b)
}

/** Returns the code points of a `unicode-range` value. */
function rangeCodePoints(range: string): Set<number> {
	const codePoints = new Set<number>()

	for (const [, first = '', last = first] of range.matchAll(/U\+([\dA-F]+)(?:-([\dA-F]+))?/g)) {
		for (let point = Number.parseInt(first, 16); point <= Number.parseInt(last, 16); point++) {
			codePoints.add(point)
		}
	}

	return codePoints
}

/** Writes a `unicode-range` value for code points in ascending order. */
function unicodeRange(codePoints: readonly number[]) {
	const spans: { first: number; last: number }[] = []

	for (const point of codePoints) {
		const span = spans.at(-1)

		if (span && point === span.last + 1) span.last = point
		else spans.push({ first: point, last: point })
	}

	const hex = (point: number) => `U+${point.toString(16).toUpperCase().padStart(4, '0')}`

	return spans
		.map(({ first, last }) => (first === last ? hex(first) : `${hex(first)}-${hex(last).slice(2)}`))
		.join(', ')
}

/**
 * Returns the subsets of the source font of each family. The faces in the
 * stylesheet keep this order. Each code point of a source font is in one
 * subset of its family or more.
 */
export async function fontSubsets(): Promise<FontSubset[]> {
	return (await Promise.all(FAMILIES.map(familySubsets))).flat()
}

/** Returns the subsets of the source font of `family`. */
async function familySubsets(family: FontFamily): Promise<FontSubset[]> {
	const codePoints = await sourceCodePoints(family)

	const inBasicRange = rangeCodePoints(`${BASIC}, ${MARKS}`)

	const basic = {
		name: EMBEDDED_SUBSET,
		codePoints: codePoints.filter((point) => inBasicRange.has(point)),
	}

	const inBasic = rangeCodePoints(BASIC)

	const scripts = Object.entries(SCRIPTS).map(([name, range]) => {
		const inRange = rangeCodePoints(`${range}, ${MARKS}`)

		return {
			name,
			codePoints: codePoints.filter((point) => inRange.has(point) && !inBasic.has(point)),
		}
	})

	const held = new Set([basic, ...scripts].flatMap((subset) => subset.codePoints))

	const symbols = {
		name: 'symbols',
		codePoints: codePoints.filter((point) => !held.has(point)),
	}

	return [symbols, ...scripts, basic]
		.filter((subset) => subset.codePoints.length > 0)
		.map((subset) => {
			const file = `${family.name}-${subset.name}.woff2`

			return { ...subset, family, file, path: fileURLToPath(new URL(file, OUTPUT_DIR)) }
		})
}

/**
 * Returns the bytes of the font file of a subset. The font files are `woff2`.
 * The table of text widths reads the same subset as an SFNT file, because
 * HarfBuzz does not read `woff2`.
 */
export async function subsetBytes(
	subset: FontSubset,
	format: 'woff2' | 'sfnt' = 'woff2',
): Promise<Buffer> {
	const { source, weight, opticalSize } = subset.family

	return subsetFont(await readFile(source), String.fromCodePoint(...subset.codePoints), {
		targetFormat: format,
		keepFeatures: FEATURES,
		variationAxes: opticalSize ? { wght: weight, opsz: opticalSize } : { wght: weight },
		preserveNameIds: LICENSE_NAME_IDS,
	})
}

/** Writes the `font-weight` range of the faces of `family`. */
function fontWeight({ weight }: FontFamily) {
	return `${weight.min} ${weight.max}`
}

/** Writes one CSS declaration block. */
function block(selector: string, declarations: Record<string, string>) {
	const lines = Object.entries(declarations).map(([property, value]) => `\t${property}: ${value};`)

	return `${selector} {\n${lines.join('\n')}\n}\n`
}

/** Writes a family list with single quotes, as Biome does. */
function quote(families: string) {
	return families.replaceAll('"', "'")
}

/** Returns the text of `src/fonts/fonts.css`. */
export async function fontsCss(): Promise<string> {
	const families = await Promise.all(FAMILIES.map(familyCss))

	const capHeights = families.flatMap(({ cap }) => (cap ? [cap] : []))

	return [
		GENERATED,
		...families.flatMap(({ faces }) => faces),
		block('@theme', Object.fromEntries(families.map(({ variable, stack }) => [variable, stack]))),
		// A cap height is not a font family, so it is out of the `--font-*` names of the theme.
		...(capHeights.length > 0 ? [block(':root', Object.fromEntries(capHeights))] : []),
	].join('\n')
}

/** The first line of the stylesheet. */
const GENERATED =
	'/* Do not edit. `pnpm fonts` (`scripts/fonts/build.ts`) writes this file from the source fonts. */\n'

/**
 * The URL of the font file of `subset`: a `data:` URL with its bytes for
 * {@link EMBEDDED_SUBSET}, else the path of its file.
 */
async function faceUrl(subset: FontSubset): Promise<string> {
	if (subset.name !== EMBEDDED_SUBSET) return `./${subset.file}`

	return `data:font/woff2;base64,${(await subsetBytes(subset)).toString('base64')}`
}

/** Writes the `@font-face` rule of `subset` in the family `name`, with the font file at `url`. */
function face(subset: FontSubset, name: string, url: string) {
	return block('@font-face', {
		'font-family': `'${name}'`,
		'font-weight': fontWeight(subset.family),
		'font-display': subset.family.display,
		src: `url('${url}') format('woff2-variations')`,
		'unicode-range': unicodeRange(subset.codePoints),
	})
}

/**
 * The cap height of a font, in `em`. The fallback faces have the ascent, the
 * descent, and the width of the font, but no CSS descriptor sets the cap
 * height, and the system font of a fallback face has another one. A mark that
 * trims its text box to the cap height has a padding that adds the difference
 * back, so the swap to the font moves no layout.
 */
function capHeight({ capHeight: cap, unitsPerEm }: FontMetrics): string {
	return `${Number((cap / unitsPerEm).toFixed(4))}em`
}

/**
 * Returns the faces of the subsets of `family`, its fallback faces, and its
 * font stack.
 */
async function familyCss(family: FontFamily) {
	const subsets = await familySubsets(family)

	const metrics = await fromFile(family.source)

	const { fontFamily, fontFaces } = createFontStack([metrics, ...family.fallbacks], {
		fontFaceFormat: 'styleObject',
	})

	const faces = await Promise.all(
		subsets.map(async (subset) => face(subset, metrics.familyName, await faceUrl(subset))),
	)

	const fallbacks = fontFaces.map(({ '@font-face': face }) =>
		block('@font-face', {
			'font-family': quote(face.fontFamily ?? ''),
			src: quote(face.src ?? ''),
			...(face.ascentOverride && { 'ascent-override': face.ascentOverride }),
			...(face.descentOverride && { 'descent-override': face.descentOverride }),
			...(face.lineGapOverride && { 'line-gap-override': face.lineGapOverride }),
			...(face.sizeAdjust && { 'size-adjust': face.sizeAdjust }),
		}),
	)

	return {
		faces: [...faces, ...fallbacks],
		variable: family.variable,
		stack: `${quote(fontFamily)}, ${family.generic}`,
		cap: family.capHeight && ([family.capHeight, capHeight(metrics)] as const),
	}
}

/**
 * Returns the subset of the sans family that the table of text widths reads:
 * the code points of the `basic` and the `latin` subsets in one font.
 */
export async function textSubset(): Promise<FontSubset> {
	const subsets = await familySubsets(SANS)

	const named = (name: string) => {
		const subset = subsets.find((candidate) => candidate.name === name)

		if (!subset) throw new Error(`The source font of ${SANS.name} has no ${name} subset.`)

		return subset
	}

	const latin = named('latin')

	const codePoints = new Set([...named(EMBEDDED_SUBSET).codePoints, ...latin.codePoints])

	return { ...latin, codePoints: [...codePoints].toSorted((a, b) => a - b) }
}

/**
 * Returns the text of the table of text widths, from the `basic` and `latin`
 * subsets of the sans family ({@link textSubset}, {@link textMetrics}).
 */
export async function textMetricsSource(): Promise<string> {
	return textMetrics(await subsetBytes(await textSubset(), 'sfnt'))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	for (const subset of await fontSubsets()) await writeFile(subset.path, await subsetBytes(subset))

	await writeFile(FONTS_CSS, await fontsCss())

	await writeFile(TEXT_METRICS_TS, await textMetricsSource())

	execFileSync('biome', ['format', '--write', FONTS_CSS, TEXT_METRICS_TS], { stdio: 'inherit' })
}
