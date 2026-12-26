'use client'

import type { KeyboardEvent } from 'react'
import { useRef } from 'react'

/**
 * Stops the press of a button on the release of a Space that lifted or dropped
 * its sortable item.
 *
 * Firefox can press a button on the release of a Space whose keydown was
 * canceled. dnd-kit cancels the Space of a drop on the document, after the
 * handlers of the button, so `held` tells of a drop.
 *
 * @param held - Whether a pointer or a keyboard lift holds the item now.
 * @returns `onSpaceDown`, which the button calls at the end of its keydown
 * handler, and `onSpaceUp`, which it calls in its keyup handler.
 *
 * @internal
 */
export function useSortableSpace(held: boolean) {
	const taken = useRef(false)

	return {
		onSpaceDown: (event: KeyboardEvent) => {
			if (event.key === ' ' && !event.repeat) taken.current = held || event.defaultPrevented
		},
		onSpaceUp: (event: KeyboardEvent) => {
			if (event.key === ' ' && taken.current) event.preventDefault()
		},
	}
}
