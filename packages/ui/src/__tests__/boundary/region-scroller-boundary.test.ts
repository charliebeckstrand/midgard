import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Region-scroller boundary.
//
// A long list in a scroll region windows its rows over the scroller of the
// region, such as the body of a sheet. The rule that finds that scroller has
// one home, `findRegionScroller` in `primitives/virtual/context.ts`. A box in
// the region that scrolls on its own holds the list in place of the region.
//
// List held the rule, and ChatActivity needed it too. A second copy can drift:
// it can miss the inner scroller, and window the rows over the wrong box. So
// no file but the home reads `data-scroll-region` from script. A class can
// still select it, because a selector of the kata does not find a scroller.

/** The one file that owns the rule. */
const HOME = 'primitives/virtual/context.ts'

/** A read of the region marker from script: `closest`, `querySelector`, or `matches`. */
const SCRIPT_READ =
	/\b(?:closest|querySelector(?:All)?|matches)\s*(?:<[^>]*>)?\(\s*['"`][^'"`]*\[data-scroll-region\]/

describe('region-scroller boundary', () => {
	const files = sourceFiles([srcDir], srcRelative)

	it('finds the scroller of a scroll region only in the home', () => {
		const violations = [...files]
			.filter(([key, code]) => key !== HOME && SCRIPT_READ.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that read \`data-scroll-region\` from script (call \`findRegionScroller\` from \`${HOME}\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('keeps the rule in the home', () => {
		expect(SCRIPT_READ.test(files.get(HOME) ?? '')).toBe(true)
	})
})
