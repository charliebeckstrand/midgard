import type { ComputePositionReturn, Middleware } from '@floating-ui/react'
import type { CSSProperties } from 'react'
import { anchorFollowsTransforms, inTransformedSubtree } from '../../utilities/anchor-transforms'

/**
 * The position of the panel as an offset from its reference, in the
 * coordinates of the containing block of the panel. The offset is snapped to
 * 1/64 px, the layout unit of the browser, so a scroll does not change it.
 *
 * @internal
 */
export type AnchorOffset = {
	/** The offset of the panel from the left edge of the reference. */
	x: number
	/** The offset of the panel from the top edge of the reference. */
	y: number
}

/** Snaps a length to 1/64 px. @internal */
const snap = (length: number) => Math.round(length * 64) / 64

/**
 * The custom properties on the panel that hold the edges of the reference that
 * floating-ui measured. They are the fallback of `anchor()` (see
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
 * Records the final position of the panel as an offset from its reference,
 * for the anchored styles of `useFloatingPosition`. It goes after each other
 * middleware, so it reads the final position. It also writes the edges of the
 * reference to the fallback properties of the panel, as `size` writes its
 * limits. Thus a position pass that renders nothing still writes them.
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
	fn({ x, y, rects, elements, strategy }) {
		const { reference, floating } = elements

		if (!(reference instanceof HTMLElement)) return {}

		if (strategy === 'absolute' && inFixedSubtree(reference)) return {}

		if (!anchorFollowsTransforms() && inTransformedSubtree(reference)) return {}

		const { x: left, y: top } = rects.reference

		floating.style.setProperty(FALLBACK_LEFT, `${left}px`)

		floating.style.setProperty(FALLBACK_TOP, `${top}px`)

		return { data: { x: snap(x - left), y: snap(y - top) } satisfies AnchorOffset }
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

	if (offset?.x === undefined || offset.y === undefined) return undefined

	return `${placement} ${offset.x} ${offset.y} ${middlewareData.hide?.referenceHidden ?? false}`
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
 * The styles hold only the offset, so a scroll does not change them. The
 * fallback of `anchor()` is the edge of the reference that floating-ui
 * measured, which the middleware writes to the panel. A browser can refuse the
 * anchor, for example in a containing block that the panel cannot see. It then
 * puts the panel at the position of floating-ui.
 *
 * @internal
 */
export function anchoredStyles(
	strategy: CSSProperties['position'],
	name: string,
	offset: AnchorOffset,
): CSSProperties {
	return {
		position: strategy,
		positionAnchor: name,
		left: `calc(anchor(left, var(${FALLBACK_LEFT})) + ${offset.x}px)`,
		top: `calc(anchor(top, var(${FALLBACK_TOP})) + ${offset.y}px)`,
	} as CSSProperties
}
