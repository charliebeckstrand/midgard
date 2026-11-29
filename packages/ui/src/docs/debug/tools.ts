import eruda from 'eruda'
import { watchCalls } from './calls.ts'
import { watchViewport } from './viewport.ts'

/**
 * Runs the debug tools: Eruda, a console in the page for a phone, which has
 * no DevTools, and the two sources that write to the console. An agent reads
 * the same lines through the console of its browser tools.
 */
export function startTools(): void {
	watchCalls()

	watchViewport()

	forgetEntryPosition()

	eruda.init()
}

// Eruda keeps the position of its button in the local storage, and it moves
// the button only when that position is off the screen. A position from an
// earlier load, or from a screen of another size, thus stays, and the button
// shows away from its corner. The docs forget the position before each start,
// so the button starts in its corner on each load. A drag still moves it for
// that load.
export function forgetEntryPosition(): void {
	try {
		localStorage.removeItem('eruda-entry-button')
	} catch {
		// A page with no storage has no position to forget.
	}
}
