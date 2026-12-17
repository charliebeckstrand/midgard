'use client'

import type { MouseEvent, RefObject } from 'react'
import { useCallback } from 'react'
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
	 * The press focuses the input, and on a touch device that brings up the
	 * keyboard. A panel that opens before the keyboard is up takes its side from
	 * the space without the keyboard, and then jumps to the other side.
	 */
	keyboardSettled: (callback: () => void) => void
}

/**
 * Mouse-toggle handler for the combobox suffix affordance.
 *
 * @returns `{ onMouseDown, onFrameMouseDown }`. `onMouseDown` is for the suffix
 *   slot: it toggles the menu, and prevents the default to keep focus on the
 *   input. When it opens the menu, it focuses the input and selects its text, so
 *   the next keystroke replaces the display. The menu then opens when the
 *   keyboard stops its motion, as an open from the focus of the input does. `onFrameMouseDown` is for the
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
			} else {
				focusFromInput(inputRef.current)
				inputRef.current?.select()

				keyboardSettled(() => setOpen(true))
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
