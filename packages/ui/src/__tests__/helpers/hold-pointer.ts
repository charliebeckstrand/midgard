import { fireEvent } from '@testing-library/react'

/** A pointer that is still down. The case moves it and asserts on it, then lets it go. */
export type HeldPointer = {
	/** Moves the pointer. The move goes to the node of the press, as a captured pointer does. */
	move: (init: PointerEventInit) => void
	/** Lifts the pointer on the node of the press. */
	release: (init?: PointerEventInit) => void
}

/**
 * Presses a pointer on `node` and keeps it down.
 *
 * A drag that captures its pointer gets each later move and the release on the
 * node that it captured. The stub of the pointer capture
 * (`setup/jsdom-stubs.ts`) sends no event to the node that it captured, so the
 * moves and the release go to `node` itself. The press is a primary mouse press
 * with the pointer id 1, unless `init` states its own.
 *
 * @param node - The node that the press lands on.
 * @param init - Pointer state for the press. The moves and the release keep its pointer.
 * @returns The held pointer.
 *
 * @example
 * ```typescript
 * const held = holdPointer(handle, { clientX: 200 })
 *
 * held.move({ clientX: 240 })
 *
 * expect(handle).toHaveAttribute('data-resizing')
 *
 * held.release()
 * ```
 */
export function holdPointer(node: Element, init: PointerEventInit = {}): HeldPointer {
	const press: PointerEventInit = {
		pointerId: 1,
		pointerType: 'mouse',
		isPrimary: true,
		button: 0,
		...init,
	}

	const pointer = { pointerId: press.pointerId, pointerType: press.pointerType, isPrimary: true }

	let last: PointerEventInit = press

	fireEvent.pointerDown(node, press)

	return {
		move: (at) => {
			last = { ...last, ...pointer, ...at }

			fireEvent.pointerMove(node, last)
		},
		release: (at = {}) => {
			fireEvent.pointerUp(node, { ...last, ...pointer, ...at })
		},
	}
}
