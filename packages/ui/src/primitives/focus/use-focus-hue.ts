'use client'

import { useEffect } from 'react'
import { ROOT_FOCUS_AURORA_CLASS } from '../../core/focus/root'
import { alignHue } from './focus-hue'

/**
 * The listeners of each document, and the count of the callers that use them.
 * Each React root can have a root `UIProvider` of its own, but one document has
 * one focus, so one set of listeners runs while any caller is mounted.
 */
const listeners = new WeakMap<Document, { count: number; stop: () => void }>()

/** Starts the listeners of the hue in `doc`, and returns the function that stops them. */
function listen(doc: Document): () => void {
	// Only the `aurora` Focus setting turns the hue of a ring, so with each other
	// setting a focus reads no animation.
	const align = (element: Element) => {
		if (doc.documentElement.classList.contains(ROOT_FOCUS_AURORA_CLASS)) alignHue(element)
	}

	// The ring of the new focus shows in the frame of the focus, and its
	// `animationstart` comes one frame later. Thus the focus puts each turn in
	// phase at once, also a turn on a box around the focused element, such as a
	// row or the frame of a field.
	const handleFocusIn = () => align(doc.documentElement)

	// Each other ring that no focus moves, such as a ring that a row mounts
	// with, also turns its hue in phase with each other ring.
	const handleAnimationStart = (event: AnimationEvent) => {
		if (event.animationName === 'focus-hue' && event.target instanceof Element) align(event.target)
	}

	// A list that roves with `aria-activedescendant` moves no focus. Its roved
	// row (`data-active`) paints the ring, so the move of the attribute puts the
	// turn of the new row in phase before the next frame.
	const rove = new MutationObserver((records) => {
		for (const { target } of records) {
			if (target instanceof Element && target.hasAttribute('data-active')) align(target)
		}
	})

	doc.addEventListener('focusin', handleFocusIn)

	doc.addEventListener('animationstart', handleAnimationStart, true)

	rove.observe(doc.documentElement, { subtree: true, attributeFilter: ['data-active'] })

	return () => {
		rove.disconnect()

		doc.removeEventListener('focusin', handleFocusIn)

		doc.removeEventListener('animationstart', handleAnimationStart, true)
	}
}

/**
 * Keeps the hue of each focus ring of the document in phase with each other
 * ring, under the `aurora` Focus setting (`alignHue`). Each ring paints itself
 * in CSS. A new focus, and a new roved row (`data-active`), put the turn of
 * their ring in phase before the next frame.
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
