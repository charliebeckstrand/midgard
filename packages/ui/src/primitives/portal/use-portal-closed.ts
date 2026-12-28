'use client'

import { use, useCallback } from 'react'
import { CLOSED_OVERLAY_ATTRIBUTE } from '../../core/overlay/base'
import { PortalSurfaceContext } from './context'

/** Matches the root of a closed `Overlay`, or of a closed `FloatingSurface`, in its exit. */
const CLOSED = `[${CLOSED_OVERLAY_ATTRIBUTE}], [data-slot="floating-surface"]:not([data-open])`

/**
 * Gives a function that tells whether the nearest surface around the caller is
 * closed and plays its exit. Call it in an event, not during render.
 *
 * @remarks A surface that closes blurs the focused field in it. That blur is not
 * the reader who leaves the field, so a message that a blur shows must not show
 * for it. Otherwise the message shows for the time of the exit, and moves the
 * panel. A value that a blur commits still commits.
 *
 * The function reads the node of the surface, because the surface marks its
 * node before that blur, and `AnimatePresence` holds the props of its content.
 *
 * @returns A function with one identity for the life of the surface. It gives
 * `false` on the page, outside each surface.
 * @internal
 */
export function usePortalClosed(): () => boolean {
	const getSurface = use(PortalSurfaceContext)

	return useCallback(() => getSurface?.()?.matches(CLOSED) ?? false, [getSurface])
}
