// @vitest-environment node

import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { isSourceFile, stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { STANDARD_FONT_FILES, WASM_FILES } from '../../components/pdf-viewer/pdf-viewer-binary-data'
import { CMAP_FILES } from '../../components/pdf-viewer/pdf-viewer-cmap-files'
import { parseImports } from '../helpers/source-imports'
import { collectPatternViolations, srcDir, srcRelative } from '../helpers/walk-source'

// The viewer gives pdf.js a URL for each file that pdf.js loads at run time. A new version of
// `pdfjs-dist` can add, remove or rename a file. Then pdf.js asks for a file that has no URL,
// and the image or the text that needs it does not render. These cases hold the map equal to
// the package.

/** The root directory of the installed `pdfjs-dist`. */
const PDFJS = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))

/** The files of `directory` in `pdfjs-dist` whose names match `pattern`, sorted. */
function listFiles(directory: string, pattern: RegExp): string[] {
	return readdirSync(join(PDFJS, directory))
		.filter((name) => pattern.test(name))
		.sort()
}

describe('the bundled pdf.js files', () => {
	it('has each wasm decoder that the worker loads', () => {
		const worker = readFileSync(join(PDFJS, 'legacy/build/pdf.worker.mjs'), 'utf8')

		const decoders = [...worker.matchAll(/\b_filename = "([^"]+\.wasm)"/g)].map(([, name]) => name)

		expect(
			Object.keys(WASM_FILES).sort(),
			'give WASM_FILES a URL for each wasm decoder of this pdfjs-dist, and no other',
		).toEqual(decoders.sort())
	})

	it('has each standard font that the worker loads beside the system fonts', () => {
		const worker = readFileSync(join(PDFJS, 'legacy/build/pdf.worker.mjs'), 'utf8')

		// The worker skips each other standard font when `useSystemFonts` is on, its default.
		expect(
			worker,
			'the pdfjs-dist worker no longer skips the standard fonts when it uses the system fonts. Check which fonts it loads, and update STANDARD_FONT_FILES and this case',
		).toContain('if (this.options.useSystemFonts && name !== "Symbol" && name !== "ZapfDingbats")')

		const files = [...worker.matchAll(/\bt\.(?:Symbol|ZapfDingbats) = "([^"]+\.pfb)"/g)].map(
			([, name]) => name,
		)

		expect(
			Object.keys(STANDARD_FONT_FILES).sort(),
			'give STANDARD_FONT_FILES a URL for each standard font that this pdfjs-dist loads, and no other',
		).toEqual(files.sort())
	})

	it('has each packed CMap', () => {
		expect(
			Object.keys(CMAP_FILES).sort(),
			'give CMAP_FILES a URL for each packed CMap of this pdfjs-dist, and no other',
		).toEqual(listFiles('cmaps', /\.bcmap$/))
	})

	it('points each file name at the same file in its directory', () => {
		const lists = { wasm: WASM_FILES, standard_fonts: STANDARD_FONT_FILES, cmaps: CMAP_FILES }

		for (const [directory, files] of Object.entries(lists)) {
			for (const [name, url] of Object.entries(files)) {
				expect(
					url.href,
					`point ${name} at the file of the same name in pdfjs-dist/${directory}`,
				).toMatch(new RegExp(`/pdfjs-dist/${directory}/${name}$`))
			}
		}
	})

	it('loads only the legacy build', () => {
		// The modern build calls new built-ins with no fallback, far above the floor in
		// `.browserslistrc`. Each module of the modern build outside `legacy/` has a legacy twin.
		// A bare `pdfjs-dist` resolves to the modern build, so only a type can come from it.
		// The browser test of the floor cannot hold this rule, because the pinned Chromium has the
		// new built-ins.
		const violations = collectPatternViolations({
			dir: srcDir,
			stripComments: true,
			patterns: [
				{ label: 'modern build', regex: /['"]pdfjs-dist\/(?!legacy\/)[^'"]*\.mjs['"]/g },
				{
					label: 'dynamic import of the modern build',
					regex: /\bimport\(['"]pdfjs-dist['"]\)(?!\.[A-Z])/g,
				},
			],
		})

		walkSource(srcDir, (file, content) => {
			if (!isSourceFile(file)) return

			for (const { specifier, runtime } of parseImports(stripSourceComments(content))) {
				if (runtime && specifier === 'pdfjs-dist') {
					violations.push(`${srcRelative(file)} → runtime import of the modern build`)
				}
			}
		})

		expect(
			violations,
			'import pdfjs-dist/legacy/…, because the modern build calls built-ins above the browser floor. A bare pdfjs-dist can give only a type',
		).toEqual([])
	})
})
