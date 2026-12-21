'use client'

import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'
import { registerKeyboardLayer } from './overlay-keyboard-layers'

/**
 * Makes the box of an overlay that is fixed to the viewport a layer of the
 * on-screen keyboard (`overlay-keyboard-layers.ts`) while `active`. The layer of the
 * focused field fits its box to the visual viewport, so it stays above the
 * keyboard. Each other layer keeps its full box and does not move.
 *
 * @param node - The box of the overlay, or `null` before it mounts.
 * @param backdropRef - The backdrop in the box. It has the height of the
 * largest viewport, also when the box is fitted, so a press anywhere on the
 * page goes to it.
 * @param active - Whether the box is fixed to the viewport and on screen.
 * @param hold - Whether the box holds its fit as the keyboard goes down, until
 * the overlay closes or the screen turns.
 * @internal
 */
export function useOverlayKeyboard(
	node: HTMLElement | null,
	backdropRef: RefObject<HTMLElement | null>,
	active: boolean,
	hold: boolean,
): void {
	useLayoutEffect(() => {
		if (!active || !node || !window.visualViewport) return

		return registerKeyboardLayer(node, backdropRef, hold)
	}, [node, backdropRef, active, hold])
}
