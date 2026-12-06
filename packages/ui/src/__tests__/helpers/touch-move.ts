/**
 * Sends one cancelable `touchmove` from `node`, as a finger that moves on it does, and tells
 * whether a listener canceled it. A canceled touch move scrolls no page, so a surface that holds
 * the page during a drag cancels it. jsdom has no `Touch` constructor, so the event holds no
 * touch list.
 *
 * @param node - The node under the finger.
 * @returns Whether a listener canceled the move.
 */
export function touchMoveCanceled(node: Element): boolean {
	const move = new TouchEvent('touchmove', { bubbles: true, cancelable: true })

	node.dispatchEvent(move)

	return move.defaultPrevented
}
