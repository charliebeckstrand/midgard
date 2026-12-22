import { isArrowKey, isHeldActivation } from '../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../utilities/modifier-keys'

/**
 * Whether `event` is a key that the keyboard sensor of dnd-kit reads for a move
 * or a drop. It tests the code, as the sensor does, because Option+Space types
 * another character on macOS.
 */
function movesDrag(event: KeyboardEvent): boolean {
	return event.code === 'Space' || event.code === 'Enter' || isArrowKey(event.code)
}

/**
 * Keeps the keys that are not for the drag on `element` from the document. The
 * keyboard sensor of dnd-kit moves on an arrow key and ends its drag on Enter
 * or Space, and it reads neither a repeat nor a modifier. Its listener is on the
 * document, and the React root can be the document too, so a React handler
 * comes too late.
 *
 * - An auto-repeat of Enter or Space does nothing, so its default is canceled.
 * - A chord of one of these keys with Ctrl, Meta, or Alt keeps its default,
 *   because it is for the browser. Tab still ends the drag with a modifier,
 *   because Option+Tab moves the focus in Safari.
 *
 * @returns The call that removes the listener.
 * @internal
 */
export function guardDragKeys(element: EventTarget): () => void {
	const listener = new AbortController()

	element.addEventListener(
		'keydown',
		(event) => {
			const press = event as KeyboardEvent

			if (hasBrowserModifier(press) && movesDrag(press)) press.stopPropagation()
			else if (isHeldActivation(press)) {
				press.preventDefault()

				press.stopPropagation()
			}
		},
		{ signal: listener.signal },
	)

	return () => listener.abort()
}
