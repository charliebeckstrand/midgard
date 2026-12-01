import { join } from 'node:path'
import { sourceFiles } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { workspaceKey, workspaceRoot } from './roots'

// Inline-scroll boundary.
//
// A box that scrolls on the inline axis hides content past its edge, and each
// such box shows the overflow indicator of ui. `inline-scroll-boundary.test.ts`
// of ui gives the rule. This check holds it in the apps:
//
//   1. No file writes `overflow-x-auto`, `overflow-x-scroll`, or
//      `scroll-fade-inline`. A scroller of the inline axis is a part of ui.
//
//   2. No file reads or writes a scroll edge attribute: `data-overflow-start`
//      or `data-overflow-end` on the inline axis, `data-overflow-above` or
//      `data-overflow-below` on the block axis. A script stamps such an
//      attribute after the first paint, so a style that keys off it arrives
//      late, and the reader sees it appear.

/** A class or a style that scrolls on the inline axis alone, or the inline edge fade. */
const INLINE_SCROLL =
	/\boverflow-x-(?:auto|scroll)\b|\boverflowX:\s*['"](?:auto|scroll)['"]|\bscroll-fade-inline\b/

/** A scroll edge attribute, as an attribute or as a Tailwind variant. */
const EDGE_ATTRIBUTE = /\bdata-overflow-(?:start|end|above|below)\b/

describe('inline-scroll boundary', () => {
	const files = sourceFiles([join(workspaceRoot, 'apps')], workspaceKey)

	it('scrolls on the inline axis only in ui', () => {
		const violations = [...files].filter(([, code]) => INLINE_SCROLL.test(code)).map(([key]) => key)

		expect(
			violations,
			`files that scroll on the inline axis outside ui (use a part of ui that scrolls):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('keys no style off a script-stamped scroll edge', () => {
		const violations = [...files]
			.filter(([, code]) => EDGE_ATTRIBUTE.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that read or write a \`data-overflow-*\` scroll edge attribute (ui draws the edge fade in CSS, with no attribute):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
