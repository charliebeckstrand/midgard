import { describe, expect, it } from 'vitest'
import { stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { narabi } from '../../recipes/kiso'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Overscroll boundary.
//
// A scroller of an overlay or of chrome contains its overscroll, and an in-flow
// scroller keeps the default (CONVENTIONS §5.17). An in-flow scroller that
// contains its overscroll catches each wheel that it cannot use, so the page
// does not scroll under the pointer. ColumnPicker did this until #4888.
//
// Thus each class or style that stops the scroll chain on the block axis has
// one home, `narabi.overscroll` (`recipes/kiso/narabi/overscroll.ts`). A
// scroller that contains its overscroll takes `overscroll.contain` through its
// kata, so each such scroller names the rule in its recipe. The inline axis is
// not in the rule: a rail that scrolls on the inline axis contains it
// (`omote.rail`), and a wheel on the block axis still scrolls the page.

const HOME = 'recipes/kiso/narabi/overscroll.ts'

/**
 * A stop of the scroll chain on the block axis: a Tailwind class on both axes
 * or on the block axis, a style property in an object or a script write, or a
 * CSS declaration or a `setProperty` call.
 */
const CHAIN_STOP = new RegExp(
	[
		String.raw`\boverscroll-(?:y-)?(?:contain|none)\b`,
		String.raw`\boverscrollBehavior(?:Y|Block)?\s*[:=]\s*['"](?:contain|none)['"]`,
		String.raw`\boverscroll-behavior(?:-y|-block)?['"]?\s*[:,]\s*['"]?(?:contain|none)\b`,
	].join('|'),
)

describe('overscroll boundary', () => {
	it('stops the scroll chain only through narabi.overscroll', () => {
		const violations: string[] = []

		walkSource(
			srcDir,
			(path, source) => {
				if (!/\.(?:ts|tsx|css)$/.test(path)) return

				const rel = srcRelative(path)

				if (rel === HOME) return

				if (CHAIN_STOP.test(stripSourceComments(source))) violations.push(rel)
			},
			new Set(['__tests__']),
		)

		expect(
			violations,
			`files that stop the scroll chain outside \`narabi.overscroll\` (an in-flow scroller keeps the default, CONVENTIONS §5.17; a scroller of an overlay or of chrome takes \`narabi.overscroll.contain\` through its kata):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('finds a stop of the scroll chain in its home', () => {
		expect(CHAIN_STOP.test(narabi.overscroll.contain)).toBe(true)
	})
})
