'use client'

import type { CSSProperties } from 'react'
import { useCallback } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import type { PdfViewerSlot } from './types'

/** Props for {@link PdfViewerPageImage}. @internal */
type PdfViewerPageImageProps = {
	page: PdfViewerSlot
	/** The accessible name of the page. Empty for a copy that assistive technology must skip. */
	alt: string
	className?: string
	style?: CSSProperties
	/**
	 * Receives the `<img>` when it has its natural size: on its load, and at the mount where it
	 * loaded before. A bitmap page does not call it, because its slot carries its size.
	 */
	onMeasure?: (image: HTMLImageElement) => void
}

/**
 * Shows the full raster of a page: an `<img>` for a blob URL or a caller's image, and a
 * `<canvas>` for a bitmap.
 *
 * @remarks The `src` path keeps its pages as bitmaps, so a render costs no encode. The canvas
 * takes the name of the page through `role="img"`, as the `<img>` takes it through `alt`.
 * @internal
 */
export function PdfViewerPageImage({
	page,
	alt,
	className,
	style,
	onMeasure,
}: PdfViewerPageImageProps) {
	// An image that loaded before hydration fires no `load` event for React.
	const measureLoaded = useCallback(
		(image: HTMLImageElement | null) => {
			if (image?.complete && image.naturalWidth > 0) onMeasure?.(image)
		},
		[onMeasure],
	)

	if (page.bitmap) {
		return <PdfViewerBitmap bitmap={page.bitmap} alt={alt} className={className} style={style} />
	}

	return (
		<img
			ref={measureLoaded}
			data-slot="pdf-viewer-page-image"
			src={page.src}
			alt={alt}
			className={className}
			style={style}
			onLoad={(event) => onMeasure?.(event.currentTarget)}
		/>
	)
}

/**
 * Draws a bitmap onto a canvas at its own size. The styles scale the canvas as they scale an
 * image.
 *
 * @remarks The draw is in the ref callback of the canvas, so the page is on the canvas in the
 * frame that mounts it. The callback changes with `bitmap`, so React runs the cleanup and then
 * draws the new bitmap. The cleanup frees the backing store, and does not wait for the collector.
 *
 * A viewer in a hidden `Activity` does not hold its document, so the cache can close the bitmap.
 * The reveal then attaches the canvas with the closed bitmap, before the viewer reads the cache
 * again. A closed bitmap has a width of 0 and `drawImage` throws on it, so the canvas stays empty.
 * @internal
 */
function PdfViewerBitmap({
	bitmap,
	alt,
	className,
	style,
}: {
	bitmap: ImageBitmap
	alt: string
	className?: string
	style?: CSSProperties
}) {
	const draw = useCallback(
		(canvas: HTMLCanvasElement) => {
			canvas.width = bitmap.width
			canvas.height = bitmap.height

			if (bitmap.width > 0) canvas.getContext('2d')?.drawImage(bitmap, 0, 0)

			return () => {
				canvas.width = 0
				canvas.height = 0
			}
		},
		[bitmap],
	)

	return (
		<canvas
			ref={draw}
			data-slot="pdf-viewer-page-image"
			role={alt ? 'img' : undefined}
			aria-label={alt || undefined}
			aria-hidden={ariaAttr(!alt)}
			className={className}
			style={style}
		/>
	)
}
