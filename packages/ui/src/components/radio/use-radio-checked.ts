'use client'

import type { RefObject } from 'react'
import { useCallback, useSyncExternalStore } from 'react'
import { noopSubscribe } from '../../utilities/noop'

/** The listener of each radio that reads its checked state from its input. */
const listeners = new Set<() => void>()

/** The frame that reads the radios after a form reset. */
let frame = 0

/** The task that reads the radios after a click on a radio. */
let task: ReturnType<typeof setTimeout> | undefined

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
	if (isRadioEvent(event)) notify()
}

/**
 * Reads the radios in the task after a click on a radio. A click that a
 * handler cancels checks the radio while the click dispatches, and the browser
 * then checks the old radio again with no event. A render during the dispatch
 * reads the radio that the click checked, so the read after the task paints
 * the disc at the radio that the browser keeps.
 */
function handleClick(event: Event): void {
	if (!isRadioEvent(event)) return

	clearTimeout(task)

	task = setTimeout(notify)
}

/** Whether the target of `event` is a radio input, also in a shadow root. */
function isRadioEvent(event: Event): boolean {
	const [target] = event.composedPath()

	return target instanceof HTMLInputElement && target.type === 'radio'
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

		document.addEventListener('click', handleClick, true)

		document.addEventListener('reset', handleReset, true)
	}

	listeners.add(listener)

	return () => {
		listeners.delete(listener)

		if (listeners.size > 0) return

		document.removeEventListener('input', handleInput, true)

		document.removeEventListener('click', handleClick, true)

		document.removeEventListener('reset', handleReset, true)

		cancelAnimationFrame(frame)

		clearTimeout(task)
	}
}

/**
 * Whether a radio is checked, for the render. A controlled radio gives
 * `checked`. An uncontrolled radio reads its input after each change of a
 * radio, after each click on a radio, and after each form reset, because the
 * browser clears it with no event when a different radio of its name is
 * checked. Before the input mounts, and on the server, it gives
 * `defaultChecked`.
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

	// A controlled radio listens to nothing, because React gives its state.
	return useSyncExternalStore(checked === undefined ? subscribe : noopSubscribe, read, serverRead)
}
