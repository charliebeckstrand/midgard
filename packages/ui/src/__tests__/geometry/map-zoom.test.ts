// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { clusterPoints } from '../../modules/map/engine/map-cluster/group'
import { POINT_RADIUS } from '../../modules/map/engine/map-constants'
import { clientToFrame, frameToClient } from '../../modules/map/engine/map-projection/frame'
import {
	mapZoomKey,
	pointerGap,
	pointerMidpoint,
	wheelDecays,
	wheelPush,
	wheelTravel,
	wheelZoomFactor,
	zoomKeyFactor,
} from '../../modules/map/engine/map-zoom/gesture'
import { mapZoomSettings } from '../../modules/map/engine/map-zoom/input'
import type { MapTransform } from '../../modules/map/engine/map-zoom/transform'
import {
	MAP_FIT_TRANSFORM,
	NO_ROOM,
	applyTransform,
	centerTransform,
	constrainTransform,
	overlayRoom,
	panTransform,
	sameTransform,
	showTransform,
	transformAttribute,
	zoomTransform,
} from '../../modules/map/engine/map-zoom/transform'
import type { LngLat, MapPoint2D } from '../../modules/map/engine/types'
import { FLOAT } from '../helpers/geometry/tolerance'
import { englishRadius, flatProjector } from '../helpers/map-flat'

/**
 * Two zoom steps and an inverse compose three scales, so the focused point can
 * drift by this bound in frame units.
 */
const FOCUS_TOLERANCE = 5e-7

/** The product of a zoom factor and its reciprocal can miss one by this rounding noise. */
const RECIPROCAL_TOLERANCE = 5e-13

/**
 * The zoom's pure half: the transform the layer draws through, the gestures that
 * move it, and the two places a scale has to reach past the layer, the
 * frame-to-viewport conversion the readout anchors by, and the pixel merge
 * distance the dots group under.
 */

const VIEW = { width: 400, height: 200 }

const MAX = 8

/** The plot SVG's box, as `getBoundingClientRect` reports it for a measured frame. */
const BOX = { left: 0, top: 0, width: 400, height: 200 }

describe('mapZoomSettings', () => {
	const DEFAULTS = { max: 8, modifier: 'shift', controls: 'right', overview: true }

	it("reads the prop's on-forms to one ceiling, armed by the shift key", () => {
		// The default the other way round would let a map dropped into a page
		// swallow a scroll, which fails silently and strands the reader.
		expect(mapZoomSettings(true)).toEqual(DEFAULTS)

		expect(mapZoomSettings({ max: 12 })).toEqual({ ...DEFAULTS, max: 12 })

		expect(mapZoomSettings({})).toEqual(DEFAULTS)

		// The ceiling sits on the grid of the scale, so a view reaches it.
		expect(mapZoomSettings({ max: 20 / 3 })).toEqual({ ...DEFAULTS, max: 6.6667 })

		expect(mapZoomSettings({ modifier: 'shift' })).toEqual(DEFAULTS)
	})

	it('arms the wheel outright only where the prop asks it to', () => {
		expect(mapZoomSettings({ modifier: false })).toEqual({ ...DEFAULTS, modifier: null })

		expect(mapZoomSettings({ max: 4, modifier: false })).toEqual({
			...DEFAULTS,
			max: 4,
			modifier: null,
		})
	})

	it('reads the buttons to a side, or to none, and the overview to a bit', () => {
		expect(mapZoomSettings({ controls: true })).toEqual(DEFAULTS)

		expect(mapZoomSettings({ controls: 'left' })).toEqual({ ...DEFAULTS, controls: 'left' })

		expect(mapZoomSettings({ controls: false })).toEqual({ ...DEFAULTS, controls: null })

		expect(mapZoomSettings({ overview: false })).toEqual({ ...DEFAULTS, overview: false })
	})

	it('reads every off-form, and a ceiling the fit already reaches, as no zoom', () => {
		// A ceiling at or under the fit could never move, and such a map must take
		// none of what a zoom costs: no tab stop it cannot answer, no claim on
		// touch, no buttons, and no layer.
		for (const off of [false, undefined, { max: 1 }, { max: 0.5, modifier: false as const }]) {
			expect(mapZoomSettings(off)).toBeNull()
		}
	})
})

