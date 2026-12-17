'use client'

import type { MouseEvent, RefObject } from 'react'
import { useCallback } from 'react'
import type { KeyboardSettled } from '../../hooks/use-keyboard-settled'
import { focusFromInput } from '../../primitives/focus/focus-from-input'

type ComboboxTriggerParams = {
	open: boolean
	close: () => void
	setOpen: (open: boolean) => void
	inputRef: RefObject<HTMLInputElement | null>
	/**
	 * Reads the lock of the combobox when a press occurs. A locked press does
	 * nothing: it does not toggle the menu, and it does not prevent the default.
	 */
	isLocked?: () => boolean
	/**
	 * Runs the open when the virtual keyboard stops its motion (`useKeyboardSettled`).
	 * The press focuses the input, and a tap then brings up the keyboard. A panel
	 * that opens before the keyboard is up takes its side from the space without
	 * the keyboard, and then jumps to the other side.
	 */
	keyboardSettled: KeyboardSettled
}

/**
 * Mouse-toggle handler for the combobox suffix affordance.
 *
 * @returns `{ onMouseDown, onFrameMouseDown }`. `onMouseDown` is for the suffix
 *   slot: it toggles the menu, and prevents the default to keep focus on the
 *   input. When it opens the menu, it focuses the input and selects its text, so
 *   the next keystroke replaces the display. The menu then opens when the
 *   keyboard stops its motion, as an open from the focus of the input does. A
 *   press while an open waits for the keyboard cancels that open, so a second
 *   tap stops the open that the first tap starts. `onFrameMouseDown` is for the
 *   control frame: it does the same for a press on the frame itself, and
 *   ignores a press on a child, which keeps its own handler.
 * @internal
 */
export function useComboboxTrigger({
	open,
	close,
	setOpen,
	inputRef,
	isLocked,
	keyboardSettled,
}: ComboboxTriggerParams) {
	const onMouseDown = useCallback(
		(event: MouseEvent<HTMLElement>) => {
			if (isLocked?.()) return

			event.preventDefault()

			if (open) {
				close()
			} else if (keyboardSettled.pending()) {
				keyboardSettled.cancel()
			} else {
				focusFromInput(inputRef.current)
				inputRef.current?.select()

				keyboardSettled.schedule(() => setOpen(true))
			}
		},
		[open, close, setOpen, inputRef, isLocked, keyboardSettled],
	)

	const onFrameMouseDown = useCallback(
		(event: MouseEvent<HTMLElement>) => {
			if (event.target === event.currentTarget) onMouseDown(event)
		},
		[onMouseDown],
	)

	return { onMouseDown, onFrameMouseDown }
}
