import type {
	Alignment,
	ComputePositionReturn,
	Coords,
	Middleware,
	Placement,
	Rect,
	Side,
} from '@floating-ui/react'
import type { CSSProperties } from 'react'
import { anchorFollowsTransforms, inTransformedSubtree } from '../../utilities/anchor-transforms'

/**
 * The edge of the reference on the horizontal axis that the panel holds to.
 *
 * @internal
 */
export type AnchorEdgeX = 'left' | 'center' | 'right'

/**
 * The edge of the reference on the vertical axis that the panel holds to.
 *
 * @internal
 */
export type AnchorEdgeY = 'top' | 'center' | 'bottom'

/**
 * The position of the panel as an offset from an edge of its reference, in the
 * coordinates of the containing block of the panel. The offset is snapped to
 * 1/64 px, the layout unit of the browser, so a scroll does not change it.
 *
 * The edge on each axis is the edge that the placement holds the panel to (see
 * {@link anchorEdges}). Thus the offset stays correct when the reference
 * changes its size, and the browser keeps the panel on its placement with no
 * position pass. An example is a trigger whose label changes while its panel
 * animates out, because the exit keeps the styles of the last open render.
 *
 * @internal
 */
export type AnchorOffset = {
	/** The offset of the panel from the edge `edgeX` of the reference. */
	x: number
	/** The offset of the panel from the edge `edgeY` of the reference. */
	y: number
	/** The edge of the reference on the horizontal axis that `x` starts from. */
	edgeX: AnchorEdgeX
	/** The edge of the reference on the vertical axis that `y` starts from. */
	edgeY: AnchorEdgeY
}

/** Snaps a length to 1/64 px. @internal */
const snap = (length: number) => Math.round(length * 64) / 64

/**
 * The custom properties on the panel that hold the anchor edges of the
 * reference that floating-ui measured. They are the fallback of `anchor()` (see
 * {@link anchoredStyles}).
 *
 * @internal
 */
const FALLBACK_LEFT = '--floating-anchor-left'

const FALLBACK_TOP = '--floating-anchor-top'

/**
 * Whether the browser supports CSS anchor positioning. The server and jsdom
 * have no `CSS.supports`, so they read `false`.
 *
 * @fallback anchor-positioning until enhanced
 * @internal
 */
export const anchorPositioning =
	typeof CSS !== 'undefined' &&
	typeof CSS.supports === 'function' &&
	CSS.supports('anchor-name: --a')

/**
 * Whether `reference` is in a subtree that `position: fixed` takes out of the
 * scroll of the page. A fixed ancestor is a positioned ancestor, so the
 * `offsetParent` chain holds it.
 *
 * @internal
 */
function inFixedSubtree(reference: HTMLElement) {
	for (let node: Element | null = reference; node; ) {
		if (getComputedStyle(node).position === 'fixed') return true

		node = node instanceof HTMLElement ? node.offsetParent : null
	}

	return false
}

/**
 * The edges of the reference that a placement holds the panel to. The side of
 * the placement gives the edge on its axis: the bottom edge for `bottom`. The
 * alignment gives the edge on the other axis: the center for no alignment, and
 * the start or the end edge for `start` or `end`. As in floating-ui, the start
 * edge of a `top` or a `bottom` panel is the right edge when `rtl` is true.
 *
 * @internal
 */
export function anchorEdges(
	placement: Placement,
	rtl: boolean,
): { edgeX: AnchorEdgeX; edgeY: AnchorEdgeY } {
	const [side, alignment] = placement.split('-') as [Side, Alignment | undefined]

	if (side === 'left' || side === 'right')
		return { edgeX: side, edgeY: alignedEdge(alignment, 'top', 'bottom') }

	const edgeX = rtl
		? alignedEdge(alignment, 'right', 'left')
		: alignedEdge(alignment, 'left', 'right')

	return { edgeX, edgeY: side }
}

/** The edge that `alignment` names, or the center for no alignment. @internal */
function alignedEdge<Edge extends string>(
	alignment: Alignment | undefined,
	start: Edge,
	end: Edge,
): Edge | 'center' {
	if (alignment === 'start') return start

	if (alignment === 'end') return end

	return 'center'
}

/** The fraction of the size of the reference at which each edge sits. @internal */
const EDGE_FRACTION: Record<AnchorEdgeX | AnchorEdgeY, number> = {
	left: 0,
	top: 0,
	center: 0.5,
	right: 1,
	bottom: 1,
}

/**
 * The point where the edges `edgeX` and `edgeY` of `rect` meet.
 *
 * @internal
 */
export function edgePoint(
	{ x, y, width, height }: Rect,
	edgeX: AnchorEdgeX,
	edgeY: AnchorEdgeY,
): Coords {
	return { x: x + width * EDGE_FRACTION[edgeX], y: y + height * EDGE_FRACTION[edgeY] }
}

