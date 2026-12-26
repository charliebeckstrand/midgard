import { describe, expect, it } from 'vitest'
import { sourceFiles } from '../../../scripts/source/walk'
import { srcDir, srcRelative } from '../helpers/walk-source'

// Drag-cursor boundary.
//
// During a drag, the cursor must stay the drag cursor when the pointer crosses an
// element that sets its own cursor: a link, a field, a sibling handle. The
// element under the pointer decides the cursor, and pointer capture does not
// repair this in each browser. The rule has one home, `hooks/use-drag-cursor.ts`.
// It injects one universal `!important` rule for the span of the drag.
//
// Before, four drags called the rule and the others each kept a local fix or
// none. Two rules keep the one source of truth:
//
//   1. Each file that starts a drag calls the rule: `useDragCursor`,
//      `useDragCursorHold`, `holdDragCursor`, `useSortableContext`, which calls
//      it for each dnd-kit context, or `useSortableList` or `useSortableContainers`, which build on it. A file on DELEGATED starts the drag, and the
//      reason names the file that holds the cursor for it.
//
//   2. No file but the home writes a cursor rule for the page or sets a cursor
//      from script. A cursor that is not a drag cursor comes from a class, which
//      can read a data attribute that script sets.

/** The one file that owns the rule. */
const HOME = 'hooks/use-drag-cursor.ts'

/**
 * What starts a drag: a pointer capture, a pointer listener that tracks moves
 * past the element, a dnd-kit context, or the sensors that arm one.
 */
const DRAG_START =
	/\.setPointerCapture\??\.?\(|addEventListener\(\s*['"]pointermove['"]|<DndContext\b|\buseSortable(?:Context|Sensors)\(/

/** A call of the rule, directly or through the sortable setup that calls it. */
const CALLS_RULE =
	/\b(?:useDragCursor|useDragCursorHold|holdDragCursor|useSortableContext|useSortableList|useSortableContainers)\(/

/** A cursor that script sets: an inline style write, or an injected `!important` rule. */
const SCRIPTED_CURSOR = /\.style\.cursor\s*=|cursor:[^;'"`]*!important/

/** Files that start a drag and leave the cursor to another file, each with the reason. */
const DELEGATED: Record<string, string> = {
	'primitives/sortable/use-sortable-sensors.ts':
		'defines the sensors; useSortableContext holds the cursor',
	'modules/dashboard/dashboard.tsx':
		'renders the context; useDashboardDrag holds the cursor from the drag gesture in the store',
	'components/file-upload/file-upload-grid.tsx':
		'renders the context; useFileUploadGridReorder holds the cursor through useSortableList',
	'modules/chat/chat-drag-past-top.ts':
		'follows a selection of text, whose cursor the browser sets; nothing moves with the pointer',
	'hooks/use-hover-across-scroll.ts':
		'tracks the hover through a scroll; no press is held, so no drag starts',
}

describe('drag-cursor boundary', () => {
	const files = sourceFiles([srcDir], srcRelative)

	files.delete(HOME)

	const starts = [...files].filter(([, code]) => DRAG_START.test(code))

	it('holds the drag cursor through the rule for each drag', () => {
		const violations = starts
			.filter(([key, code]) => !CALLS_RULE.test(code) && !(key in DELEGATED))
			.map(([key]) => key)

		expect(
			violations,
			`files that start a drag without the drag-cursor rule (call \`useDragCursor\`, \`useDragCursorHold\`, or \`holdDragCursor\` from \`hooks/use-drag-cursor\`, or list the file in DELEGATED with the file that holds the cursor for it):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('sets a cursor from script only in the rule', () => {
		const violations = [...files]
			.filter(([, code]) => SCRIPTED_CURSOR.test(code))
			.map(([key]) => key)

		expect(
			violations,
			`files that set a cursor from script (hold a drag cursor through \`useDragCursor\`, or set a data attribute and give it the cursor in the kata):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('lists only files that still need an entry', () => {
		const delegated = new Set(
			starts.filter(([, code]) => !CALLS_RULE.test(code)).map(([key]) => key),
		)

		const stale = Object.keys(DELEGATED).filter((key) => !delegated.has(key))

		expect(stale, `entries that no longer apply:\n  ${stale.join('\n  ')}`).toEqual([])
	})
})
