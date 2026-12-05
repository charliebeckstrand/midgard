'use client'

import { useEffect } from 'react'
import { alignHue } from './focus-hue'

/**
 * The listeners of each document, and the count of the callers that use them.
 * Each React root can have a root `UIProvider` of its own, but one document has
 * one focus, so one set of listeners runs while any caller is mounted.
 */
const listeners = new WeakMap<Document, { count: number; stop: () => void }>()

/** Starts the listeners of the hue in `doc`, and returns the function that stops them. */
function listen(doc: Document): () => void {
	// The ring of the new focus shows in the frame of the focus, and its
	// `animationstart` comes one frame later. Thus the focus puts each turn in
	// phase at once, also a turn on a box around the focused element, such as a
	// row or the frame of a field.
	const handleFocusIn = () => alignHue(doc.documentElement)

	// A ring that no focus moves, such as the cursor of a list, also turns its
	// hue in phase with each other ring.
	const handleAnimationStart = (event: AnimationEvent) => {
		if (event.animationName === 'focus-hue' && event.target instanceof Element)
			alignHue(event.target)
	}

	doc.addEventListener('focusin', handleFocusIn)

	doc.addEventListener('animationstart', handleAnimationStart, true)

	return () => {
		doc.removeEventListener('focusin', handleFocusIn)

		doc.removeEventListener('animationstart', handleAnimationStart, true)
	}
}

/**
 * Keeps the hue of each focus ring of the document in phase with each other
 * ring, under the `halo` Focus setting (`alignHue`). Each ring paints itself
 * in CSS, and the focus ring moves at once to the element that takes the
 * focus.
 *
 * The root `UIProvider` calls it. A document has one set of listeners, also
 * when more than one root calls it.
 *
 * @param enabled - Whether the caller listens. A nested provider passes `false`.
 * @internal
 */
export function useFocusHue(enabled: boolean): void {
	useEffect(() => {
		if (!enabled) return

		const entry = listeners.get(document)

		if (entry === undefined) listeners.set(document, { count: 1, stop: listen(document) })
		else entry.count += 1

		return () => {
			const shared = listeners.get(document)

			if (shared === undefined) return

			shared.count -= 1

			if (shared.count > 0) return

			shared.stop()

			listeners.delete(document)
		}
	}, [enabled])
}
