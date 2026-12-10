import type { Middleware, Placement } from '@floating-ui/react'
import type { AnchorOffset } from './floating-anchor'
import { anchorEdges, edgePoint } from './floating-anchor'

/**
 * Wraps a middleware chain so that a closed panel holds its shape while it
 * animates out. The chain runs only while `isOpen` gives `true`. After it, a
 * hold middleware records the placement and the offset of the panel from the
 * anchor edges of the reference. In a pass of a closed panel, the hold
 * middleware puts the panel at that offset from the edges where they are now.
 *
 * A pick can resize the reference as it closes the panel, as a Listbox option
 * with a shorter label does. The pass that follows then writes no new size on
 * the panel, and gives it no new shift or side. The panel still follows its reference when a
 * scroll moves it, and the middleware after the chain, such as the hide
 * middleware, still runs.
 *
 * @param middleware - The chain that places an open panel.
 * @param isOpen - Gives the open state of the last commit.
 * @returns The chain for `computePosition`. Each call gives a hold of its own.
 * @internal
 */
export function holdWhileClosed(middleware: Middleware[], isOpen: () => boolean): Middleware[] {
	// The placement and the anchor offset of the last pass of the open panel.
	let held: (AnchorOffset & { placement: Placement }) | undefined

	const hold: Middleware = {
		name: 'hold',
		async fn({ x, y, placement, rects, elements, platform }) {
			if (isOpen() || !held) {
				const rtl = (await platform.isRTL?.(elements.floating)) ?? false

				const { edgeX, edgeY } = anchorEdges(placement, rtl)

				const edge = edgePoint(rects.reference, edgeX, edgeY)

				held = { placement, x: x - edge.x, y: y - edge.y, edgeX, edgeY }

				return {}
			}

			if (placement !== held.placement) return { reset: { placement: held.placement } }

			const edge = edgePoint(rects.reference, held.edgeX, held.edgeY)

			return { x: edge.x + held.x, y: edge.y + held.y }
		},
	}

	return [
		...middleware.map(
			(step): Middleware => ({ ...step, fn: (state) => (isOpen() ? step.fn(state) : {}) }),
		),
		hold,
	]
}
