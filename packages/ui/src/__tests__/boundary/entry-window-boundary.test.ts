import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Entry-window boundary (CONVENTIONS.md §3.10).
//
// The CSS entry of a mark acts only in the entry window of its group: the
// `data-entry` attribute that `useEntryWindow` writes, and closes when the
// entry lands. `hooks/use-entry-window.ts` is the one home of the window. So
// no other source file writes the attribute or reads the support of
// `@starting-style`, and each reader of the hook is on the list below.

/** The one file that owns the window. */
const HOME = 'hooks/use-entry-window.ts'

/** Each file that calls `useEntryWindow`, with the marks that it enters. */
const READERS: Record<string, string> = {
	'modules/chart/engine/use-chart-entry.ts': 'the groups of the marks of a chart',
	'components/sparkline/sparkline-entry.tsx': 'the marks of an animated sparkline',
	'modules/map/map-entry.tsx': 'the marks of an animated map',
	'modules/map/map-regions.tsx': 'the color wash of the regions of an animated map',
}

/**
 * A write of the attribute (a JSX prop or an object key with a value of its
 * own, a call by name, or the `dataset` key), or the read of the support of
 * `@starting-style`. A group that passes on the attribute of its window, as
 * `data-entry={entryProps['data-entry']}`, writes no copy.
 */
const COPY =
	/(?<![\w-])data-entry['"]?\s*[=:](?!\s*\{?[\w.]+\[['"]data-entry['"]\])|Attribute\(\s*['"]data-entry['"]|dataset\.entry\b|CSSStartingStyleRule/

/** A call of the hook. */
const CALL = /\buseEntryWindow\(/

/** The files whose code matches `pattern`, minus the home. */
function filesMatching(pattern: RegExp): string[] {
	const files: string[] = []

	for (const [file, code] of sourceFiles([srcDir], srcRelative)) {
		if (file !== HOME && pattern.test(code)) files.push(file)
	}

	return files.sort()
}

describe('entry-window boundary', () => {
	it('finds each spelling of a copy of the window', () => {
		expect(COPY.test(`<g data-entry="" />`)).toBe(true)

		expect(COPY.test(`{ 'data-entry': '' }`)).toBe(true)

		expect(COPY.test(`'CSSStartingStyleRule' in window`)).toBe(true)

		expect(COPY.test(`el.toggleAttribute('data-entry', true)`)).toBe(true)

		expect(COPY.test(`el.dataset.entry = ''`)).toBe(true)

		expect(COPY.test(`'motion-safe:in-data-entry:starting:opacity-0!'`)).toBe(false)

		expect(COPY.test(`<g data-entry={entryProps['data-entry']} />`)).toBe(false)
	})

	it('keeps the window in its home', () => {
		expect(
			filesMatching(COPY),
			'files that write their own entry window (call `useEntryWindow` from `hooks/use-entry-window.ts`)',
		).toEqual([])
	})

	it('lists each reader of the window', () => {
		expect(
			filesMatching(CALL),
			'files that call `useEntryWindow` (add each new reader to READERS)',
		).toEqual(Object.keys(READERS).sort())
	})
})