describe('constrainTransform', () => {
	it('holds the fit as the floor, so the geography never draws smaller than the projection framed it', () => {
		const out = constrainTransform({ x: 0, y: 0, k: 0.25 }, VIEW, MAX)

		expect(out.k).toBe(1)
	})

	it('holds the ceiling the caller named', () => {
		expect(constrainTransform({ x: 0, y: 0, k: 100 }, VIEW, MAX).k).toBe(MAX)
	})

	it('pins the offset to nothing at the fit, so a zoomed-out map re-centers itself', () => {
		const out = constrainTransform({ x: -120, y: 40, k: 1 }, VIEW, MAX)

		expect(out).toEqual(MAP_FIT_TRANSFORM)
	})

	it('keeps the frame inside the scaled frame, so a pan never carries the geography off', () => {
		// At k=2 the drawing is 800 x 400, so the view may travel 400 x 200, and
		// no further in either direction.
		expect(constrainTransform({ x: 50, y: 10, k: 2 }, VIEW, MAX)).toEqual({ x: 0, y: 0, k: 2 })

		expect(constrainTransform({ x: -900, y: -900, k: 2 }, VIEW, MAX)).toEqual({
			x: -400,
			y: -200,
			k: 2,
		})
	})

	it('reads a ceiling under the fit as the fit, so a nonsense prop cannot invert the limits', () => {
		expect(constrainTransform({ x: 0, y: 0, k: 4 }, VIEW, 0.5).k).toBe(1)
	})

	it('lets a zoomed view pan past an edge by the room that an overlay covers there', () => {
		// The inset covers 100 x 60 of the bottom-right corner.
		const view = { ...VIEW, room: { ...NO_ROOM, right: 100, bottom: 60 } }

		const out = constrainTransform({ x: -900, y: -900, k: 2 }, view, MAX)

		expect(out).toEqual({ x: -500, y: -260, k: 2 })

		// The far corner of the geography then draws clear of the inset.
		expect(applyTransform({ x: VIEW.width, y: VIEW.height }, out)).toEqual({ x: 300, y: 140 })

		// The edges that no overlay covers hold where they did.
		expect(constrainTransform({ x: 50, y: 10, k: 2 }, view, MAX)).toEqual({ x: 0, y: 0, k: 2 })
	})

	it('gives the room nothing at the fit, so a zoom out lands on the whole view', () => {
		const view = { ...VIEW, room: { ...NO_ROOM, right: 100, bottom: 60 } }

		expect(constrainTransform({ x: -80, y: -40, k: 1 }, view, MAX)).toEqual(MAP_FIT_TRANSFORM)

		const at = constrainTransform({ x: -900, y: -900, k: 2 }, view, MAX)

		expect(zoomTransform(at, { x: 400, y: 200 }, 0.5, view, MAX)).toEqual(MAP_FIT_TRANSFORM)
	})
})

describe('overlayRoom', () => {
	it('reaches from each edge that the overlay is nearer to, to its far side', () => {
		const inset = { left: 292, top: 132, width: 100, height: 60 }

		expect(overlayRoom(inset, BOX, VIEW)).toEqual({ top: 0, right: 108, bottom: 68, left: 0 })
	})

	it('takes the left edge for an overlay in the bottom-left corner', () => {
		const inset = { left: 8, top: 132, width: 100, height: 60 }

		expect(overlayRoom(inset, BOX, VIEW)).toEqual({ top: 0, right: 0, bottom: 68, left: 108 })
	})

	it('measures in frame units through the letterbox of the box', () => {
		// The frame draws at half size in a box twice as tall as it needs, so it
		// sits 100 px down from the top of the box.
		const box = { left: 0, top: 0, width: 200, height: 300 }

		const inset = { left: 146, top: 166, width: 50, height: 30 }

		expect(overlayRoom(inset, box, VIEW)).toEqual({ top: 0, right: 108, bottom: 68, left: 0 })
	})

	it('reports no room for a frame with no area', () => {
		const inset = { left: 0, top: 0, width: 10, height: 10 }

		expect(overlayRoom(inset, { ...BOX, width: 0 }, VIEW)).toEqual(NO_ROOM)
	})
})

