import { announce } from '../../core/announcer'
import { defineMessage, defineMessages } from '../../primitives/intl/intl-messages'
import type { IntlShape, TypedMessageDescriptor } from '../../primitives/intl/types'
import { MAP_ZOOM_FIT } from './engine/map-constants'
import { type MapZoomKey, zoomKeyFactor } from './engine/map-zoom/gesture'
import type { MapZoomCursor } from './use-map-zoom'

/**
 * The messages of a map. They head the value column of the data table, name
 * the zoom buttons, announce a zoom reset, and name each mark kind. The legend
 * takes the name of the chart legend (`chartMessages.legend`).
 *
 * @internal
 */
export const mapMessages = defineMessages({
	detail: {
		id: 'ui.map.detail',
		defaultMessage: 'Detail',
		description:
			'The header of the value column of the data table of a map, when the map gives no name for the colored field.',
	},
	zoomReset: {
		id: 'ui.map.zoomReset',
		defaultMessage: 'Zoom reset',
		description: 'Spoken when a key or the reset button puts the zoom of a map back to its fit.',
	},
	zoomControls: {
		id: 'ui.map.zoomControls',
		defaultMessage: 'Zoom',
		description: 'The name of the group of zoom buttons of a map.',
	},
	zoomIn: {
		id: 'ui.map.zoomIn',
		defaultMessage: 'Zoom in',
		description: 'The name of the button that zooms a map in one step.',
	},
	zoomOut: {
		id: 'ui.map.zoomOut',
		defaultMessage: 'Zoom out',
		description: 'The name of the button that zooms a map out one step.',
	},
	zoomFit: {
		id: 'ui.map.zoomFit',
		defaultMessage: 'Reset zoom',
		description: 'The name of the button that puts the zoom of a map back to its fit.',
	},
	route: {
		id: 'ui.map.kind.route',
		defaultMessage: 'Route',
		description:
			'The value cell of the data table of a map for a route that the map gives no detail for.',
	},
	point: {
		id: 'ui.map.kind.point',
		defaultMessage: 'Point',
		description:
			'The value cell of the data table of a map for a point that the map gives no detail for.',
	},
	marker: {
		id: 'ui.map.kind.marker',
		defaultMessage: 'Marker',
		description:
			'The value cell of the data table of a map for a pair of pins, a start and an end, that the map gives no detail for.',
	},
	geofence: {
		id: 'ui.map.kind.geofence',
		defaultMessage: 'Geofence',
		description:
			'The value cell of the data table of a map for a zone drawn over the map that the map gives no detail for.',
	},
})

/**
 * The announcement of a zoom step, such as "Zoom 150%". It takes the `scale`
 * as a share of the fit, where `1` is the fit.
 *
 * @internal
 */
export const mapZoomMessage: TypedMessageDescriptor<{ scale: number }> = defineMessage<{
	scale: number
}>({
	id: 'ui.map.zoom',
	defaultMessage: 'Zoom {scale, number, percent}',
	description:
		'Spoken when a key or a zoom button zooms a map in or out, with the zoom as a percent of the fit, such as "Zoom 150%".',
})

/**
 * Steps or resets the zoom for a zoom key or a zoom button, and speaks the
 * result. The scale change shows only on the `aria-hidden` plot. A step speaks
 * the new scale as a percent of the fit, and a reset speaks "Zoom reset". The
 * zoom keys and the zoom buttons speak the same lines.
 *
 * @internal
 */
export function speakZoom(intl: IntlShape, cursor: MapZoomCursor, scale: MapZoomKey): void {
	if (scale === 'fit') {
		cursor.fit()

		announce(intl.formatMessage(mapMessages.zoomReset))

		return
	}

	const { k } = cursor.stepZoom(zoomKeyFactor(scale))

	announce(intl.formatMessage(mapZoomMessage, { scale: k / MAP_ZOOM_FIT }))
}

/**
 * The text of a region or a mark that the map holds selected, such as "Ohio,
 * 12 stores, selected". The keyboard cursor speaks it on a step onto the stop,
 * and after a pick selects the stop. The data table names the row of the stop
 * with it. It takes the `readout` of the stop, or the name of the row.
 *
 * @internal
 */
export const mapSelectedStopMessage: TypedMessageDescriptor<{ readout: string }> = defineMessage<{
	readout: string
}>({
	id: 'ui.map.selectedStop',
	defaultMessage: '{readout}, selected',
	description:
		'The text of a region or a mark of a map that the map holds selected. A screen reader hears it as the keyboard cursor moves onto it or a pick selects it, such as "Ohio, 12 stores, selected". It also names the row of the data table, such as "Ohio, selected".',
})

/**
 * What the keyboard cursor speaks after a pick removes the stop from the
 * selection, such as "Ohio, 12 stores, not selected". It takes the `readout` of
 * the stop.
 *
 * @internal
 */
export const mapUnselectedStopMessage: TypedMessageDescriptor<{ readout: string }> = defineMessage<{
	readout: string
}>({
	id: 'ui.map.unselectedStop',
	defaultMessage: '{readout}, not selected',
	description:
		'What a screen reader hears after a pick on a map removes a region or a mark from the selection, such as "Ohio, 12 stores, not selected".',
})
