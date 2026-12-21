import { isPrimaryPress } from '../../utilities/primary-press'

/**
 * Calls `read` at each move of a drag that starts on a row of `element`, while
 * the pointer is at or above its top edge. The browser then scrolls `element`
 * toward its start, as it does for a selection of text.
 *
 * @param signal - Removes the listeners when it aborts.
 * @internal
 */
export function listenToDragPastTop(
	element: HTMLElement,
	read: () => void,
	signal: AbortSignal,
): void {
	let held = false

	const press = (event: PointerEvent) => {
		held = event.target !== element && isPrimaryPress(event)
	}

	const move = (event: PointerEvent) => {
		if (held && event.clientY <= element.getBoundingClientRect().top) read()
	}

	const release = () => {
		held = false
	}

	element.addEventListener('pointerdown', press, { signal })

	// A drag leaves the element, so the window hears the rest of it.
	window.addEventListener('pointermove', move, { capture: true, passive: true, signal })
	window.addEventListener('pointerup', release, { capture: true, signal })
	window.addEventListener('pointercancel', release, { capture: true, signal })
}