describe('zoomTransform', () => {
	it('holds the focused ground still under the gesture', () => {
		const focus = { x: 120, y: 80 }

		const out = zoomTransform(MAP_FIT_TRANSFORM, focus, 2, VIEW, MAX)

		// The frame point the gesture was aimed at draws where it drew before, which
		// is the whole contract of a pointer-anchored zoom.
		expect(applyTransform({ x: 120, y: 80 }, out)).toEqual(focus)
	})

	it('holds it still through a second gesture from the zoomed view', () => {
		const first = zoomTransform(MAP_FIT_TRANSFORM, { x: 300, y: 150 }, 3, VIEW, MAX)

		const focus = { x: 90, y: 40 }

		const ground = invert(focus, first)

		const second = zoomTransform(first, focus, 1.5, VIEW, MAX)

		expect(applyTransform(ground, second).x).toBeNear(focus.x, FOCUS_TOLERANCE)

		expect(applyTransform(ground, second).y).toBeNear(focus.y, FOCUS_TOLERANCE)
	})

	it('measures the step it took rather than the one it was asked for, so the focus does not slide at the ceiling', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 200, y: 100 }, MAX, VIEW, MAX)

		const out = zoomTransform(at, { x: 200, y: 100 }, 4, VIEW, MAX)

		expect(out).toEqual(at)
	})

	it('returns to the fit as the scale does, however far the view had traveled', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 400, y: 200 }, 6, VIEW, MAX)

		expect(at.x).toBeLessThan(0)

		expect(zoomTransform(at, { x: 400, y: 200 }, 0.01, VIEW, MAX)).toEqual(MAP_FIT_TRANSFORM)
	})

	it('lands each step out on the scale that its step in left, and the last on the fit', () => {
		const center = { x: VIEW.width / 2, y: VIEW.height / 2 }

		const step = (from: MapTransform, action: 'in' | 'out') =>
			zoomTransform(from, center, zoomKeyFactor(action), VIEW, MAX)

		const once = step(MAP_FIT_TRANSFORM, 'in')

		const twice = step(once, 'in')

		// A product of 1.6 steps carries rounding noise: 1.6 * 1.6 / 1.6 / 1.6 is
		// 1.0000000000000002, which reads as zoomed in at the fit.
		expect(step(twice, 'out').k).toBe(once.k)

		expect(step(step(twice, 'out'), 'out')).toEqual(MAP_FIT_TRANSFORM)
	})
})

describe('panTransform', () => {
	it('moves the view by the offset it is given', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 200, y: 100 }, 2, VIEW, MAX)

		expect(panTransform(at, -30, -10, VIEW)).toEqual({ x: at.x - 30, y: at.y - 10, k: 2 })
	})

	it('stops at the edge rather than past it', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 200, y: 100 }, 2, VIEW, MAX)

		expect(panTransform(at, 9999, 9999, VIEW)).toEqual({ x: 0, y: 0, k: 2 })
	})
})

describe('centerTransform', () => {
	it('draws the point at the middle of the frame, at the same scale', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 0, y: 0 }, 4, VIEW, MAX)

		const out = centerTransform(at, { x: 150, y: 75 }, VIEW)

		expect(out.k).toBe(at.k)

		expect(applyTransform({ x: 150, y: 75 }, out)).toEqual({ x: 200, y: 100 })
	})

	it('holds the view inside the scaled frame for a point near an edge', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 200, y: 100 }, 4, VIEW, MAX)

		// The corner itself cannot draw at the middle: the pan stops at the edge.
		const out = centerTransform(at, { x: 0, y: 0 }, VIEW)

		expect(out).toEqual({ k: 4, x: 0, y: 0 })
	})

	it('leaves the fit where it is', () => {
		expect(centerTransform(MAP_FIT_TRANSFORM, { x: 10, y: 10 }, VIEW)).toEqual(MAP_FIT_TRANSFORM)
	})
})

