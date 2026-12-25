'use client'

import type { Placement } from '@floating-ui/react'
import { useInteractions } from '@floating-ui/react'
import { useMemo } from 'react'
import type { FloatingSides } from '../../primitives/floating/floating-middleware'
import { useFloatingPanel } from '../../primitives/floating/use-floating-panel'
import type { TooltipContextValue } from './context'

/** Options for {@link useTooltipAnchor}. @internal */
export type TooltipAnchorOptions = {
	/** Whether the label shows; the caller derives it from its own state. */
	open: boolean
	/**
	 * The element to anchor to, or `null` while there is nothing to name. Passed
	 * as floating-ui's reference rather than attached by ref. The panel can
	 * therefore live in a leaf beside the anchor, instead of in whatever renders
	 * it.
	 */
	reference: HTMLElement | null
	/**
	 * Preferred side of the anchor; flips and shifts to stay in the viewport.
	 * @defaultValue 'top'
	 */
	placement?: Placement
	/**
	 * Gap (px) the panel keeps from the anchor.
	 * @defaultValue 8 (the own offset of `useTooltipState`), so an anchored label
	 *   sits off its subject by the same gap as every other tooltip in the
	 *   package.
	 */
	offset?: number
	/**
	 * How the panel selects its side. With `'roomier'`, it stays on the axis of
	 * its placement, so it covers no sibling above or below the anchor.
	 * @defaultValue 'flip'
	 */
	sides?: FloatingSides
}

/**
 * Floating state for a tooltip anchored to an element the **caller names**, opened
 * from the caller's own state rather than by a pointer. It is returned as the
 * {@link TooltipContextValue} a `<TooltipContent>` reads, like its two siblings.
 *
 * The package's third anchoring mode, beside `useTooltipState` (a DOM trigger
 * that takes hover/focus/click) and `useTooltipPointer` (a client point). It
 * exists because neither can name an item in a rendered list:
 *
 * - `useTooltipState` anchors through `<TooltipTrigger>`, which **clones** onto a
 *   child. In a mapped list only the currently-named item could be wrapped, and
 *   wrapping it changes the element type at that position. That remounts the
 *   item as it becomes current, which drops whatever focus a roving tab stop
 *   just put there. It also composes hover, click, focus, dismiss and role onto the item,
 *   which a list that already owns those gestures does not want.
 * - `useTooltipPointer` anchors to a captured client point, which drifts as soon
 *   as anything moves the subject. A zoom step, a rotation, or a scroll would
 *   each need recomputing by hand. An element reference is re-measured by
 *   `autoUpdate` for free.
 *
 * So: {@link useFloatingPanel}, documented for exactly this, composing your own
 * interaction hooks against the returned context (with none composed). `open` is
 * the caller's fact. The `useInteractions([])` supplies the two props getters the
 * context type requires. With no hooks in the list they add nothing, which is
 * the point, since nothing can reach the anchored element.
 *
 * @remarks Stamps no `role` and no aria, like `useTooltipPointer`, and for the
 * same reason. An anchored label names something that is already named to a
 * reader: the item's own accessible name, a live region, or both. A second
 * announcement would say it twice. Mark the panel's body `aria-hidden`.
 * @internal
 * @see {@link useTooltipPointer} for the point-anchored sibling.
 */
export function useTooltipAnchor({
	open,
	reference,
	placement = 'top',
	offset = 8,
	sides,
}: TooltipAnchorOptions): TooltipContextValue {
	const { refs, floatingStyles, getReference } = useFloatingPanel({
		placement,
		// Nothing to anchor to is nothing to show, whatever the caller passed.
		open: open && reference !== null,
		offset,
		sides,
		reference,
	})

	const { getReferenceProps, getFloatingProps } = useInteractions([])

	return useMemo<TooltipContextValue>(
		() => ({
			open: open && reference !== null,
			// Always transparent: an anchored label is a name, not somewhere to travel to, so
			// it takes no pointer events over its subject, which on a dense surface is
			// somebody else's, and has to stay pressable through the name.
			interactive: false,
			takesPointer: false,
			enabled: true,
			setReference: refs.setReference,
			setFloating: refs.setFloating,
			getReference,
			floatingStyles,
			getReferenceProps,
			getFloatingProps,
		}),
		[
			open,
			reference,
			refs.setReference,
			refs.setFloating,
			getReference,
			floatingStyles,
			getReferenceProps,
			getFloatingProps,
		],
	)
}
