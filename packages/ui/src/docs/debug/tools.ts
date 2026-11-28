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

	eruda.init()
}
