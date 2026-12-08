import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Direction variant boundary.
//
// A rule for one direction of the text has one home: the `rtl` and `ltr`
// variants of `core/direction/variants.ts`, and `directionRules` for a plugin
// that writes its own CSS. These read the nearest `dir` attribute through
// `:dir()`. A selector that reads `[dir="rtl"] *` also matches a
// left-to-right box inside a right-to-left box, and a `:dir()` rule written by
// hand needs the fallback for Chrome 111 to 119. Thus no other file writes
// `:dir(` or a `[dir="rtl"]` or `[dir="ltr"]` selector.

/** The one file that owns the rule. */
const HOME = 'core/direction/variants.ts'

/**
 * The files that write the rule as a CSS string, which `directionRules` cannot
 * give. Each one writes the same rules as the home.
 */
const EXEMPT = new Set([
	// The first-paint rules of the docs sidebar, written into the server markup.
	'docs/app/section-marks.ts',
])

/** A selector that reads the direction of the text. */
const DIRECTION_SELECTOR = /:dir\(|\[dir=["']?(?:rtl|ltr)/

describe('direction variant boundary', () => {
	it('writes a direction selector only through the direction variants', () => {
		const violations = [...sourceFiles([srcDir], srcRelative)]
			.filter(([key, code]) => key !== HOME && !EXEMPT.has(key) && DIRECTION_SELECTOR.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that write a direction selector (use the \`rtl:\` or \`ltr:\` variant, or \`directionRules\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