describe('showTransform', () => {
	const INSET = 32

	it('holds still for a point already inside the frame', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 200, y: 100 }, 2, VIEW, MAX)

		// The frame point draws at the middle of the zoomed view, a clear margin
		// from every edge, so there is nothing for the follow to do.
		expect(applyTransform({ x: 150, y: 75 }, at)).toEqual({ x: 100, y: 50 })

		expect(showTransform(at, { x: 150, y: 75 }, VIEW, INSET)).toEqual(at)
	})

	it('pans until an off-frame point draws inside, clear of the edge', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 0, y: 0 }, 4, VIEW, MAX)

		// The far corner of the geography sits well outside a view zoomed onto the
		// near one, which is exactly where an arrow step can land the cursor.
		const corner = { x: 380, y: 190 }

		expect(applyTransform(corner, at).x).toBeGreaterThan(VIEW.width)

		const out = showTransform(at, corner, VIEW, INSET)

		const drawn = applyTransform(corner, out)

		expect(drawn.x).toBeLessThanOrEqual(VIEW.width - INSET + FLOAT)

		expect(drawn.y).toBeLessThanOrEqual(VIEW.height - INSET + FLOAT)
	})

	it('never leaves the pan limits to honor the margin', () => {
		const at = zoomTransform(MAP_FIT_TRANSFORM, { x: 200, y: 100 }, 2, VIEW, MAX)

		// The frame's own corner cannot be brought a margin clear of the edge: the
		// constraint wins, and the view stops at the boundary rather than exposing
		// ground the fit never framed.
		const out = showTransform(at, { x: 0, y: 0 }, VIEW, INSET)

		expect(out.x).toBe(0)

		expect(out.y).toBe(0)
	})
})

describe('transformAttribute', () => {
	it('writes the translate before the scale, the order SVG applies them', () => {
		expect(transformAttribute({ x: 12, y: -4, k: 2.5 })).toBe('translate(12 -4) scale(2.5)')
	})

	it('rounds, so a gesture never writes a full float into the attribute', () => {
		expect(transformAttribute({ x: 1 / 3, y: 0, k: 2 / 3 })).toBe(
			'translate(0.333333 0) scale(0.666667)',
		)
	})
})

describe('sameTransform', () => {
	it('reads two equal transforms as one, so a redundant commit can bail', () => {
		expect(sameTransform({ x: 1, y: 2, k: 3 }, { x: 1, y: 2, k: 3 })).toBe(true)

		expect(sameTransform({ x: 1, y: 2, k: 3 }, { x: 1, y: 2, k: 4 })).toBe(false)
	})
})

describe('wheelZoomFactor', () => {
	it('grows the scale on wheel-up and shrinks it on wheel-down', () => {
		expect(wheelZoomFactor(-100, 0)).toBeGreaterThan(1)

		expect(wheelZoomFactor(100, 0)).toBeLessThan(1)
	})

	it('is geometric, so a notch back undoes a notch forward', () => {
		expect(wheelZoomFactor(-100, 0) * wheelZoomFactor(100, 0)).toBeNear(1, RECIPROCAL_TOLERANCE)
	})

	it('reads a line-mode delta as more travel than a pixel-mode one', () => {
		expect(wheelZoomFactor(-1, 1)).toBeGreaterThan(wheelZoomFactor(-1, 0))
	})
})

describe('wheelTravel', () => {
	it('reads the vertical axis, which is where a plain wheel arrives', () => {
		expect(wheelTravel(-120, 0, false)).toBe(-120)
	})

	it('falls back to the horizontal axis for a held modifier, where the browser moves the gesture', () => {
		// Chromium and Firefox report a shift-held wheel on `deltaX` and leave
		// `deltaY` at zero: the same gesture, on the other axis.
		expect(wheelTravel(0, -120, true)).toBe(-120)
	})

	it("never falls back without the key, since a sideways scroll is the page's", () => {
		expect(wheelTravel(0, -120, false)).toBe(0)
	})

	it('keeps a vertical delta even with the key held, for a device that reports one', () => {
		expect(wheelTravel(-120, 40, true)).toBe(-120)
	})
})

describe('wheelPush', () => {
	it('measures a push whichever axis carries it, since a released key moves the stream', () => {
		// The browser reports the key-held half of the gesture on `deltaX` and the
		// rest of it on `deltaY`; the push is the same push either way.
		expect(wheelPush(0, -40)).toBe(40)

		expect(wheelPush(-40, 0)).toBe(40)
	})

	it('takes both axes together, for a device that reports a diagonal', () => {
		expect(wheelPush(3, 4)).toBe(5)
	})
})

describe('wheelDecays', () => {
	it('reads a smaller push as the stream running down', () => {
		expect(wheelDecays(30, 40, false)).toBe(true)
	})

	it('reads a growing push as a hand back on the trackpad', () => {
		expect(wheelDecays(50, 40, false)).toBe(false)

		expect(wheelDecays(50, 40, true)).toBe(false)
	})

	it('takes a steady push for a wheel still being turned until the stream has run down', () => {
		// A mouse notch reports a fixed delta, so an unchanged push is a hand on the
		// wheel, and a reader who let the key go and kept scrolling must not find
		// the page held under them.
		expect(wheelDecays(40, 40, false)).toBe(false)
	})

	it('takes the same push for momentum once the stream is coasting, since a decay plateaus', () => {
		// By the time momentum repeats a figure it has rounded down to a pixel or
		// two, which is exactly the travel the page must not be given.
		expect(wheelDecays(40, 40, true)).toBe(true)
	})
})

