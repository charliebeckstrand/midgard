'use client'

import type { ChangeEvent, FocusEvent, KeyboardEvent } from 'react'
import { useRef } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { parsePosition, positionMatch } from './place-coordinates'

/** The handlers of the field around a search, and the end of an entry. */
type PositionEntry = {
	/** The handlers for the element that holds the search. */
	fieldProps: {
		onChange: (event: ChangeEvent<HTMLElement>) => void
		onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
		onBlur: (event: FocusEvent<HTMLElement>) => void
	}
	/** Forgets the typed text. Call it when the search reports a pick or a clear. */
	reset: () => void
}

/**
 * Keeps coordinates that the reader typed in a search and did not pick.
 *
 * The search clears a text that is not picked when the reader leaves it. The
 * text of a name is only a question, but coordinates are the full answer. Thus
 * `onPick` gets their match when the reader leaves the search, or presses Enter
 * before the menu opens. Escape drops the text, as it does in the search.
 *
 * The hook holds the text from the change event, because a press outside the
 * open menu clears the input before the blur.
 */
export function usePositionEntry(onPick: (match: AddressSuggestion) => void): PositionEntry {
	const typed = useRef('')

	function reset() {
		typed.current = ''
	}

	function commit() {
		const position = parsePosition(typed.current)

		reset()

		if (position !== undefined) onPick(positionMatch(position))
	}

	return {
		fieldProps: {
			onChange: (event) => {
				if (event.target instanceof HTMLInputElement) typed.current = event.target.value
			},
			onKeyDown: (event) => {
				if (event.key === 'Enter') commit()

				if (event.key === 'Escape') reset()
			},
			onBlur: (event) => {
				// The window lost the focus, as at a change of the browser tab. The input
				// stays the active element, so the reader did not leave the search.
				if (document.activeElement !== event.target) commit()
			},
		},
		reset,
	}
}
