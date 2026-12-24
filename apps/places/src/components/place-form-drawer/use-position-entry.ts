'use client'

import type { ChangeEvent, FocusEvent, KeyboardEvent } from 'react'
import { useRef } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { parsePosition, positionMatch } from './place-coordinates'

/** What {@link usePositionEntry} does with the coordinates that the reader types. */
type PositionEntryOptions = {
	/** Writes the match of the coordinates. It runs at each key that changes them. */
	write: (match: AddressSuggestion) => void
	/** Reads what `write` replaces, and returns the function that puts it back. */
	hold: () => () => void
}

/** The handlers of the field around a search, and the end of an entry. */
type PositionEntry = {
	/** The handlers for the element that holds the search. */
	fieldProps: {
		onChange: (event: ChangeEvent<HTMLElement>) => void
		onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
		onBlur: (event: FocusEvent<HTMLElement>) => void
	}
	/** Ends the entry, and keeps the values. Call it when the search reports a new match. */
	settle: () => void
	/** Ends the entry, and puts the earlier values back. */
	drop: () => void
}

/**
 * Takes coordinates as the reader types them in a search, with no pick.
 *
 * The text of a name is only a question, but coordinates are the full answer.
 * Thus `write` gets their match when the text becomes coordinates. When the text
 * stops being coordinates, or on Escape, the earlier values come back.
 *
 * The write does not wait for the blur. A press on a button blurs the search
 * before its release. A field or a message that comes or goes at that blur moves
 * the button, and the browser then sends the button no click.
 */
export function usePositionEntry({ write, hold }: PositionEntryOptions): PositionEntry {
	// Puts back the values from before the entry, while there is one.
	const undo = useRef<(() => void) | null>(null)

	function settle() {
		undo.current = null
	}

	function drop() {
		undo.current?.()

		settle()
	}

	return {
		fieldProps: {
			onChange: (event) => {
				if (!(event.target instanceof HTMLInputElement)) return

				const position = parsePosition(event.target.value)

				if (position === undefined) {
					drop()

					return
				}

				undo.current ??= hold()

				write(positionMatch(position))
			},
			onKeyDown: (event) => {
				if (event.key === 'Escape') drop()
			},
			onBlur: (event) => {
				// The window lost the focus, as at a change of the browser tab. The input
				// stays the active element, so the reader did not leave the search.
				if (document.activeElement !== event.target) settle()
			},
		},
		settle,
		drop,
	}
}