describe('pointerGap and pointerMidpoint', () => {
	it('measure a pinch by its spread and hold its middle', () => {
		const a = { x: 0, y: 0 }

		const b = { x: 30, y: 40 }

		expect(pointerGap(a, b)).toBe(50)

		expect(pointerMidpoint(a, b)).toEqual({ x: 15, y: 20 })
	})
})

describe('mapZoomKey', () => {
	it('reads the zoom keys and leaves the cursor its own', () => {
		expect(mapZoomKey('+')).toBe('in')

		expect(mapZoomKey('=')).toBe('in')

		expect(mapZoomKey('-')).toBe('out')

		expect(mapZoomKey('0')).toBe('fit')

		for (const key of ['ArrowRight', 'Home', 'End', 'Enter', ' ', 'Escape']) {
			expect(mapZoomKey(key)).toBeNull()
		}
	})

	it('steps in and out by reciprocal factors, so the two keys undo each other', () => {
		expect(zoomKeyFactor('in') * zoomKeyFactor('out')).toBeNear(1, RECIPROCAL_TOLERANCE)
	})
})

describe('clientToFrame', () => {
	it.for([
		{ name: 'inverts frameToClient, so a gesture reads the space the readout writes', box: BOX },
		{
			// A canonical frame is letterboxed until the container is measured, which is
			// the state a wheel can arrive in on the first paint.
			name: 'inverts it through a letterboxed box too',
			box: { left: 20, top: 10, width: 400, height: 400 },
		},
	])('$name', ({ box }) => {
		const at = { x: 137, y: 64 }

		const client = frameToClient(at, box, 400, 200)

		expect(client).not.toBeNull()

		const back = client === null ? null : clientToFrame(client, box, 400, 200)

		expect(back?.x).toBeNear(at.x, FLOAT)

		expect(back?.y).toBeNear(at.y, FLOAT)
	})

	it('reports nothing for a frame with no area', () => {
		expect(clientToFrame({ x: 0, y: 0 }, BOX, 0, 200)).toBeNull()

		expect(clientToFrame({ x: 0, y: 0 }, { ...BOX, height: 0 }, 400, 200)).toBeNull()
	})
})

describe('clusterPoints under a zoom', () => {
	const GAP = 9

	/** Two dots merge under their own widths plus the gap, in CSS pixels. */
	const REACH = POINT_RADIUS * 2 + GAP

	// A pair a shade closer than the merge distance: one mark at rest, and the
	// pair the moment a zoom spreads them past it.
	const pair: LngLat[] = [
		[0, 0],
		[REACH - 1, 0],
	]

	it('draws a close pair as one summary at rest', () => {
		expect(clusterPoints(pair, flatProjector, GAP, englishRadius)).toHaveLength(1)
	})

	it('separates it once the zoom spreads the dots past the merge distance', () => {
		// At k=2 one CSS pixel spans half a frame unit, so the reach halves and
		// the pair (unmoved in frame units) no longer meets it.
		expect(clusterPoints(pair, flatProjector, GAP, englishRadius, 0.5)).toHaveLength(2)
	})

	it('merges further out, where the same pixels cover more ground', () => {
		const apart: LngLat[] = [
			[0, 0],
			[REACH * 1.5, 0],
		]

		expect(clusterPoints(apart, flatProjector, GAP, englishRadius)).toHaveLength(2)

		expect(clusterPoints(apart, flatProjector, GAP, englishRadius, 2)).toHaveLength(1)
	})

	it('leaves an opted-out set alone at every scale', () => {
		expect(clusterPoints(pair, flatProjector, null, englishRadius, 0.5)).toHaveLength(2)

		expect(clusterPoints(pair, flatProjector, null, englishRadius, 4)).toHaveLength(2)
	})
})

/** Where a drawn point came from: the transform read backwards, for the fixtures alone. */
function invert(at: MapPoint2D, transform: MapTransform): MapPoint2D {
	return { x: (at.x - transform.x) / transform.k, y: (at.y - transform.y) / transform.k }
}
