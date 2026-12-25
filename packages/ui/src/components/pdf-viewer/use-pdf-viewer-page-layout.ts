'use client'

import { usePdfViewerContext } from './context'
import type { PdfViewerSlot } from './types'
import { readPointSize, usePdfViewerPageScale } from './use-pdf-viewer-page-scale'

/**
 * The turn and the CSS size of one page of the viewer.
 *
 * @returns The rotation, the scale, and whether the size of the page is known.
 * @internal
 */
export function usePdfViewerPageLayout(page: PdfViewerSlot | undefined, pageNumber: number) {
	const { getRotation, getPageSize, reservedSize, zoom } = usePdfViewerContext()

	const rotation = getRotation(pageNumber)

	const pageSize = getPageSize(page)

	const scale = usePdfViewerPageScale({
		pageSize,
		pointSize: readPointSize(page),
		reservedSize,
		rotation,
		zoom: zoom.value,
		hasContent: true,
		fit: zoom.fit,
	})

	return { rotation, scale, visible: pageSize !== null }
}
