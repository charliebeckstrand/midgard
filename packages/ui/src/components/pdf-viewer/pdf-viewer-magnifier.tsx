'use client'

import { FloatingPortal } from '@floating-ui/react'
import { usePortalContainer } from '../../primitives/portal/context'
import { k } from '../../recipes/kata/pdf-viewer'
import {
	usePdfViewerContext,
	usePdfViewerMagnifierContext,
	usePdfViewerPageContext,
} from './context'
import { hasRaster } from './pdf-viewer-document-cache'
import { PdfViewerPageImage } from './pdf-viewer-page-image'
import { lensOffset } from './use-pdf-viewer-magnifier'

/**
 * The hover loupe: a circular lens beside the cursor showing the page under it, magnified.
 *
 * @remarks It magnifies by rendering the page a second time rather than by re-rasterizing at
 * a higher scale. The lens holds a copy of the page frame inside a wrapper scaled about the
 * pointer. The wrapper takes the size of the frame from the read that locates the pointer, and
 * it is a size container. The copy is the same image, at the same size, wearing the same
 * styles. So
 * rotation, zoom and the centering all compose exactly as they do on the page itself. There
 * is no second copy of that arithmetic to keep in agreement. There is little work beyond
 * a paint either. The image is decoded already, and a bitmap draws onto the lens in one call.
 *
 * Portaled into the same container every other floating surface in the package resolves.
 * The viewport it sits over is a scroll container and would clip it. A consumer that
 * scopes portals with `<UIProvider portalContainer>` therefore does not find the lens
 * somewhere else.
 * `pointer-events: none` throughout, so the lens can never take the press meant for a
 * highlighted region beneath it.
 *
 * @internal
 */
export function PdfViewerMagnifier() {
	const { magnifierSettings } = usePdfViewerContext()

	const { page, scale, visible } = usePdfViewerPageContext()

	const { open, point, frame, setFloating, floatingProps, floatingStyles } =
		usePdfViewerMagnifierContext()

	const root = usePortalContainer()

	if (!magnifierSettings || !open || !point || !page || !hasRaster(page) || !visible) {
		return null
	}

	if (!frame) return null

	const { zoom, size } = magnifierSettings

	const offset = lensOffset(point, zoom)

	return (
		<FloatingPortal root={root ?? undefined}>
			<div
				ref={setFloating}
				{...floatingProps}
				data-slot="pdf-viewer-magnifier"
				aria-hidden
				className={k({ diameter: size }).viewport.page.magnifier.lens}
				style={floatingStyles}
			>
				<div
					className={k().viewport.page.magnifier.stage}
					style={{
						width: frame.width,
						height: frame.height,
						transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
					}}
				>
					<PdfViewerPageImage
						page={page}
						alt=""
						className={k().viewport.page.base}
						style={scale.page}
					/>
				</div>
			</div>
		</FloatingPortal>
	)
}
