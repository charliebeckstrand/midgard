'use client'

import { useEffect } from 'react'
import { useTimeout } from 'ui/hooks'

/** How long the reader stops typing before a search changes its rows, in milliseconds. Discogs takes 60 requests in a minute, and a search is two or more of them. */
const SETTLE_MS = { all: 400, library: 200 }

/** The functions that take the text of a search, from {@link useSettledText}. */
export type SettledText = {
	/** Takes the text of each edit. The search asks for it when the reader stops, and a blank text at once. */
	change: (text: string) => void
	/** Asks for the text now, with no wait. */
	settle: (text: string) => void
}

/**
 * Keeps the rows of a search as they are while the reader types, so the list and its panel
 * change one time and not at each letter.
 *
 * @param open - The search is open. Its close drops the wait, so an old text does not reach the next open.
 * @param onAsk - Fires with the text, with no space around it, when the reader stops typing.
 */
export function useSettledText(
	open: boolean,
	scope: keyof typeof SETTLE_MS,
	onAsk: (text: string) => void,
): SettledText {
	const timer = useTimeout()

	useEffect(() => {
		if (!open) timer.clear()
	}, [open, timer])

	const settle = (text: string) => {
		timer.clear()

		onAsk(text.trim())
	}

	return {
		change: (text) => {
			if (text.trim() === '') settle(text)
			else timer.set(() => onAsk(text.trim()), SETTLE_MS[scope])
		},
		settle,
	}
}
