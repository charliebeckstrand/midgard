'use client'

import { useCallback, useState } from 'react'
import type { Size } from '../../utilities/size'
import type { PdfViewerPage } from './types'

/** The sizes of the pages, returned by {@link usePdfViewerPageSize}. @internal */
type PageSizeResult = {
	/** The intrinsic size of a page: its own dimensions, else the size of its image, else `null`. */
	getPageSize: (page: PdfViewerPage | undefined) => Size | null
	/** Records the natural size of the `<img>` of `page`, once it loaded. */
	measureImage: (page: PdfViewerPage, image: HTMLImageElement) => void
}

/** No measured image yet. One identity for each viewer whose pages carry their size. */
const NONE: ReadonlyMap<string, Size> = new Map()

/**
 * Resolves the intrinsic dimensions of the pages. Prefers the `width` and `height` of the page
 * model, then falls back to the natural dimensions of the loaded `<img>`.
 *
 * @remarks The measured size belongs to the `src` of the image. A page with another `src` does
 * not inherit it, and a new document that keeps the image keeps its size, because an `<img>`
 * whose `src` stays fires no new `load` event. A page that shows again keeps its size also.
 * @internal
 */
export function usePdfViewerPageSize(): PageSizeResult {
	const [measured, setMeasured] = useState(NONE)

	const getPageSize = useCallback(
		(page: PdfViewerPage | undefined) => {
			if (!page) return null

			const { src, width, height } = page

			return width && height ? { width, height } : (measured.get(src) ?? null)
		},
		[measured],
	)

	const measureImage = useCallback(
		({ src }: PdfViewerPage, { naturalWidth: width, naturalHeight: height }: HTMLImageElement) =>
			setMeasured((prev) => {
				const known = prev.get(src)

				if (known?.width === width && known.height === height) return prev

				return new Map(prev).set(src, { width, height })
			}),
		[],
	)

	return { getPageSize, measureImage }
}
