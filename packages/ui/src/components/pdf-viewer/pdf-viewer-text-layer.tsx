'use client'

import type { CSSProperties } from 'react'
import { useEffect, useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { k } from '../../recipes/kata/pdf-viewer'
import { noop } from '../../utilities/noop'
import { usePdfViewerContext } from './context'
import { steadySelection } from './pdf-viewer-text-selection'

/**
 * The text of a `src` document over the image of the page, as clear runs that the reader
 * selects and copies. It renders nothing for a page with no text, such as a scan.
 *
 * @remarks The layer has the box and the transform of the page image, so a run stays over its
 * ink at each zoom and rotation. The sizes of the runs come from `--pdf-point`, which is in the
 * container units of the page frame. A resize therefore draws no text again.
 *
 * It is also the text alternative of the page for a screen reader (WCAG 1.1.1), except on a page
 * with OCR `data`, whose text follows the image. The layer is then hidden from the reader.
 * @internal
 */
export function PdfViewerTextLayer() {
	const { documentText, ocrText, activePage, scale, visible, magnifierSettings } =
		usePdfViewerContext()

	const ref = useRef<HTMLDivElement>(null)

	useEffect(() => {
		const layer = ref.current

		if (!layer || !documentText) return

		let current = true

		let release = noop

		documentText.draw().then(
			(runs) => {
				if (!current) return

				layer.replaceChildren(runs)

				release = steadySelection(runs)
			},
			// A page whose text does not draw keeps its image, and has no selection.
			noop,
		)

		return () => {
			current = false

			release()

			layer.replaceChildren()
		}
	}, [documentText])

	if (!documentText || !visible) return null

	return (
		<div
			ref={ref}
			data-slot="pdf-viewer-text-layer"
			dir="ltr"
			aria-hidden={ariaAttr(ocrText !== null)}
			className={k({ loupe: magnifierSettings !== null }).viewport.page.text}
			style={
				{
					...scale.page,
					'--pdf-point': `calc(${scale.page.width} / ${activePage?.pointWidth})`,
				} as CSSProperties
			}
		/>
	)
}
