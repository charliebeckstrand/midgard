import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Panel focus return boundary.
//
// A disclosure panel can close while a control inside it has the focus. The
// panel then goes `inert`, or it leaves the tree, and the browser moves the
// focus to the body. The rule that gives the focus to the trigger has one home,
// `primitives/focus/use-panel-focus-return.ts`.
//
// Each file that renders a disclosure panel through `MountPresence` calls the
// rule.

/** The one file that owns the rule. */
const HOME = 'primitives/focus/use-panel-focus-return.ts'

/** A disclosure panel: an element that `MountPresence` holds. */
const RENDERS_PANEL = /<MountPresence\b/

/** A call of the rule. */
const CALLS_RULE = /\busePanelFocusReturn\(/

describe('panel focus return boundary', () => {
	const files = sourceFiles([srcDir], srcRelative)

	files.delete(HOME)

	it('gives the focus back through the rule for each disclosure panel', () => {
		const panels = [...files].filter(([, code]) => RENDERS_PANEL.test(code))

		const violations = panels.filter(([, code]) => !CALLS_RULE.test(code)).map(([key]) => key)

		expect(panels.length).toBeGreaterThan(0)

		expect(
			violations,
			`files that render a disclosure panel without the focus return (call \`usePanelFocusReturn\` from \`${HOME}\`, and put its ref on the panel):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
