'use client'

import { BESIDE_QUERY } from '../../core/lightbox/variants'
import { useMediaQuery } from '../../hooks/use-media-query'

/**
 * Whether a `LightboxAside` is beside the photo on this screen, and not under it. Read it for what
 * a press does or for an ARIA state. For a style, use the `lightbox-beside` variant, which the
 * first paint of a server render also has.
 *
 * @returns `true` beside the photo. It is `false` on the server and in the hydration render.
 */
export function useLightboxBeside(): boolean {
	return useMediaQuery(BESIDE_QUERY)
}
