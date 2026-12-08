'use client'

import type { ClientRectObject, Placement } from '@floating-ui/react'
import { useInteractions } from '@floating-ui/react'
import type { RefObject } from 'react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useEscapeLayer } from '../../hooks/use-escape-layer'
import { useFloatingPanel } from '../../primitives/floating/use-floating-panel'
import type { TooltipContextValue } from './context'

/** Options for {@link useTooltipPointer}. @internal */
export type TooltipPointerOptions = {
	/**
	 * Whether the readout shows; the caller derives it from its own hover state.
	 * An Escape press closes the readout until this goes false or
	 * {@link target} changes.
	 */
	open: boolean
	/**
	 * The identity of what the readout reads, such as a band index, a cell
	 * index, or a map target. An Escape press closes the readout for this target
	 * only, so the next target opens it again while `open` stays true. Compared
	 * with `Object.is`. Omitted, only the end of the hover opens it again.
	 */
	target?: unknown
	/**
	 * Coordinates to anchor at, or `null` while nothing is pointed. Without
	 * {@link originRef}, they are client coordinates. With it, they are in the
	 * padding box of the origin, in its CSS pixels before an ancestor scale or
	 * zoom. The padding box starts inside the border, as `offsetX` does.
	 */
	point: { x: number; y: number } | null
	/**
	 * An element that `point` is relative to. The client point is then read off the
	 * element's box when the panel positions, not during render. A caller that
	 * holds its point in its own frame therefore needs no layout read of its own.
	 * The point scales with the element, so it holds under an ancestor scale or
	 * zoom. Omitted, `point` is in client coordinates.
	 */
	originRef?: RefObject<Element | null>
	/**
	 * Preferred side of the anchor point; flips and shifts to stay in the viewport.
	 * @defaultValue 'top'
	 */
	placement?: Placement
	/**
	 * Gap (px) the panel keeps from the anchor point.
	 * @defaultValue 12
	 */
	offset?: number
	/**
	 * Reposition strategy while open, forwarded to {@link useFloatingPanel}.
	 * `'auto'` keeps `autoUpdate`, the parity default. `'point'` drops it, and
	 * the panel keeps its document position until `point` changes. The anchor is
	 * a fixed client point, so `autoUpdate` cannot follow content that scrolls
	 * under it. A readout pinned in place therefore takes `'point'` too, and
	 * scrolls with its content.
	 * @defaultValue 'auto'
	 */
	track?: 'auto' | 'point'
}

/**
 * The layout box of `origin`, in its own CSS pixels. It gives the size of the
 * box that `getBoundingClientRect` draws, and the offset of its padding box. An
 * HTML element measures its border box, which holds the border and a
 * scrollbar. A non-root SVG element has no CSS box, so it measures its bounding
 * box in user units. Another element measures its client box.
 *
 * @internal
 */
function measureBox(origin: Element) {
	if (origin instanceof HTMLElement) {
		return {
			width: origin.offsetWidth,
			height: origin.offsetHeight,
			left: origin.clientLeft,
			top: origin.clientTop,
		}
	}

	if (origin.clientWidth === 0 && origin instanceof SVGGraphicsElement && 'getBBox' in origin) {
		const { width, height } = origin.getBBox()

		return { width, height, left: 0, top: 0 }
	}

	return {
		width: origin.clientWidth,
		height: origin.clientHeight,
		left: origin.clientLeft,
		top: origin.clientTop,
	}
}

/**
 * The client point of a point in the padding box of `origin`. An ancestor scale
 * or zoom draws the origin at a size apart from its layout size, so the point
 * scales by the ratio of the two. An origin with no layout size (jsdom) maps by
 * the offset alone.
 *
 * @internal
 */
function toClientPoint(origin: Element | null, x: number, y: number) {
	if (!origin) return { left: x, top: y }

	const box = origin.getBoundingClientRect()

	const layout = measureBox(origin)

	const scaleX = layout.width > 0 ? box.width / layout.width : 1

	const scaleY = layout.height > 0 ? box.height / layout.height : 1

	return {
		left: box.left + (layout.left + x) * scaleX,
		top: box.top + (layout.top + y) * scaleY,
	}
}

/** A virtual element that floating-ui measures, at a point that can move. @internal */
type PointAnchor = {
	/** The origin that the point is relative to, or `undefined` for a client point. */
	origin: RefObject<Element | null> | undefined
	/** The newest point. A move writes it, and the element keeps its identity. */
	point: { x: number; y: number }
	contextElement: Element | undefined
	getBoundingClientRect: () => ClientRectObject
}

