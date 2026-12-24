'use client'

import type { ChangeEvent, FocusEvent, KeyboardEvent } from 'react'
import { useRef, useState } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { isPositionMatch, parsePosition, positionMatch } from './place-coordinates'

/** The handlers of the field around a search, the state of an entry, and its end. */
type PositionEntry = {
	/** The handlers for the element that holds the search. */
	fieldProps: {
		onChange: (event: ChangeEvent<HTMLElement>) => void
		onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
		onBlur: (event: FocusEvent<HTMLElement>) => void
	}
	/**
	 * Whether the last text or match of the search is coordinates. Show from it
	 * each control that coordinates add. A control that comes at the blur moves
	 * the button that the reader presses, and the browser then sends that button
	 * no click.
	 *
	 * It stays after `onPick`, because the form can hold the match one render
	 * later. A control that goes for that render drops the focus.
	 */
	entered: boolean
	/** Forgets the typed text. Call it with the match when the search reports a pick or a clear. */
	settle: (match: AddressSuggestion | null) => void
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

	const [entered, setEntered] = useState(false)

	function hold(text: string) {
		typed.current = text

		setEntered(parsePosition(text) !== undefined)
	}

	function settle(match: AddressSuggestion | null) {
		typed.current = ''

		setEntered(isPositionMatch(match))
	}

	function commit() {
		const position = parsePosition(typed.current)

		typed.current = ''

		if (position !== undefined) onPick(positionMatch(position))
	}

	return {
		fieldProps: {
			onChange: (event) => {
				if (event.target instanceof HTMLInputElement) hold(event.target.value)
			},
			onKeyDown: (event) => {
				if (event.key === 'Enter') commit()

				if (event.key === 'Escape') settle(null)
			},
			onBlur: (event) => {
				// The window lost the focus, as at a change of the browser tab. The input
				// stays the active element, so the reader did not leave the search.
				if (document.activeElement !== event.target) commit()
			},
		},
		entered,
		settle,
	}
}
