import { describe, expect, it } from 'vitest'
import { stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Page-rows boundary.
//
// PageUp and PageDown move the rows that fit in the scrollport, less one row.
// The count has one home, `pageRows` in `utilities/keyboard-navigation.ts`.
// `useA11yRoving` applies it with its `paging` option. Before, Grid and
// ColumnPicker each wrote their own copy, and the option panels did not page.
//
// So no source file writes the count by hand: a `Math.floor` of a division,
// less one, held at one or more by `Math.max(1, …)`.

/** The one file that owns the count. */
const HOME = 'utilities/keyboard-navigation.ts'

/** `Math.max(1, Math.floor(a / b) - 1)`, with any spacing and line breaks. */
const PAGE_COUNT = /Math\.max\(\s*1\s*,\s*Math\.floor\([^;]*?\/[^;]*?\)\s*-\s*1\s*,?\s*\)/

/** Every source file, the docs site included, that writes the count by hand. */
function countFiles(): string[] {
	const files: string[] = []

	walkSource(srcDir, (path, source) => {
		if (!/\.(?:tsx?|mts|cts)$/.test(path)) return

		const rel = srcRelative(path)

		if (rel === HOME) return

		// Prose that names the count is not a use of it.
		if (PAGE_COUNT.test(stripSourceComments(source))) files.push(rel)
	})

	return files
}

describe('page-rows boundary', () => {
	it('finds each spelling of the count', () => {
		expect(PAGE_COUNT.test('Math.max(1, Math.floor(viewport / rowHeight) - 1)')).toBe(true)

		expect(
			PAGE_COUNT.test('Math.max(\n\t1,\n\tMath.floor((list?.clientHeight ?? 0) / row) - 1,\n)'),
		).toBe(true)

		expect(PAGE_COUNT.test('Math.max(1, Math.floor(length / slot))')).toBe(false)

		expect(PAGE_COUNT.test('Math.max(1, Math.floor(max) || 1)')).toBe(false)
	})

	it('routes every page count through `pageRows`', () => {
		const violations = countFiles()

		expect(
			violations,
			`files that count the rows of a page by hand (call \`pageRows\` from \`utilities/keyboard-navigation\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
