'use client'

import { useLayoutEffect, useSyncExternalStore } from 'react'
import { noopSubscribe } from '../../utilities/noop'
import { useContentHeightHost } from './context'

/** The server cannot measure a box, so no box is available there. */
const onServer = () => false

/**
 * Claims the height of its content for the enclosing box, such as a dashboard
 * tile, when the widget wants it and the box is available. A widget that
 * scrolls inside a box of fixed height calls it. While the claim holds, the
 * widget shows its content in the flow of the page, so the page has no scroll
 * region inside a scroll region.
 *
 * @remarks The hook holds the claim only while it returns `true`, so a widget
 * cannot claim a box that is not available. The reader renders again when the
 * box becomes available or stops being available.
 *
 * @param wants - Whether the widget can show its content in the flow.
 * @returns `true` while the claim holds. It is `false` outside a box, on the
 * server, and in the hydration render.
 *
 * @example
 * ```tsx
 * const flow = useContentHeightClaim(maxHeight === 'fill')
 * ```
 */
export function useContentHeightClaim(wants: boolean): boolean {
	const host = useContentHeightHost()

	const available = useSyncExternalStore(
		host?.subscribe ?? noopSubscribe,
		() => host?.available() ?? false,
		onServer,
	)

	const claims = wants && available

	useLayoutEffect(() => (claims ? host?.claim() : undefined), [claims, host])

	return claims
}
