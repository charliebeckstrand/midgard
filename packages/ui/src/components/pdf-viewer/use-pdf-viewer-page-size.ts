'use client'

import { useCallback, useMemo, useState } from 'react'
import type { Size } from '../../utilities/size'
import type { PdfViewerPage } from './types'

/** Active-page sizing returned by {@link usePdfViewerPageSize}. @internal */
type PageSizeResult = {
	/** Intrinsic page size: caller-supplied dimensions, the measured natural size, or `null` pre-load. */
	pageSize: Size | null
	/** Records the natural size of the active page's `<img>`, once it loaded. */
	measureImage: (image: HTMLImageElement) => void
}

/**
 * Resolves the active page's intrinsic dimensions. Prefers caller-supplied
 * `width`/`height` from the page model, then falls back to the natural
 * dimensions of the loaded `<img>`.
 *
 * @remarks The measured size belongs to the `src` of the image. A page with another `src` does
 * not inherit it, and a new document that keeps the image keeps its size, because an `<img>`
 * whose `src` stays fires no new `load` event.
 * @returns `{ pageSize, measureImage }`: the resolved size, and the function that measures
 * the `<img>`.
 * @internal
 */
export function usePdfViewerPageSize(activePage: PdfViewerPage | undefined): PageSizeResult {
	const [measured, setMeasured] = useState<{ src: string | undefined; size: Size } | null>(null)

	const src = activePage?.src

	// Stable identity on the primitive dimensions: `pageSize` flows through the
	// page scale into the PdfViewerContext memo, so a fresh literal every render
	// would defeat it. Memoize only the caller size and fall back with `??`, so a
	// caller-dimensioned page keeps one identity even across the natural-size
	// measurement its `<img>` load triggers.
	const callerWidth = activePage?.width

	const callerHeight = activePage?.height

	const callerSize = useMemo<Size | null>(
		() => (callerWidth && callerHeight ? { width: callerWidth, height: callerHeight } : null),
		[callerWidth, callerHeight],
	)

	const pageSize = callerSize ?? (measured && measured.src === src ? measured.size : null)

	const measureImage = useCallback(
		(image: HTMLImageElement) =>
			setMeasured({ src, size: { width: image.naturalWidth, height: image.naturalHeight } }),
		[src],
	)

	return { pageSize, measureImage }
}
