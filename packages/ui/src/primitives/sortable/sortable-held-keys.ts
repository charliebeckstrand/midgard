import { isHeldActivation } from '../../utilities/keyboard-navigation'

/**
 * Cancels each auto-repeat of Enter and Space on `element`, and keeps it from
 * the document. The keyboard sensor of dnd-kit ends its drag on one of these
 * keys, and reads no repeat. Its listener is on the document, and the React
 * root can be the document too, so a React handler comes too late.
 *
 * @returns The call that removes the listener.
 * @internal
 */
export function cancelHeldKeys(element: EventTarget): () => void {
	const listener = new AbortController()

	element.addEventListener(
		'keydown',
		(event) => {
			if (!isHeldActivation(event as KeyboardEvent)) return

			event.preventDefault()

			event.stopPropagation()
		},
		{ signal: listener.signal },
	)

	return () => listener.abort()
}
