'use client'

import { usePortalScope } from '../portal/context'
import { useContentHeightBox } from './context'

/**
 * Claims the height of its content for the enclosing box, such as a dashboard
 * tile that its `mount` does not hold back, when the widget wants it. A widget
 * that scrolls inside a box of fixed height calls it, and so does a chart that a
 * box of fixed height caps under the height of its ratio. When it returns `true`,
 * the widget stamps `data-content-height` on its root. The box then takes the
 * height of its content where it can, as a tile does in the re-pack of a narrow
 * board, so the document has no scroll region inside a scroll region.
 *
 * @remarks The value is the same on the server, in hydration, and after, so
 * the widget renders the same markup at each width. CSS alone decides if the
 * box takes the height of its content. Write the widget so that it fits a box
 * of fixed height and a box of auto height with the same markup.
 *
 * @param wants - Whether the widget can show its content in the flow.
 * @returns `true` in a box that can take the height of its content when the
 * widget wants it, else `false`. A widget in a portal that the box opens, such
 * as a dialog, is not in the box.
 *
 * @example
 * ```tsx
 * const claims = useContentHeightClaim(maxHeight === 'fill')
 *
 * return <div data-content-height={dataAttr(claims)}>…</div>
 * ```
 */
export function useContentHeightClaim(wants: boolean): boolean {
	const box = useContentHeightBox()

	const scope = usePortalScope()

	// A portal between the box and the widget ends the box.
	return wants && box?.scope === scope
}