/**
 * Records the final position of the panel as an offset from the anchor edges
 * of its reference (see {@link AnchorOffset}), for the anchored styles of
 * `useFloatingPosition`. It goes after each other middleware, so it reads the
 * final position. It also writes the anchor edges of the reference to the
 * fallback properties of the panel, as `size` writes its limits. Thus a
 * position pass that renders nothing still writes them.
 *
 * It records no offset for a reference that is not an element. It also
 * records none for an `absolute` panel on a reference in a fixed subtree. The
 * browser does not move such a panel when the page scrolls, and resolves the
 * anchor at the position before the scroll. It records none for a reference
 * under a transform in an engine that resolves the anchor without the
 * transform (see `anchorFollowsTransforms`). A panel with no offset keeps the
 * `transform` position of floating-ui.
 *
 * @internal
 */
export const anchorOffsetMiddleware: Middleware = {
	name: 'anchorOffset',
	async fn({ x, y, placement, rects, elements, platform, strategy }) {
		const { reference, floating } = elements

		if (!(reference instanceof HTMLElement)) return {}

		if (strategy === 'absolute' && inFixedSubtree(reference)) return {}

		if (!anchorFollowsTransforms() && inTransformedSubtree(reference)) return {}

		const rtl = (await platform.isRTL?.(floating)) ?? false

		const { edgeX, edgeY } = anchorEdges(placement, rtl)

		const { x: anchorX, y: anchorY } = edgePoint(rects.reference, edgeX, edgeY)

		floating.style.setProperty(FALLBACK_LEFT, `${anchorX}px`)

		floating.style.setProperty(FALLBACK_TOP, `${anchorY}px`)

		return {
			data: { x: snap(x - anchorX), y: snap(y - anchorY), edgeX, edgeY } satisfies AnchorOffset,
		}
	},
}

/**
 * What a position pass of an anchored panel shows: the placement, the offset,
 * and whether the reference is hidden. A scroll that the browser compensates
 * changes none of them. A pass that records no anchor offset gives
 * `undefined`, because the `transform` position changes at each pass.
 * The record of a middleware that gives no data is an empty object.
 *
 * @internal
 */
export function anchoredView({
	placement,
	middlewareData,
}: Pick<ComputePositionReturn, 'placement' | 'middlewareData'>) {
	const offset: Partial<AnchorOffset> | undefined = middlewareData.anchorOffset

	if (
		offset?.x === undefined ||
		offset.y === undefined ||
		offset.edgeX === undefined ||
		offset.edgeY === undefined
	)
		return undefined

	return `${placement} ${offset.edgeX} ${offset.x} ${offset.edgeY} ${offset.y} ${middlewareData.hide?.referenceHidden ?? false}`
}

/**
 * A random part of each anchor name, one for each copy of this module. Two
 * copies of the package on one page then make no common names.
 *
 * @internal
 */
const ANCHOR_SCOPE = Math.random().toString(36).slice(2, 8)

/** The count of the anchor names that this module gave. @internal */
let anchorCount = 0

/**
 * Gives an anchor name that is unique in the document. An anchor name is
 * global to the document, but `useId` is unique only in one React root. Two
 * roots can therefore give the same id, and a panel of one root then anchors
 * to the reference of the other.
 *
 * @internal
 */
export function takeAnchorName() {
	anchorCount += 1

	return `--floating-${ANCHOR_SCOPE}-${anchorCount}`
}

/**
 * Adds `name` to the inline `anchor-name` list of `element`, and returns the
 * function that removes it. A list keeps the name of each panel on a shared
 * reference, such as a menu trigger that also has a tooltip.
 *
 * @internal
 */
export function addAnchorName(element: HTMLElement, name: string) {
	const read = () =>
		element.style
			.getPropertyValue('anchor-name')
			.split(',')
			.map((entry) => entry.trim())
			.filter(Boolean)

	const write = (names: string[]) => {
		if (names.length > 0) element.style.setProperty('anchor-name', names.join(', '))
		else element.style.removeProperty('anchor-name')
	}

	write([...read().filter((entry) => entry !== name), name])

	return () => write(read().filter((entry) => entry !== name))
}

/**
 * The styles that place the panel against the CSS anchor of its reference.
 * When a scroll container between them scrolls, the browser moves the panel
 * with the reference in the same frame. This is also true when the scroll runs
 * off the main thread. A position that floating-ui writes as a `transform`
 * follows the scroll one frame late, after the `scroll` event, and the panel
 * shakes.
 *
 * The styles hold only the offset from the anchor edges, so a scroll does not
 * change them, and a change of the size of the reference does not move the
 * panel off its placement. The fallback of `anchor()` is the anchor edge of the
 * reference that floating-ui measured, which the middleware writes to the
 * panel. A browser can refuse the anchor, for example in a containing block
 * that the panel cannot see. It then puts the panel at the position of
 * floating-ui.
 *
 * @internal
 */
export function anchoredStyles(
	strategy: CSSProperties['position'],
	name: string,
	{ x, y, edgeX, edgeY }: AnchorOffset,
): CSSProperties {
	return {
		position: strategy,
		positionAnchor: name,
		left: `calc(anchor(${edgeX}, var(${FALLBACK_LEFT})) + ${x}px)`,
		top: `calc(anchor(${edgeY}, var(${FALLBACK_TOP})) + ${y}px)`,
	} as CSSProperties
}
