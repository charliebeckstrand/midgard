// @vitest-environment node

import { readdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { fromFile } from '@capsizecss/unpack/fs'
import { assert, describe, expect, it } from 'vitest'
import {
	FAMILIES,
	FIRST_SUBSET,
	FONTS_CSS,
	fontSubsets,
	fontsCss,
	SANS,
	sourceCodePoints,
	subsetBytes,
	TEXT_METRICS_TS,
	textMetricsSource,
} from '../../../scripts/fonts/build'

// `pnpm fonts` writes the font files of ui and `src/fonts/fonts.css` from the
// source fonts. The font files are subsets of the source fonts. The stylesheet
// gives a face for each subset, the fallback faces, and the font stacks. A
// change to a source font or to the script that does not run the script leaves
// files that do not agree with the source fonts. Then the fallback metrics can
// be wrong, or the swap to the font moves the layout.

/** Returns the text with all white space removed. */
function compact(text: string) {
	return text.replace(/\s+/g, '')
}

describe('fonts.css', () => {
	// White space does not count, because Biome formats the file.
	it('agrees with the source font', async () => {
		expect(
			compact(readFileSync(FONTS_CSS, 'utf8')),
			'run `pnpm -F ui fonts` to write fonts.css from the source fonts',
		).toBe(compact(await fontsCss()))
	})
})

describe('the table of text widths', () => {
	// White space does not count, because Biome formats the file.
	it('agrees with the latin subset of the sans family', async () => {
		expect(
			compact(readFileSync(TEXT_METRICS_TS, 'utf8')),
			'run `pnpm -F ui fonts` to write the table of text widths',
		).toBe(compact(await textMetricsSource()))
	})
})

describe('font files', () => {
	it('are the subsets that `pnpm fonts` writes', async () => {
		const subsets = await fontSubsets()

		const files = readdirSync(dirname(FONTS_CSS)).filter((file) => file.endsWith('.woff2'))

		expect(
			files.toSorted(),
			'run `pnpm -F ui fonts` to write the font files, and remove each file that it does not write',
		).toEqual(subsets.map((subset) => subset.file).toSorted())

		for (const subset of subsets) {
			const bytes = await subsetBytes(subset)

			expect(readFileSync(subset.path).equals(bytes), `${subset.file} is not current`).toBe(true)
		}
	})

	it.each(FAMILIES.map((family) => [family.name, family] as const))(
		'hold each code point of the source font of %s',
		async (_, family) => {
			const held = new Set(
				(await fontSubsets())
					.filter((subset) => subset.family === family)
					.flatMap((subset) => subset.codePoints),
			)

			expect(
				(await sourceCodePoints(family)).filter((point) => !held.has(point)),
				'give each code point of the source font to a subset in scripts/fonts/build.ts, then run `pnpm -F ui fonts`',
			).toEqual([])
		},
	)

	// The fallback faces take their metrics from the source font. The provider
	// preloads the latin subset of the sans family, which most text uses, so its
	// metrics must be the same.
	it('give the latin subset of the sans family the metrics of the source font', async () => {
		const latin = (await fontSubsets()).find(
			(subset) => subset.family === SANS && subset.name === FIRST_SUBSET,
		)

		assert(latin, 'The source font of the sans family has no latin subset.')

		expect(
			await fromFile(latin.path),
			'keep the metrics of the source font in the latin subset of the sans family, then run `pnpm -F ui fonts`',
		).toEqual(await fromFile(SANS.source))
	})
})
