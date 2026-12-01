import { join } from 'node:path'
import { sourceFiles } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { workspaceKey, workspaceRoot } from './roots'

// Drag-cursor boundary.
//
// During a drag, the cursor must stay the drag cursor when the pointer crosses
// an element that sets its own cursor. The rule of ui holds it, and
// `drag-cursor-boundary.test.ts` of ui gives the reason. This check holds the
// rule in the apps:
//
//   1. Each file that starts a drag calls the rule: `useDragCursor`,
//      `useDragCursorHold`, `holdDragCursor`, `useSortableContext`, or
//      `useSortableList`.
//
//   2. No file sets a cursor from script. A cursor that is not a drag cursor
//      comes from a class, which can read a data attribute that script sets.

/**
 * What starts a drag: a pointer capture, a pointer listener that tracks moves
 * past the element, a dnd-kit context, or the sensors that arm one.
 */
const DRAG_START =
	/\.setPointerCapture\??\.?\(|addEventListener\(\s*['"]pointermove['"]|<DndContext\b|\buseSortable(?:Context|Sensors)\(/

/** A call of the rule, directly or through the sortable setup that calls it. */
const CALLS_RULE =
	/\b(?:useDragCursor|useDragCursorHold|holdDragCursor|useSortableContext|useSortableList)\(/

/** A cursor that script sets: an inline style write, or an injected `!important` rule. */
const SCRIPTED_CURSOR = /\.style\.cursor\s*=|cursor:[^;'"`]*!important/

describe('drag-cursor boundary', () => {
	const files = sourceFiles([join(workspaceRoot, 'apps')], workspaceKey)

	it('holds the drag cursor through the rule for each drag', () => {
		const violations = [...files]
			.filter(([, code]) => DRAG_START.test(code) && !CALLS_RULE.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that start a drag without the drag-cursor rule (call \`useDragCursor\`, \`useDragCursorHold\`, or \`holdDragCursor\` from \`ui/hooks\`):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('sets no cursor from script', () => {
		const violations = [...files]
			.filter(([, code]) => SCRIPTED_CURSOR.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that set a cursor from script (hold a drag cursor through \`useDragCursor\`, or set a data attribute and give it the cursor in a class):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})
})
