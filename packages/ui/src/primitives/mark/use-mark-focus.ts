'use client'

import { useEffect } from 'react'
import { useMarkMotionReader } from './context'
import { alignHue, clearFocusMark, type MarkFocusState, moveFocusMark } from './mark-focus'
import type { MarkMotion } from './mark-springs'

/**
 * The listeners of each document, and the count of the callers that use them.
 * Each React root can have a root `UIProvider` of its own, but one document has
 * one focus, so one set of listeners runs while any caller is mounted.
 */
const listeners = new WeakMap<Document, { count: number; stop: () => void }>()

/** Starts the listeners of the focus mark in `doc`, and returns the function that stops them. */
function listen(doc: Document, motion: () => MarkMotion): () => void {
	const state: MarkFocusState = { ring: null, travel: null, focus: null, roving: false }

	// The last input decides where a focus came from: a press of a pointer comes
	// before the focus that it moves, and so does a key press. Tab moves the
	// focus between the widgets of the page, and a held key repeats faster than
	// a travel can follow, so neither roves. A menu that keeps Tab in its rows
	// moves the focus between them, but its Tab does not rove either, so each
	// Tab shows the ring at once.
	const handlePointerDown = () => {
		state.roving = false
	}

	const handleKeyDown = (event: KeyboardEvent) => {
		state.roving = event.key !== 'Tab' && !event.repeat
	}

	const handleFocusIn = (event: FocusEvent) => {
		if (event.target instanceof Element) moveFocusMark(state, event.target, motion())
	}

	// A focus that moves to another element fires `focusout` with that element
	// as its `relatedTarget`, and then `focusin`. A focus that leaves the page
	// or goes to no element has none.
	const handleFocusOut = (event: FocusEvent) => {
		if (event.relatedTarget === null) clearFocusMark(state)
	}

	// Each ring of the `halo` Focus setting turns its hue in phase with each
	// other ring, also a ring that no focus moves, such as the cursor of a list.
	const handleAnimationStart = (event: AnimationEvent) => {
		if (event.animationName === 'focus-hue' && event.target instanceof Element)
			alignHue(event.target)
	}

	doc.addEventListener('pointerdown', handlePointerDown, true)

	doc.addEventListener('keydown', handleKeyDown, true)

	doc.addEventListener('focusin', handleFocusIn)

	doc.addEventListener('focusout', handleFocusOut)

	doc.addEventListener('animationstart', handleAnimationStart, true)

	return () => {
		doc.removeEventListener('pointerdown', handlePointerDown, true)

		doc.removeEventListener('keydown', handleKeyDown, true)

		doc.removeEventListener('focusin', handleFocusIn)

		doc.removeEventListener('focusout', handleFocusOut)

		doc.removeEventListener('animationstart', handleAnimationStart, true)

		clearFocusMark(state)
	}
}

/**
 * Makes the focus ring of the document travel from the element that had the
 * keyboard focus to the element that has it, for a key that roves the focus in
 * one widget, such as an arrow in a tab list (`moveFocusMark`). Tab, a held
 * key, and a pointer move the CSS ring at once. At rest, each element paints its
 * own focus ring in CSS. While the ring travels, the CSS ring of the new
 * element stays clear, and a ring of the same width travels on the spring of
 * `Mark` (`moveFocusMark`). Thus with no script, before hydration, under
 * reduced motion, and under forced colors, the CSS ring shows as before. The
 * ring moves as the Mark motion setting of the reader tells
 * (`useMarkMotionReader`): with `'none'` it does not travel, and with
 * `'reduced'` it glides with no stretch. With the `halo` Focus setting, it
 * also keeps the hue of each ring in phase (`alignHue`).
 *
 * The root `UIProvider` calls it. A document has one set of listeners, also
 * when more than one root calls it.
 *
 * @param enabled - Whether the caller listens. A nested provider passes `false`.
 * @internal
 */
export function useMarkFocus(enabled: boolean): void {
	const motion = useMarkMotionReader()

	useEffect(() => {
		if (!enabled) return

		const entry = listeners.get(document)

		if (entry === undefined) listeners.set(document, { count: 1, stop: listen(document, motion) })
		else entry.count += 1

		return () => {
			const shared = listeners.get(document)

			if (shared === undefined) return

			shared.count -= 1

			if (shared.count > 0) return

			shared.stop()

			listeners.delete(document)
		}
	}, [enabled, motion])
}
