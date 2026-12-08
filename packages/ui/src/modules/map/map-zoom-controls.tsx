'use client'

import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { IconButton } from '../../components/icon-button'
import { cn } from '../../core/cn'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/map'
import { legendAside } from '../chart/engine/chart-legend/schema'
import { MAP_ZOOM_FIT } from './engine/map-constants'
import type { MapZoomControlsPlacement } from './engine/types'
import { mapMessages } from './map-messages'
import type { MapZoom } from './use-map-zoom'
import { zoomByKey } from './use-map-zoom'

/**
 * The zoom-in, zoom-out, and reset buttons of a zooming map: the single-pointer
 * path to each scale that a pinch, the wheel, or the zoom keys reach (WCAG 2.2
 * SC 2.5.1 and SC 2.5.7). Each button steps the view through the same calls as
 * the keys, and speaks the same line. A step keeps the center of the view, so
 * the single-pointer path for the pan is the overview inset
 * (`MapZoomOverview`).
 *
 * @remarks The group sits beside the `role="img"` plot, not in it. The image
 * role makes each descendant presentational, so a button in the plot has no
 * name and no role.
 *
 * @internal
 */
export function MapZoomControls({
	zoom,
	placement,
}: {
	zoom: MapZoom
	/** The side of the plot the group sits on: a row above or below, a stack beside. */
	placement: MapZoomControlsPlacement
}) {
	const intl = useIntl()

	const { transform, max, cursor } = zoom

	// The constrained view at the fit has no offset, so the scale alone tells it.
	const fitted = transform.k <= MAP_ZOOM_FIT

	// The tooltips face away from the plot, across the axis of the group. A
	// flip then puts a tooltip on the plot, never on the next button.
	const tooltip = { content: true, placement }

	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset is a form part, and the group holds no field.
		<div
			role="group"
			data-slot="map-zoom-controls"
			aria-label={intl.formatMessage(mapMessages.zoomControls)}
			className={cn(k.zoomControls.base, !legendAside(placement) && k.zoomControls.row)}
		>
			<IconButton
				variant="plain"
				lockable={false}
				tooltip={tooltip}
				aria-label={intl.formatMessage(mapMessages.zoomIn)}
				icon={<Glyph icon={ZoomIn} />}
				disabled={transform.k >= max}
				onClick={() => zoomByKey(intl, cursor, 'in')}
			/>
			<IconButton
				variant="plain"
				lockable={false}
				tooltip={tooltip}
				aria-label={intl.formatMessage(mapMessages.zoomOut)}
				icon={<Glyph icon={ZoomOut} />}
				disabled={fitted}
				onClick={() => zoomByKey(intl, cursor, 'out')}
			/>
			<IconButton
				variant="plain"
				lockable={false}
				tooltip={tooltip}
				aria-label={intl.formatMessage(mapMessages.zoomFit)}
				icon={<Glyph icon={Maximize} />}
				disabled={fitted}
				onClick={() => zoomByKey(intl, cursor, 'fit')}
			/>
		</div>
	)
}
