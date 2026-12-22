import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Virtual-scroll-margin boundary (CONVENTIONS.md §3.10).
//
// A windowed list that does not own its scroller measures where it starts in
// the scroll content, and measures again when a box above it resizes. The
// measure has one home, `useVirtualScrollMargin`.
//
// List, ChatActivity, and VirtualOptions each held a copy. A copy can drift: it
// can miss an ancestor, and place the rows by an old margin. So no file but the
// home calls `observeAncestors`. The Grid owns its scroller and observes its
// table, so it reads `readScrollMargin` on its own.

/** The one file that owns the measure. */
const HOME = 'primitives/virtual/use-virtual-scroll-margin.ts'

/** The file that defines `observeAncestors`. */
const DEFINITION = 'utilities/scroll-margin.ts'

const CALL = /\bobserveAncestors\s*\(/

describe('virtual-scroll-margin boundary', () => {
	const files = sourceFiles([srcDir], srcRelative)

	it('observes the ancestors of a windowed list only in the home', () => {
		const violations = [...files]
			.filter(([key, code]) => key !== HOME && key !== DEFINITION && CALL.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that call \`observeAncestors\` (call \`useVirtualScrollMargin\` from \`${HOME}\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('keeps the measure in the home', () => {
		expect(CALL.test(files.get(HOME) ?? '')).toBe(true)
	})
})