/**
 * A virtual element at `point`, which floating-ui measures when it positions
 * the panel. A relative point reads the box of the origin there, so a scrolled
 * or resized origin still anchors where it is now.
 *
 * @internal
 */
function createPointAnchor(
	origin: RefObject<Element | null> | undefined,
	point: { x: number; y: number },
): PointAnchor {
	const anchor: PointAnchor = {
		origin,
		point,
		// The element that holds the point. An overlay over it then covers the
		// readout too (`useFloatingPanel`).
		get contextElement() {
			return origin?.current ?? undefined
		},
		getBoundingClientRect() {
			const { left, top } = toClientPoint(origin?.current ?? null, anchor.point.x, anchor.point.y)

			return { x: left, y: top, width: 0, height: 0, top, left, right: left, bottom: top }
		},
	}

	return anchor
}

/**
 * Floating and pointer-anchoring state for a point-following tooltip, returned
 * as the {@link TooltipContextValue} a `<TooltipContent>` reads. The chart, map,
 * and heatmap readouts share this. Each supplies a client `point` and an `open`
 * flag off its own hover pipeline. The tooltip then rides the pointer at one
 * virtual anchor, while wearing the standard Tooltip chrome.
 *
 * @remarks Rides {@link useFloatingPanel}'s base (memoized offset/flip/shift
 * chain). The anchor keeps its identity and reads the newest point, so a move
 * places the panel again through `update` and sets no new reference: a pointer
 * step takes one commit for the point and one for the position. It composes no
 * interaction (no role or overlay-signal), so nothing stamps
 * `role="tooltip"`/`aria-describedby`; the readout is a pointer enhancement
 * that the consumer marks `aria-hidden`. Escape closes the readout wherever the
 * focus is (WCAG 1.4.13), as it closes a `Tooltip`. The readout stays closed
 * until the caller's `open` goes false or its `target` changes. `track`
 * defaults to `'auto'` (parity with `autoUpdate`); every current caller opts
 * into `'point'`.
 * @internal
 * @see {@link useFloatingPanel}
 */
export function useTooltipPointer({
	open: requested,
	point,
	placement = 'top',
	offset = 12,
	track = 'auto',
	originRef,
	target,
}: TooltipPointerOptions): TooltipContextValue {
	// The target that an Escape press closed the readout on, boxed so that a
	// `null` target can be dismissed too. Adjusted during render: the readout
	// opens again when the hover ends, or on the next target, such as a click
	// that pins another band.
	const [dismissed, setDismissed] = useState<{ target: unknown } | null>(null)

	if (dismissed !== null && (!requested || !Object.is(dismissed.target, target))) {
		setDismissed(null)
	}

	const open = requested && dismissed === null

	// Out of the dismiss stack, as a `Tooltip`: any Escape closes the readout,
	// and the layer below, such as a Dialog, still gets the press.
	useEscapeLayer({ open, layered: false, onDismiss: () => setDismissed({ target }) })

	const { refs, floatingStyles, update, getReference } = useFloatingPanel({
		placement,
		open,
		offset,
		track,
	})

	const x = point?.x ?? null

	const y = point?.y ?? null

	const { setPositionReference } = refs

	// The anchor of the panel. A move writes the new point to it and places the
	// panel again. Floating-ui then stores no new reference, which would be one
	// more commit.
	const anchorRef = useRef<PointAnchor | null>(null)

	useLayoutEffect(() => {
		if (x === null || y === null) return

		const anchor = anchorRef.current

		if (anchor !== null && anchor.origin === originRef && refs.reference.current === anchor) {
			anchor.point = { x, y }

			update()

			return
		}

		const next = createPointAnchor(originRef, { x, y })

		anchorRef.current = next

		setPositionReference(next)
	}, [originRef, x, y, refs, setPositionReference, update])

	// No interaction hook: the caller drives the point and the open state, and
	// only Escape (above) closes the readout early.
	const { getReferenceProps, getFloatingProps } = useInteractions([])

	return useMemo(
		() => ({
			open,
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
			refs.setReference,
			refs.setFloating,
			getReference,
			floatingStyles,
			getReferenceProps,
			getFloatingProps,
		],
	)
}
