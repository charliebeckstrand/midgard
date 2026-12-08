'use client'

import { NO_HOVER_QUERY } from '../utilities/media-query'
import { useMediaQuery } from './use-media-query'

/**
 * Whether the device has a pointer that can hover. The value is `true` on the
 * server and in the hydration render, so a device with a mouse does not render
 * again after the hydration.
 */
export function useHasHover(): boolean {
	return !useMediaQuery(NO_HOVER_QUERY)
}
