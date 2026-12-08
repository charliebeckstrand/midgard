import type { Middleware, Placement, ReferenceType, Side } from '@floating-ui/react'
import { autoPlacement, flip, hide, offset, shift, size } from '@floating-ui/react'
import { isUnderStickyBar } from '../../utilities/sticky-cover'
import { fitWidthToText } from './floating-fit-text'

/**
 * Placement of a floating panel. It is a floating-ui `Placement`, or a side with
 * the `auto` alignment. The `auto` alignment follows the reference. When the
 * center of the reference is in the first half of the viewport, the panel aligns
 * to the start edge. In the second half, it aligns to the end edge. The check
 * occurs at each reposition, so the alignment follows a layout that moves the
 * reference to the other side.
 *
 * @internal
 */
export type FloatingPlacement = Placement | `${Side}-auto`

/** The side of an `auto` placement, or `undefined` for a floating-ui placement. @internal */
function autoSide(placement: FloatingPlacement): Side | undefined {
	return placement.endsWith('-auto') ? (placement.slice(0, -'-auto'.length) as Side) : undefined
}

/**
 * The placement of the first position pass. An `auto` placement starts at the
 * start alignment, and {@link autoAlignMiddleware} then sets its alignment.
 *
 * @internal
 */
export function firstPlacement(placement: FloatingPlacement): Placement {
	const side = autoSide(placement)

	return side ? `${side}-start` : (placement as Placement)
}

/**
 * Sets the alignment of the current placement from the position of the
 * reference in the viewport. It acts one time for each side in a position
 * pass, and reads the side from the current placement. When `flip` moves the
 * panel to a new side, the middleware sets the alignment of that side again.
 * `flip` builds its fallbacks from the initial `-start` placement, so without
 * this a flipped panel keeps the start alignment. A later `flip` inside one
 * side keeps the placement that it selects, and causes no reset loop.
 *
 * @internal
 */
const autoAlignMiddleware: Middleware = {
	name: 'autoAlign',
	async fn({ placement, elements, platform, middlewareData }) {
		const [side] = placement.split('-') as [Side]

		const aligned: Partial<Record<Side, true>> | undefined = middlewareData.autoAlign

		if (aligned?.[side]) return {}
		const vertical = side === 'top' || side === 'bottom'
		const rect = elements.reference.getBoundingClientRect()
		const viewport = elements.floating.ownerDocument.documentElement

		const firstHalf = vertical
			? rect.left + rect.width / 2 < viewport.clientWidth / 2
			: rect.top + rect.height / 2 < viewport.clientHeight / 2

		// In a right-to-left context, floating-ui puts the `start` edge of a top or
		// bottom placement on the right.
		const rtl = vertical && Boolean(await platform.isRTL?.(elements.floating))

		const next: Placement = `${side}-${firstHalf !== rtl ? 'start' : 'end'}`

		const data = { [side]: true }

		return next === placement ? { data } : { data, reset: { placement: next } }
	},
}

/**
 * The element that holds `reference`: the element itself, or the
 * `contextElement` of a virtual element.
 *
 * @internal
 */
export function referenceElement(reference: ReferenceType | null): Element | null {
	// A server render has no `Element`, and no reference.
	if (!reference) return null

	return reference instanceof Element ? reference : (reference.contextElement ?? null)
}

/** The `hide` middleware of floating-ui, which reads the clip of each scroll container. */
const clipHide = hide({ strategy: 'referenceHidden' })

/**
 * Marks the panel when its reference is out of view. The reference can be
 * scrolled out of a scroll container, clipped by one, or under a sticky bar
 * (see `isUnderStickyBar`). It goes after each middleware that moves the panel,
 * so it reads the final position. `useFloatingPosition` reads
 * `referenceHidden` and hides the panel, which comes back when the reference
 * does. The panel stays open and keeps its state.
 *
 * @internal
 */
export const hideMiddleware: Middleware = {
	name: clipHide.name,
	async fn(state) {
		const result = await clipHide.fn(state)

		if (result.data?.referenceHidden) return result

		const { reference } = state.elements

		const anchor = referenceElement(reference)

		if (!anchor) return result

		return {
			...result,
			data: {
				...result.data,
				referenceHidden: isUnderStickyBar(anchor, reference.getBoundingClientRect()),
			},
		}
	},
}

/**
 * Lowers the height that is available to a floating panel to a height that
 * suits its content. It gets the available height and the floating element,
 * and returns the max-height to write. A larger value has no effect. A menu
 * uses it to cut its last visible row at the middle.
 *
 * @internal
 */
export type FloatingHeightSnap = (availableHeight: number, floating: HTMLElement) => number

/**
 * How a floating panel selects its side.
 *
 * - `'flip'`: the panel takes the side of its placement, and moves to the
 *   opposite side only when it does not fit there.
 * - `'roomier'`: the panel takes the side of its placement or the opposite
 *   side, whichever has more space, at each reposition. A submenu uses it, so a
 *   menu near the end edge of the viewport opens its submenu toward the start.
 *
 * @internal
 */
export type FloatingSides = 'flip' | 'roomier'

/** Options for {@link panelMiddleware}. @internal */
type PanelMiddlewareOptions = {
	/** The placement of the panel. Its side sets the sides that the panel can take. */
	placement: FloatingPlacement
	/** Offset (px) between reference and floating element. */
	offset: number
	/** How the panel selects its side. */
	sides: FloatingSides
	/** Set the min-width of the floating element to the reference width. */
	matchReferenceWidth: boolean
	/** Cap the max-height of the floating element, and lower the cap with a snap function. */
	fitHeight: boolean | FloatingHeightSnap
	/** Make the floating element only as wide as the longest line of its text ({@link fitWidthToText}). */
	fitText: boolean
}

