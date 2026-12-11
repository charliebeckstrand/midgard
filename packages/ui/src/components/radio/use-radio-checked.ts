'use client'

import type { RefObject } from 'react'
import { useCallback, useSyncExternalStore } from 'react'

/** The listener of each radio that reads its checked state from its input. */
const listeners = new Set<() => void>()

/** The frame that reads the radios after a form reset. */
let frame = 0

/**
 * Tells each radio to read its input again. One call tells all of them, so
 * the radio that a press checks and the radio that the browser clears render
 * in one commit, and a `Mark` can travel from one to the other.
 */
function notify(): void {
	for (const listener of listeners) listener()
}

/**
 * Reads the radios after a change of a radio. The browser checks the radio
 * and clears the other radios of its name before it fires `input`. The event
 * is composed, so a radio in a shadow root reaches the document too.
 */
function handleInput(event: Event): void {
	const [target] = event.composedPath()

	if (target instanceof HTMLInputElement && target.type === 'radio') notify()
}

/**
 * Reads the radios after a form reset. The browser reverts the inputs after
 * the `reset` event, so the read waits one frame, as `useFormResetSync` does.
 * A canceled reset reverts nothing, so the read then changes nothing.
 */
function handleReset(): void {
	cancelAnimationFrame(frame)

	frame = requestAnimationFrame(notify)
}

/** Adds the listener of one uncontrolled radio, and the listeners of the document with the first one. */
function subscribe(listener: () => void): () => void {
	if (listeners.size === 0) {
		document.addEventListener('input', handleInput, true)

		document.addEventListener('reset', handleReset, true)
	}

	listeners.add(listener)

	return () => {
		listeners.delete(listener)

		if (listeners.size > 0) return

		document.removeEventListener('input', handleInput, true)

		document.removeEventListener('reset', handleReset, true)

		cancelAnimationFrame(frame)
	}
}

/** The subscription of a controlled radio: React gives its state, so it listens to nothing. */
const subscribeNothing = () => () => {}

/**
 * Whether a radio is checked, for the render. A controlled radio gives
 * `checked`. An uncontrolled radio reads its input after each change of a
 * radio and after each form reset, because the browser clears it with no
 * event when a different radio of its name is checked. Before the input
 * mounts, and on the server, it gives `defaultChecked`.
 *
 * @param input - The ref of the native input of the radio.
 * @param checked - The `checked` prop. A defined value makes the radio controlled.
 * @param defaultChecked - The `defaultChecked` prop.
 * @internal
 */
export function useRadioChecked(
	input: RefObject<HTMLInputElement | null>,
	checked: boolean | undefined,
	defaultChecked: boolean | undefined,
): boolean {
	const seed = checked ?? defaultChecked ?? false

	const read = useCallback(
		() => (checked === undefined ? (input.current?.checked ?? seed) : checked),
		[input, checked, seed],
	)

	const serverRead = useCallback(() => seed, [seed])

	return useSyncExternalStore(
		checked === undefined ? subscribe : subscribeNothing,
		read,
		serverRead,
	)
}
