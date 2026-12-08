'use client'

import { useMemo } from 'react'
import type { FloatingHeightSnap, FloatingPlacement, FloatingSides } from './floating-middleware'
import { firstPlacement, panelMiddleware } from './floating-middleware'
import type { FloatingPositionOptions, FloatingPositionResult } from './use-floating-position'
import { useFloatingPosition } from './use-floating-position'

/**
 * Options for {@link useFloatingPanel}: the placement, the offset, the side rule, the fit, and the options of the position engine.
 *
 * @internal
 */
export type FloatingPanelOptions = Omit<FloatingPositionOptions, 'placement' | 'middleware'> & {
	/** Side and alignment of the panel. A `<side>-auto` value aligns the panel to the edge that is nearer to the reference (see {@link FloatingPlacement}). */
	placement: FloatingPlacement
	/** Offset (px) between reference and floating element. @defaultValue 4 */
	offset?: number
	/**
	 * How the panel selects its side (see {@link FloatingSides}). `'flip'` keeps
	 * the side of the placement while the panel fits there. `'roomier'` takes the
	 * side of the placement or the opposite side, whichever has more space.
	 * @defaultValue 'flip'
	 */
	sides?: FloatingSides
	/** When true, sets the floating element's min-width to the reference width. @defaultValue false */
	matchReferenceWidth?: boolean
	/**
	 * When true, caps the max-height of the floating element to the space on its
	 * side of the reference. Then a panel that is taller than the viewport stays
	 * on screen, and its content must scroll. The cap is on the positioned
	 * wrapper, so the panel inside must shrink with it.
	 * A {@link FloatingHeightSnap} function turns the cap on and can lower it.
	 * @defaultValue false
	 */
	fitHeight?: boolean | FloatingHeightSnap
	/**
	 * When true, makes the floating element only as wide as the longest line of
	 * its text, so a wrapped line leaves no empty band at the end of the panel.
	 * The panel is the first element child of the floating element, and it holds
	 * the padding.
	 * @defaultValue false
	 */
	fitText?: boolean
}

/**
 * Base hook for a floating panel beside its reference: the position engine
 * (`useFloatingPosition`) with the standard chain of offset, side, shift,
 * and size. A panel that is wider than the viewport caps its width 8px inside
 * each edge. With the default `sides`, a panel on the left or the right side
 * that fits on neither side moves to the bottom or the top side. The engine
 * hides the panel while its reference is out of view or under an overlay, and
 * anchors it with CSS where the browser can.
 *
 * Use this when you need to compose your own interaction hooks (hover, click,
 * clientPoint, etc.) against the returned `context`. For the common
 * dismiss+role pattern, prefer `useFloatingUi`. A panel that gives the focus
 * back at its close adds `useFloatingFocusReturn`.
 *
 * @returns The result of `useFloatingPosition`.
 *
 * @internal
 */
export function useFloatingPanel({
	placement,
	offset = 4,
	sides = 'flip',
	matchReferenceWidth = false,
	fitHeight = false,
	fitText = false,
	...position
}: FloatingPanelOptions): FloatingPositionResult {
	const middleware = useMemo(
		() => panelMiddleware({ placement, offset, sides, matchReferenceWidth, fitHeight, fitText }),
		[placement, offset, sides, matchReferenceWidth, fitHeight, fitText],
	)

	return useFloatingPosition({ ...position, placement: firstPlacement(placement), middleware })
}
