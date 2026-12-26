import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { stripSourceComments, walkSource } from '../../../scripts/source/walk'
import { hannou, iro } from '../../recipes/kiso'
import { shippedLayers, srcDir, srcRelative } from '../helpers/walk-source'

// Grab-cursor boundary.
//
// A surface the reader drags takes its cursors from `hannou.grab.default`, or from
// `hannou.grab.hold` when a touch drags it after a hold. The rules lived
// in ten places, each slightly different: some closed the hand on `:active`,
// some on `data-dragging`, and two grips never closed it or never set
// `touch-none`.
//
// Three rules keep the one source of truth:
//
//   1. No file but `recipes/kiso/hannou/cursor.ts` spells `cursor-grab`, which
//      also matches `cursor-grabbing`.
//
//   2. Each bundle closes the hand on `data-dragging`, never on `:active`. A
//      right-click presses an element into `:active` too, and a context menu
//      that swallows the `pointerup` leaves an `:active` cursor stuck closed.
//
//   3. Each bundle shows `not-allowed` on a disabled surface, and reads the
//      native `:disabled` and `data-disabled`, so no reader adds the cursor.

const SCAN_ROOTS = shippedLayers.map((layer) => join(srcDir, layer))

/** The one file that spells the grab cursors. */
const HOME = 'recipes/kiso/hannou/cursor.ts'

const GRAB_CURSOR = /\bcursor-grab/

describe('grab-cursor boundary', () => {
	it('spells the grab cursors only in hannou', () => {
		const violations: string[] = []

		for (const root of SCAN_ROOTS) {
			walkSource(root, (path, source) => {
				if (!/\.(?:tsx?|mts|cts)$/.test(path)) return

				const rel = srcRelative(path)

				if (rel === HOME) return

				// Prose that names the class is not a use of it.
				if (GRAB_CURSOR.test(stripSourceComments(source))) violations.push(rel)
			})
		}

		expect(
			violations,
			`files spelling a grab cursor (spread \`hannou.grab.default\` instead):\n  ${violations.join('\n  ')}`,
		).toEqual([])
	})

	it('closes the hand on data-dragging, never on :active', () => {
		const classes = hannou.grab.default.join(' ').split(/\s+/)

		expect(classes, `close the hand on data-dragging in hannou.grab.default (${HOME})`).toContain(
			'data-dragging:cursor-grabbing',
		)

		expect(
			classes.filter((name) => name.startsWith('active:')),
			`close the hand on data-dragging, and not on :active, in hannou.grab.default (${HOME})`,
		).toEqual([])

		expect(
			classes,
			`keep touch-none in hannou.grab.default (${HOME}), so a touch drags and does not scroll`,
		).toContain('touch-none')
	})

	it('keeps the scroll of the page on a surface that a touch holds first', () => {
		expect(
			hannou.grab.default,
			`build hannou.grab.default from hannou.grab.hold and touch-none (${HOME})`,
		).toEqual([...hannou.grab.hold, 'touch-none'])
	})

	it('shows not-allowed on a disabled surface in each spelling of disabled', () => {
		const classes = hannou.grab.default.join(' ').split(/\s+/)

		expect(
			classes,
			`keep not-allowed for both spellings of disabled in hannou.grab.default (${HOME})`,
		).toEqual(
			expect.arrayContaining(['disabled:cursor-not-allowed', 'data-disabled:cursor-not-allowed']),
		)
	})

	it('stops a long press on iOS from selecting text or showing the callout', () => {
		const classes = hannou.grab.default.join(' ').split(/\s+/)

		expect(
			classes,
			`keep the iOS long-press guards in hannou.grab.default (${HOME}): no text selection and no callout`,
		).toEqual(
			expect.arrayContaining(['select-none', '**:select-none', '[-webkit-touch-callout:none]']),
		)
	})

	it('gives a drag grip the drag rules, the muted ink, and the hover and open ink of fg', () => {
		expect(
			hannou.grab.grip,
			`build hannou.grab.grip from the muted ink, the hover and open ink of fg, and hannou.grab.default (${HOME})`,
		).toEqual(
			expect.arrayContaining([
				...iro.text.muted,
				...hannou.fg.hover,
				...hannou.fg.open,
				...hannou.grab.default,
			]),
		)
	})

	it('holds the hover foreground off a part that is disabled in either spelling', () => {
		for (const name of hannou.fg.hover.join(' ').split(/\s+/)) {
			expect(
				name,
				'gate each class of hannou.fg.hover with hover:not-disabled:not-data-disabled:, so a disabled part shows no hover',
			).toContain('hover:not-disabled:not-data-disabled:')
		}
	})
})
