import type { KeyboardEvent } from 'react'

/**
 * Cancels the repeats of a held Enter on a button of the game. The browser
 * presses the focused button at each repeat, and the first press moves the focus
 * to the next control, so each repeat would press one more. Space presses a
 * button at its release, so it presses once.
 */
export function cancelHeldEnter(event: KeyboardEvent<HTMLButtonElement>) {
	if (event.repeat && event.key === 'Enter') event.preventDefault()
}
