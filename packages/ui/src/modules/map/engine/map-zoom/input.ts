/**
 * The one reading of the public `zoom` prop. Held beside the transform it
 * bounds rather than in the hook that drives it. The plat can then gate its tab
 * stop and its touch policy on what the prop asks for, without holding any view
 * state. The contract is also testable without rendering a map.
 */

import { resolveOption } from '../../../../utilities/resolve-option'
import { MAP_ZOOM_FIT, MAP_ZOOM_MAX } from '../map-constants'
import type { MapZoomControlsPlacement } from '../types'
import { roundScale } from './transform'

/**
 * A key the reader holds to hand the wheel to the map. Only the shift key: a
 * trackpad pinch arrives as `ctrl` + wheel, and the browser's own page zoom
 * takes `ctrl` and `meta`. Either of those would fight the platform for a
 * gesture the reader means for something else.
 */
export type MapZoomModifier = 'shift'

/**
 * The options of `MapPlat`'s `zoom` prop. `true` zooms with the defaults of
 * each key.
 */
export type MapZoomOptions = {
	/**
	 * How far in the map zooms.
	 *
	 * The overview inset aims by its own pixels. From a limit of about a hundred
	 * up, a press on it lands only near a place. Such a map needs another
	 * single-pointer path to what it shows, such as a pick on a summary that lists
	 * its members.
	 * @defaultValue 8
	 */
	max?: number
	/**
	 * Which key hands the wheel to the map. Held, it both zooms and stops the
	 * page scrolling. Unheld, every wheel over the plot is the page's. A map
	 * inside a scrolling page therefore never swallows a scroll the reader
	 * meant for the page. Touch keeps the same bargain: one finger scrolls,
	 * two pan and pinch. A zoomed view has ground to pan to, so there one
	 * finger pans the map. At the fit, one finger scrolls the page again.
	 *
	 * The key arms the wheel but does not end it. A trackpad keeps sending
	 * after the fingers leave. What the key armed is swallowed to the end of
	 * its own momentum, rather than scrolling the page the moment the key
	 * goes. The zoom still stops with the key; only the coasting travel is
	 * absorbed.
	 *
	 * A wheel that never runs down is never taken. A mouse notch
	 * reports the same delta however long it turns. A reader who lets the key
	 * go and scrolls on therefore always reaches the page.
	 *
	 * `false` arms the wheel outright: a plain wheel zooms. The map hands the
	 * gesture back only where the view can no longer move, and the plot claims
	 * touch so one finger pans. It is the right choice for a map that owns its
	 * screen, and the wrong one for almost anything else. That is why it must
	 * be asked for.
	 *
	 * @defaultValue 'shift'
	 */
	modifier?: MapZoomModifier | false
	/**
	 * Shows the zoom-in, zoom-out, and reset buttons. Each button steps the
	 * view as the `+`, `-`, and `0` keys do, and speaks the same line. They sit
	 * in a gutter beside the `role="img"` plot, in a named group, so they never
	 * cover the geography and each is a tab stop of its own. A side places the
	 * group: `left` and `right` stack the buttons, centered on the height of the
	 * plot; `top` and `bottom` set them in a row, centered on its width. `true`
	 * is `right`. A button at the end of its range is `aria-disabled` and keeps
	 * the focus.
	 *
	 * The buttons are the single-pointer path to each scale, which WCAG 2.2
	 * SC 2.5.1 and SC 2.5.7 require: without them, only a pinch or the wheel
	 * zooms. They step the view about its center, so they do not move it to
	 * other ground: `overview` is the single-pointer path for the pan, up to the
	 * depth that `max` tells. Set
	 * `false` only where the page gives the reader another single-pointer path
	 * to each scale.
	 *
	 * @defaultValue true
	 */
	controls?: boolean | MapZoomControlsPlacement
	/**
	 * Shows the overview inset while the view is zoomed in: a thumbnail of the
	 * whole geography in a bottom corner of the plot, with a frame on the part
	 * the view shows. A press on the thumbnail centers the view there, and a
	 * drag on it moves the view along. It gives the pointer a single-pointer
	 * path to all of the ground (WCAG 2.2 SC 2.5.7), up to the depth that `max`
	 * tells. It also tells the reader where the view is. It sits on the side of the zoom buttons, or at the
	 * right where there are none.
	 *
	 * The inset is for the pointer alone, and takes no focus. The arrow keys
	 * already pan the view. While the plot holds the keyboard focus, the inset
	 * fades out, so it never covers the focused mark. At the fit, it does not
	 * show.
	 *
	 * Without the inset, only a drag pans a zoomed view. Set `false` only
	 * where the page gives the reader another single-pointer path to all of
	 * the ground.
	 *
	 * @defaultValue true
	 */
	overview?: boolean
}

/** What a `zoom` prop resolved to. @internal */
export type MapZoomSettings = {
	/** The ceiling of the scale, so a zoom-in control can tell that it is at the end. */
	max: number
	/** The key that arms the wheel, or `null` where a plain wheel zooms and the map claims touch. */
	modifier: MapZoomModifier | null
	/** The side of the zoom buttons, or `null` for none. */
	controls: MapZoomControlsPlacement | null
	/** Whether the overview inset shows on a zoomed view. */
	overview: boolean
}

/**
 * What a `zoom` prop asks for, or `null` where the map does not zoom.
 *
 * The modifier defaults to the shift key, so a map added to a page is safe to
 * scroll past before anyone thinks about it. The failure of the other default
 * is silent and lands on the reader, who finds the page stuck under their
 * pointer. Only `modifier: false` arms the wheel outright.
 *
 * A ceiling at or under the fit is no zoom at all: the fit is the floor. Such a
 * map could never move, and it must take none of what a zoom costs. It gets no
 * tab stop it cannot answer, no claim on touch, and no buttons.
 *
 * @internal
 */
export function mapZoomSettings(
	zoom: boolean | MapZoomOptions | undefined,
): MapZoomSettings | null {
	const options = resolveOption(zoom, ZOOM_DEFAULTS)

	if (options === null || options.max <= MAP_ZOOM_FIT) return null

	return {
		max: roundScale(options.max),
		modifier: options.modifier === false ? null : options.modifier,
		controls: controlsPlacement(options.controls),
		overview: options.overview,
	}
}

/**
 * The side of the zoom buttons, or `null` for none. `true` is the end of a
 * physical row: `right`.
 */
function controlsPlacement(
	controls: boolean | MapZoomControlsPlacement,
): MapZoomControlsPlacement | null {
	if (controls === false) return null

	return controls === true ? 'right' : controls
}

/**
 * The value of each key that a `zoom` prop does not set. The modifier is the
 * shift key unless the prop says otherwise.
 */
const ZOOM_DEFAULTS: Required<MapZoomOptions> = {
	max: MAP_ZOOM_MAX,
	modifier: 'shift',
	controls: true,
	overview: true,
}
