'use client'

import { Maximize, Maximize2, ZoomIn, ZoomOut } from 'lucide-react'
import { useMemo } from 'react'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { IconButton } from '../icon-button'
import { ToolbarGroup } from '../toolbar'
import { pdfViewerMessages } from './pdf-viewer-messages'
import type { PdfViewerZoom } from './types'

/** Props for {@link PdfViewerZoomControls}. @internal */
type PdfViewerZoomControlsProps = {
	zoom: PdfViewerZoom
	disabled: boolean
	/** Shows the fit-to-width toggle after the reset. */
	fitToWidth: boolean
	/** Shows the fit-to-width toggle unpressed, because a load that failed has no page to fit. */
	failed: boolean
}

/**
 * Zoom out / in / reset buttons, and the fit-to-width toggle where the viewer offers it. In
 * and out snap to the next discrete level above or below the current scale. Reset returns to
 * 1 under the `fit` of the viewer. The toggle is pressed while the page is at 1 under a width
 * fit. A press sets 1 under a width fit, and a second press sets 1 under a page fit. Buttons
 * disable at the ends of the level range, and where they would change nothing.
 *
 * @internal
 */
export function PdfViewerZoomControls({
	zoom,
	disabled,
	fitToWidth,
	failed,
}: PdfViewerZoomControlsProps) {
	const sortedLevels = useMemo(() => zoom.levels.toSorted((a, b) => a - b), [zoom.levels])

	const minZoom = sortedLevels[0] ?? 1
	const maxZoom = sortedLevels.at(-1) ?? 1

	const nextLevelUp = sortedLevels.find((level) => level > zoom.value + 1e-6) ?? maxZoom
	const nextLevelDown = sortedLevels.findLast((level) => level < zoom.value - 1e-6) ?? minZoom

	const zoomIn = () => zoom.setValue(nextLevelUp)
	const zoomOut = () => zoom.setValue(nextLevelDown)
	const resetZoom = () => zoom.fitTo(zoom.defaultFit)
	const fitWidth = (pressed: boolean) => zoom.fitTo(pressed ? 'width' : 'page')

	const fittedToWidth = zoom.value === 1 && zoom.fit === 'width'

	const intl = useIntl()

	const percent = (level: number) => intl.formatNumber(level, { style: 'percent' })

	return (
		<ToolbarGroup aria-label={intl.formatMessage(pdfViewerMessages.zoom)}>
			<IconButton
				variant="plain"
				lockable={false}
				aria-label={intl.formatMessage(pdfViewerMessages.zoomOut)}
				tooltip={intl.formatMessage(pdfViewerMessages.zoomOutTo, {
					percent: percent(nextLevelDown),
				})}
				icon={<Glyph icon={ZoomOut} />}
				disabled={disabled || zoom.value <= minZoom}
				onClick={zoomOut}
			/>
			<IconButton
				variant="plain"
				lockable={false}
				aria-label={intl.formatMessage(pdfViewerMessages.zoomIn)}
				tooltip={intl.formatMessage(pdfViewerMessages.zoomInTo, { percent: percent(nextLevelUp) })}
				icon={<Glyph icon={ZoomIn} />}
				disabled={disabled || zoom.value >= maxZoom}
				onClick={zoomIn}
			/>
			<IconButton
				variant="plain"
				lockable={false}
				tooltip
				aria-label={intl.formatMessage(pdfViewerMessages.resetZoom)}
				icon={<Glyph icon={Maximize} />}
				disabled={disabled || (zoom.value === 1 && zoom.fit === zoom.defaultFit)}
				onClick={resetZoom}
			/>
			{fitToWidth && (
				<IconButton
					variant="plain"
					lockable={false}
					tooltip
					aria-label={intl.formatMessage(pdfViewerMessages.fitToWidth)}
					icon={<Glyph icon={Maximize2} />}
					pressed={fittedToWidth && !failed}
					onPressedChange={fitWidth}
					disabled={disabled}
				/>
			)}
		</ToolbarGroup>
	)
}
