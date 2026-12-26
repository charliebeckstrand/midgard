'use client'

import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { registerKeyboardLayer } from './overlay-keyboard-layers'

/**
 * Makes the box of an overlay that is fixed to the viewport a layer of the
 * on-screen keyboard (`overlay-keyboard-layers.ts`) while `active`. The layer of the
 * focused field fits its box to the visual viewport, so it stays above the
 * keyboard, and its body scrolls to a field that the keyboard would cover. Each other
 * layer keeps its full box and does not move.
 *
 * @param node - The box of the overlay, or `null` before it mounts.
 * @param backdropRef - The backdrop in the box. It has the height of the
 * largest viewport, also when the box is fitted, so a press anywhere on the
 * page goes to it.
 * @param active - Whether the box is fixed to the viewport and on screen.
 * @param travels - Whether the box goes back in one motion as the keyboard goes
 * down, and does not follow the keyboard.
 * @internal
 */
export function useOverlayKeyboard(
	node: HTMLElement | null,
	backdropRef: RefObject<HTMLElement | null>,
	active: boolean,
	travels: boolean,
): void {
	const readReducedMotion = usePrefersReducedMotionReader()

	useLayoutEffect(() => {
		if (!active || !node || !window.visualViewport) return

		return registerKeyboardLayer(node, backdropRef, travels, readReducedMotion)
	}, [node, backdropRef, active, travels, readReducedMotion])
}
