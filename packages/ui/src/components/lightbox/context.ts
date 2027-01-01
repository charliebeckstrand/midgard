'use client'

import { createContext } from '../../core/create-context'
import type { LightboxLoad, LightboxPhoto } from './types'

/** The state that a {@link Lightbox} root gives to its triggers and its viewer. @internal */
export type LightboxContextValue = {
	photos: readonly LightboxPhoto[]
	/**
	 * The index of the photo that the viewer shows, or `null` while the viewer
	 * is closed. It holds the last photo through the flight back to its
	 * thumbnail, so that thumbnail stays empty until the photo lands in it.
	 */
	shown: number | null
	/**
	 * The index of the photo that the viewer shows, or `undefined` while the
	 * viewer is closed or closing. The trigger of that photo stamps `data-open`.
	 */
	current: number | undefined
	/** Opens the viewer at a photo. */
	show: (index: number) => void
	/** Records the image of the thumbnail of a photo. It returns the cleanup that removes it. */
	register: (index: number, image: HTMLImageElement) => () => void
	/** The image of the thumbnail of a photo, if a trigger renders one. */
	thumbnail: (index: number) => HTMLImageElement | undefined
	/** How the thumbnail at a URL loaded, or `undefined` while it loads. */
	getLoad: (source: string) => LightboxLoad | undefined
	/** Records how the thumbnail at a URL loaded. The first record for a URL holds. */
	record: (source: string, load: LightboxLoad) => void
}

/**
 * Reads the state of the enclosing {@link Lightbox}. It throws outside a root.
 *
 * @internal
 */
export const [LightboxContext, useLightboxContext] = createContext<LightboxContextValue>('Lightbox')

/**
 * The layer that a {@link LightboxEdge} renders in, or `null` until the viewer mounts it.
 *
 * @internal
 */
export const [LightboxEdgeContext, useLightboxEdgeLayer] = createContext<HTMLElement | null>(
	'LightboxEdge',
	{ default: null },
)
