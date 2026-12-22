'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { useLayer } from './use-layer'

/**
 * Where the focus is: out of the scope, in it on a control that does not count,
 * or in it on a control that holds the reveal.
 */
type ScopeFocus = 'outside' | 'ignored' | 'holds'

/**
 * Whether the keyboard focus is in `scope`, until an Escape press. It holds
 * open the truncation reveal of a line that takes no focus, such as a title.
 * The keyboard is then on a control near the line. The focus must match
 * `:focus-visible`, so a click that focuses a control in the scope shows no
 * reveal. Escape puts the reveal away until the focus leaves the scope
 * (WCAG 1.4.13), as it closes a `Tooltip`. An Escape that a control in the
 * scope handles first, such as the cancel of a keyboard lift, does not.
 *
 * @param scope - The element whose controls hold the reveal.
 * @param enabled - Whether the reveal has text to show. A reveal with none takes no Escape press.
 * @param ignore - A selector of the controls whose focus does not count, such
 * as a control that shows a tooltip of its own.
 * @internal
 */
export function useKeyboardFocusWithin(
	scope: RefObject<HTMLElement | null>,
	enabled: boolean,
	ignore?: string,
): boolean {
	const [focus, setFocus] = useState<ScopeFocus>('outside')

	const [dismissed, setDismissed] = useState(false)

	// Adjusted during render: the focus that the press dismissed has left the scope.
	if (dismissed && focus === 'outside') setDismissed(false)

	useLayer({
		open: enabled && focus === 'holds' && !dismissed,
		transient: true,
		onEscape: () => setDismissed(true),
	})

	useEffect(() => {
		const node = scope.current

		if (!node) return

		// A focus anywhere in the document decides, not only a focus in the scope.
		// Firefox and WebKit send no blur when they remove the focused element.
		// Thus a focus that a removal moves to another scope gives this scope no
		// focus leave. An example is a Kanban card that a move renders in the next
		// column.
		const focusIn = (event: FocusEvent) => {
			const target = event.target

			if (!(target instanceof Element) || !node.contains(target)) {
				setFocus('outside')

				return
			}

			const holds =
				target.matches(':focus-visible') && !(ignore !== undefined && target.matches(ignore))

			setFocus(holds ? 'holds' : 'ignored')
		}

		const focusOut = (event: FocusEvent) => {
			if (!node.contains(event.relatedTarget as Node | null)) setFocus('outside')
		}

		const owner = node.ownerDocument

		owner.addEventListener('focusin', focusIn)

		node.addEventListener('focusout', focusOut)

		return () => {
			owner.removeEventListener('focusin', focusIn)

			node.removeEventListener('focusout', focusOut)
		}
	}, [scope, ignore])

	const inScope = focus !== 'outside'

	// Firefox and WebKit also send no event when they remove the focused element
	// and focus nothing else. Examples are a removed card, and a control that a
	// disabled state renders as another element. While the focus is in the
	// scope, a removal in it therefore checks where the focus is.
	useEffect(() => {
		const node = scope.current

		if (!inScope || !node) return

		const observer = new MutationObserver(() => {
			if (!node.contains(node.ownerDocument.activeElement)) setFocus('outside')
		})

		observer.observe(node, { childList: true, subtree: true })

		return () => observer.disconnect()
	}, [scope, inScope])

	return focus === 'holds' && !dismissed
}
