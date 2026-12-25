'use client'

import { useCallback } from 'react'
import type { PdfViewerDocumentFocus } from './use-pdf-viewer-document'

/** Inputs to {@link usePdfViewerRasterWidth}. @internal */
type PdfViewerRasterWidthOptions = {
	/** Gives the width to the cache, or `null` where no raster comes from it. */
	sizeRaster: PdfViewerDocumentFocus['sizeRaster'] | null
	/** The 0-based index of the page in the frame. */
	index: number
	/**
	 * Whether the page shows rotated by 90 or 270 degrees. The width of the page is then the
	 * height of the frame.
	 */
	transposed: boolean
}

/**
 * Gives the cache the width of a page on screen, from the frame of the page.
 *
 * @returns The ref callback of the frame.
 * @remarks CSS sizes the frame, so only a `ResizeObserver` knows its size. The observer gives
 * the width to the cache and does not set state. Thus a resize of the viewport, for example
 * each frame of a rail that slides open, does not render the viewer again.
 *
 * The callback also reads the width at the mount. The observer reports after the effects of a page
 * turn, and the queue would start a neighbor before the sharp raster of the new page.
 * @internal
 */
export function usePdfViewerRasterWidth({
	sizeRaster,
	index,
	transposed,
}: PdfViewerRasterWidthOptions): (frame: HTMLElement | null) => (() => void) | undefined {
	return useCallback(
		(frame: HTMLElement | null) => {
			if (!frame || !sizeRaster) return

			const report = (width: number, height: number) =>
				sizeRaster(index, transposed ? height : width)

			let withdraw = report(frame.clientWidth, frame.clientHeight)

			const observer = new ResizeObserver(([entry]) => {
				if (entry) withdraw = report(entry.contentRect.width, entry.contentRect.height)
			})

			observer.observe(frame)

			return () => {
				observer.disconnect()

				withdraw()
			}
		},
		[sizeRaster, index, transposed],
	)
}
