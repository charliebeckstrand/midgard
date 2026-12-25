'use client'

import { Maximize, Maximize2, ScanSearch, ZoomIn, ZoomOut } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { Icon } from '../icon'
import { IconButton } from '../icon-button'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from '../menu'
import { ToolbarGroup } from '../toolbar'
import type { PdfViewerProps } from './pdf-viewer'
import { pdfViewerMessages } from './pdf-viewer-messages'
import type { PdfViewerZoom } from './types'

/** Props for {@link PdfViewerZoomControls}. @internal */
type PdfViewerZoomControlsProps = {
	zoom: PdfViewerZoom
	disabled: boolean
	/** Shows the fit-to-width toggle after the reset. */
	fitToWidth: boolean
	/** Whether each control has its own button, or one button opens a menu of them. */
	layout: NonNullable<PdfViewerProps['zoomControls']>
	/** Shows the fit-to-width toggle unpressed, because a load that failed has no page to fit. */
	failed: boolean
}

/**
 * The button and the dropdown of the `'menu'` layout. It holds its own open state, so a change to
 * the `'buttons'` layout unmounts the state too, and the menu comes back closed.
 */
function ZoomMenu({ disabled, children }: { disabled: boolean; children: ReactNode }) {
	const [open, setOpen] = useState(false)

	// A document that leaves disables the button and closes its menu. The next document must not
	// open the menu again, so the state goes, and not only its effect.
	if (disabled && open) setOpen(false)

	const intl = useIntl()

	return (
		<Menu
			placement="bottom"
			// A sheet would cover the page that the reader zooms.
			sheet={false}
			open={open}
			onOpenChange={setOpen}
		>
			<MenuTrigger>
				<IconButton
					variant="plain"
					lockable={false}
					tooltip
					aria-label={intl.formatMessage(pdfViewerMessages.zoom)}
					icon={<Glyph icon={ScanSearch} />}
					disabled={disabled}
					data-slot="pdf-viewer-zoom-trigger"
				/>
			</MenuTrigger>
			<MenuContent>{children}</MenuContent>
		</Menu>
	)
}

/**
 * Zoom out / in / reset buttons, and the fit-to-width toggle where the viewer offers it. In
 * and out snap to the next discrete level above or below the current scale. Reset returns to
 * 1 under the `fit` of the viewer. The toggle is pressed while the page is at 1 under a width
 * fit. A press sets 1 under a width fit, and a second press sets 1 under a page fit. Buttons
 * disable at the ends of the level range, and where they would change nothing.
 *
 * With the `'menu'` layout, one button opens a menu of the same controls. Zoom in, zoom out, and
 * the toggle keep the menu open, so the reader can press them again.
 *
 * @internal
 */
export function PdfViewerZoomControls({
	zoom,
	disabled,
	fitToWidth,
	layout,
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

	const atMin = zoom.value <= minZoom
	const atMax = zoom.value >= maxZoom
	const atReset = zoom.value === 1 && zoom.fit === zoom.defaultFit

	if (layout === 'menu') {
		return (
			<ZoomMenu disabled={disabled}>
				<MenuItem closeOnAction={false} disabled={atMax} onAction={zoomIn}>
					<Icon icon={<Glyph icon={ZoomIn} />} />
					<MenuLabel>{intl.formatMessage(pdfViewerMessages.zoomIn)}</MenuLabel>
				</MenuItem>
				<MenuItem closeOnAction={false} disabled={atMin} onAction={zoomOut}>
					<Icon icon={<Glyph icon={ZoomOut} />} />
					<MenuLabel>{intl.formatMessage(pdfViewerMessages.zoomOut)}</MenuLabel>
				</MenuItem>
				<MenuItem disabled={atReset} onAction={resetZoom}>
					<Icon icon={<Glyph icon={Maximize} />} />
					<MenuLabel>{intl.formatMessage(pdfViewerMessages.resetZoom)}</MenuLabel>
				</MenuItem>
				{fitToWidth && (
					<MenuItem
						closeOnAction={false}
						checked={fittedToWidth}
						onAction={() => fitWidth(!fittedToWidth)}
					>
						<Icon icon={<Glyph icon={Maximize2} />} />
						<MenuLabel>{intl.formatMessage(pdfViewerMessages.fitToWidth)}</MenuLabel>
					</MenuItem>
				)}
			</ZoomMenu>
		)
	}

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
				disabled={disabled || atMin}
				onClick={zoomOut}
			/>
			<IconButton
				variant="plain"
				lockable={false}
				aria-label={intl.formatMessage(pdfViewerMessages.zoomIn)}
				tooltip={intl.formatMessage(pdfViewerMessages.zoomInTo, { percent: percent(nextLevelUp) })}
				icon={<Glyph icon={ZoomIn} />}
				disabled={disabled || atMax}
				onClick={zoomIn}
			/>
			<IconButton
				variant="plain"
				lockable={false}
				tooltip
				aria-label={intl.formatMessage(pdfViewerMessages.resetZoom)}
				icon={<Glyph icon={Maximize} />}
				disabled={disabled || atReset}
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