/**
 * Fits the floating element to the space that is available to it, with one
 * `size` middleware. Each `size` middleware measures the overflow again, and a
 * change of the panel size starts the chain again, so the chain holds one.
 *
 * The max-width is the available width, less an 8px margin to each viewport
 * edge. On a top or a bottom side, `shift` moves the panel along the edge, so
 * the available width is the viewport width. On a left or a right side, it is
 * the space on that side. The panel must let its content shrink with the
 * wrapper.
 *
 * With `matchReferenceWidth`, the min-width is the reference width.
 *
 * With `fitText`, the width is the width of the longest line of the text, in
 * the max-width. Text that wraps then leaves no empty band at the end of the
 * lines. The middleware measures again in each pass, so a change of the
 * available width or of the size of the content gives a new width. A change
 * of the width resizes the panel, and floating-ui places it again in the same
 * pass.
 *
 * With `fitHeight`, the max-height is the height that is available on the side
 * of the reference, less an 8px margin to the viewport edge. When the panel
 * fits on no side, `flip` selects the side with the most space, and the panel
 * shrinks into that space. The panel must let its scroll region shrink with the
 * wrapper, as `Menu` does. A {@link FloatingHeightSnap} function can lower the
 * height, for example to a row boundary. The snap function reads the panel
 * after the width is set.
 *
 * It goes after `flip` and `shift`. Then a panel that is larger than the
 * viewport stays inside the margin that `shift` keeps.
 *
 * @internal
 */
function fitMiddleware(
	matchReferenceWidth: boolean,
	fitHeight: boolean | FloatingHeightSnap,
	fitText: boolean,
): Middleware {
	const snap = typeof fitHeight === 'function' ? fitHeight : undefined

	return size({
		padding: 8,
		apply({ availableWidth, availableHeight, rects, elements }) {
			const { style } = elements.floating

			style.maxWidth = `${Math.max(0, availableWidth)}px`

			if (matchReferenceWidth) style.minWidth = `${rects.reference.width}px`

			if (fitText) fitWidthToText(elements.floating)

			if (!fitHeight) return

			const available = Math.max(0, availableHeight)

			const height = snap ? Math.min(available, snap(available, elements.floating)) : available

			style.maxHeight = `${Math.max(0, height)}px`
		},
	})
}

/**
 * Moves the panel back across the edge of the viewport, after the width is
 * set. It is a second `shift` under its own name: `size` reads the data of the
 * middleware named `shift`, and would then cap the width at the viewport, not
 * at the space on the side.
 *
 * @internal
 */
const shiftAcrossMiddleware: Middleware = {
	...shift({ mainAxis: false, crossAxis: true, padding: 8 }),
	name: 'shiftAcross',
}

/** The side opposite to each side. @internal */
const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }

/**
 * The placements that a `'roomier'` panel can take: the placement, and the
 * same alignment on the opposite side.
 *
 * @internal
 */
function roomierPlacements(placement: Placement): Placement[] {
	const [side, alignment] = placement.split('-') as [Side, string | undefined]

	const opposite = OPPOSITE[side]

	return [placement, (alignment ? `${opposite}-${alignment}` : opposite) as Placement]
}

/**
 * The middleware chain that places a panel beside its reference: offset, then
 * the side, then `shift`, then the fit middleware, which caps the width and
 * adds the sizes that the options request. An `auto` placement also gets
 * {@link autoAlignMiddleware}. With `'flip'`, it goes first, so `flip` and
 * `shift` act on the alignment that it selects. With `'roomier'`, it goes after
 * `autoPlacement`, which ends after it measures both sides, so the alignment
 * then follows the side that it selects.
 *
 * With `sides: 'flip'`, `flip` selects the side. A panel on the left or the
 * right side can fit on neither side, for example a wide panel on a phone.
 * Then `flip` also tries the bottom and the top sides, and `shift` keeps the
 * panel inside the viewport on that side. Without these fallbacks, `flip`
 * selects the better of the two horizontal sides, and the panel goes off the
 * screen. A panel on the top or the bottom side keeps its two vertical sides
 * only. A tall panel needs no other side, because `fitHeight` shrinks it into
 * the space on one of them.
 *
 * With `sides: 'roomier'`, `autoPlacement` measures both sides at each
 * reposition, and selects the side with more space. The panel never takes a
 * side across the axis, because a submenu above or below its parent row covers
 * the menu that it came from. The width cap is the space on the side, so a
 * panel with long rows wraps them and does not cover its reference. The
 * wrapper has the min-width of the panel, and in CSS a min-width wins over a
 * max-width, so the cap does not go below it. A panel that is wider than the
 * space on both sides, as on a phone, goes on the side with more space, and a
 * second `shift` moves it back into the viewport. It then covers a part of its
 * reference, as a native submenu does. If it went past the edge, the page
 * would scroll to the side while it was open.
 *
 * @internal
 */
export function panelMiddleware({
	placement,
	offset: offsetPx,
	sides,
	matchReferenceWidth,
	fitHeight,
	fitText,
}: PanelMiddlewareOptions): Middleware[] {
	const first = firstPlacement(placement)

	const align = autoSide(placement) ? [autoAlignMiddleware] : []

	const fit = fitMiddleware(matchReferenceWidth, fitHeight, fitText)

	if (sides === 'roomier') {
		return [
			offset(offsetPx),
			autoPlacement({ allowedPlacements: roomierPlacements(first) }),
			...align,
			shift({ padding: 8 }),
			fit,
			shiftAcrossMiddleware,
		]
	}

	const horizontal = first.startsWith('left') || first.startsWith('right')

	return [
		...align,
		offset(offsetPx),
		flip(horizontal ? { fallbackAxisSideDirection: 'end' } : undefined),
		shift({ padding: 8 }),
		fit,
	]
}
