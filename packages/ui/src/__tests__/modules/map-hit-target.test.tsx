import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import type { LngLat } from '../../modules/map'
import { MapGeofence, MapMarker, MapPlat, MapPoint, MapPoints } from '../../modules/map'
import {
	AREA_SPARE_FRACTION,
	MAP_CANONICAL_WIDTH,
	POINT_HIT_RADIUS,
	POINT_RADIUS,
} from '../../modules/map/engine/map-constants'
import { squareDotStroke } from '../../modules/map/engine/map-geometry/mark'
import { canonicalFit, measuredMapFit } from '../../modules/map/engine/map-projection/fit'
import { k } from '../../recipes/kata/map'
import { allBySlot, bySlot, fireEvent, getSlot, present, renderUI, screen } from '../helpers'
import { englishRadius } from '../helpers/map-flat'
import { FIXTURE_GEOJSON, FIXTURE_ROWS } from '../helpers/map-geography'
import { overlayPlat } from '../helpers/map-plat'

/**
 * The zone the depot cases stand on. The default is wide enough to hold the
 * frame's middle with room to spare; a narrower radius makes a zone the marks
 * over it are wider than, which is the other side of the rule.
 */
function catchment(children: ReactNode, radius = 300_000) {
	return overlayPlat(
		<>
			<MapGeofence label="Catchment" at={[15, 5]} radius={radius} />

			{children}
		</>,
	)
}

/** Whether a target has given the ground it does not paint back to what lies under it. */
function fine(target: Element | null) {
	return (target?.getAttribute('class') ?? '').includes(k.hit.fine)
}

/** What a target budgets a fine pointer, in CSS pixels, off the property it rides. */
function budget(target: Element | null, name: string) {
	return Number.parseFloat(present(target, name).style.getPropertyValue(k.hit.radius))
}

/**
 * The pointer target on the dot-shaped marks. The size is a rule about the input
 * device and about what stands under the mark, not about the mark itself: the `r`
 * attribute carries the coarse reach on every dot, and the class takes a mouse
 * down to what the ground under the dot can spare (through a custom property the
 * factory sets from that budget) but only where something under it needs those
 * pixels.
 *
 * The class only resolves in a real browser, so `browser/map-hit-target-modality`
 * gates what it computes to; these cases gate what is rendered, how the two
 * numbers relate, and which dots earn the narrower one.
 */
describe('dot hit targets', () => {
	it('spells the drawn dot radius as the fallback of the fine class', () => {
		// Tailwind scans source for whole class strings, so the radius cannot be
		// interpolated from the constant. This is what keeps the two in step. The
		// fallback is what a shape with no property of its own resolves to: the
		// drawn dot, the floor that a budget never takes a target under.
		expect(k.hit.fine).toBe(
			`pointer-fine:not-any-pointer-coarse:[r:var(${k.hit.radius},${POINT_RADIUS}px)]`,
		)
	})

	it('holds the coarse reach, and pins the fine target to the drawn dot', () => {
		// WCAG 2.5.5 (enhanced) for a coarse pointer: what `TouchTarget` floors a
		// finger at, and the reach a finger genuinely needs.
		expect(POINT_HIT_RADIUS * 2).toBe(44)

		// A mouse takes precision instead, under 2.5.8's 24px minimum on purpose:
		// a `MapGeofence` drawn around a `MapPoint` is what the pixels go back to.
		// The fine fallback is the drawn dot, because a target narrower than its
		// own dot would leave the dot a dead rim. `dotHitProps` sets each shape's
		// own figure.
		expect(POINT_RADIUS * 2).toBe(11)
	})

	it('carries the coarse reach on the attribute of every dot-shaped target', () => {
		const { container } = renderUI(
			catchment(
				<>
					<MapPoint label="Depot" at={[8, 5]} />

					<MapPoints label="Stops" points={[{ at: [12, 6] }, { at: [25, 4] }]} cluster={false} />

					<MapMarker label="Haul" start={[2, 2]} end={[28, 8]} />
				</>,
			),
		)

		const targets = [
			...allBySlot(container, 'map-point-hit'),
			...allBySlot(container, 'map-points-hit'),
			...allBySlot(container, 'map-marker-start-hit'),
			...allBySlot(container, 'map-marker-end-hit'),
		]

		// A point, both marker pins, and each dot of a set: every one of them.
		expect(targets.length).toBeGreaterThanOrEqual(5)

		for (const target of targets) {
			// One rule for every dot: the attribute is the reach a finger takes, and
			// the fallback a browser resolving no CSS `r` keeps.
			expect(target.getAttribute('r')).toBe(String(POINT_HIT_RADIUS))
		}
	})

	it('gives the ground back where a mark stands on a drawn zone', () => {
		const { container } = renderUI(catchment(<MapPoint label="Depot" at={[15, 5]} />))

		const target = bySlot(container, 'map-point-hit')

		expect(fine(target)).toBe(true)

		// A share of the room the zone holds, not the dot's own radius: the depot
		// keeps a target a mouse can aim at, and the catchment keeps a band around
		// it wide enough to answer for itself.
		const room = budget(target, 'point hit target')

		expect(room).toBeGreaterThan(POINT_RADIUS)

		expect(room).toBeLessThan(POINT_HIT_RADIUS)
	})

	it('measures the target again when a resize changes the zone under it', () => {
		const plat = (width: number) => (
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={width}>
				<MapGeofence label="Catchment" at={[15, 5]} radius={50_000} />

				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>
		)

		const fresh = renderUI(plat(800))

		const expected = budget(bySlot(fresh.container, 'map-point-hit'), 'fresh target')

		fresh.unmount()

		const { container, rerender } = renderUI(plat(400))

		const narrow = budget(bySlot(container, 'map-point-hit'), 'narrow target')

		rerender(plat(800))

		// The refit changes the zone's rings and its budget, but no entry of the
		// ledger. The dot must read the new budget, not the one the 400px frame left.
		const target = bySlot(container, 'map-point-hit')

		expect(budget(target, 'resized target')).not.toBe(narrow)

		expect(budget(target, 'resized target')).toBe(expected)
	})

	it('keeps the fine target inside the coarse one after a zoom in', () => {
		const { container } = renderUI(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} zoom={{ max: 4000 }}>
				<MapGeofence label="Catchment" at={[15, 5]} radius={50_000} />

				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>,
		)

		const target = () => present(bySlot(container, 'map-point-hit'), 'hit target')

		for (let step = 0; step < 3; step += 1) {
			fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
		}

		const reach = Number(target().getAttribute('r'))

		expect(reach).toBeLessThan(POINT_HIT_RADIUS)

		// Both radii are in units of the map, which the zoom scales.
		expect(budget(target(), 'zoomed target')).toBeLessThanOrEqual(reach)
	})

	it('measures the target again when a zone changes its radius in place', () => {
		const plat = (radius: number) => catchment(<MapPoint label="Depot" at={[15, 5]} />, radius)

		const fresh = renderUI(plat(50_000))

		const expected = budget(bySlot(fresh.container, 'map-point-hit'), 'fresh target')

		fresh.unmount()

		const { container, rerender } = renderUI(plat(300_000))

		const wide = budget(bySlot(container, 'map-point-hit'), 'wide target')

		rerender(plat(50_000))

		const target = bySlot(container, 'map-point-hit')

		expect(budget(target, 'shrunk target')).not.toBe(wide)

		expect(budget(target, 'shrunk target')).toBe(expected)
	})

	it('budgets every corner of a zone drawn through its own marks alike', () => {
		// The reading this replaced asked whether a dot stood inside the zone, and a
		// zone strung between the marks it holds puts every one of them on its
		// boundary, where inside-or-out has no answer and a ray cast is decided by
		// the winding. The three corners on the hull read as outside and the reflex
		// one read as inside, so one dot of four pointed differently. A share of the
		// zone's room has an answer everywhere, and it is one answer per zone.
		const CORNERS: LngLat[] = [
			[4, 2],
			[26, 2],
			[26, 8],
			[15, 5],
		]

		const { container } = renderUI(
			overlayPlat(
				<>
					<MapGeofence label="Region" boundary={CORNERS} />

					<MapPoints label="Metros" points={CORNERS.map((at) => ({ at }))} cluster={false} />
				</>,
			),
		)

		const targets = allBySlot(container, 'map-points-hit')

		expect(targets).toHaveLength(4)

		// Every corner stands the same distance from the zone's own measure, because
		// the measure is the zone's and not the corner's.
		const budgets = new Set(targets.map((target) => budget(target, 'metro hit target')))

		expect(budgets.size).toBe(1)

		for (const target of targets) expect(fine(target)).toBe(true)
	})

	it('keeps the whole target where a lone dot stands on open geography', () => {
		const { container } = renderUI(overlayPlat(<MapPoint label="Depot" at={[15, 5]} />))

		const target = bySlot(container, 'map-point-hit')

		// Nothing under the dot to yield to, so it holds the reach a finger needs on
		// both pointers, and carries no property for a class that isn't there.
		expect(fine(target)).toBe(false)

		expect(present(target, 'point hit target').style.getPropertyValue(k.hit.radius)).toBe('')
	})

	it('leaves a dot outside a drawn zone on the whole target', () => {
		// The zone sits at 15°; the depot stands well clear of its 300 km radius.
		const { container } = renderUI(catchment(<MapPoint label="Depot" at={[28, 8]} />))

		expect(fine(bySlot(container, 'map-point-hit'))).toBe(false)
	})

	it('hands the pixels back when the legend puts the zone away', () => {
		const { container } = renderUI(catchment(<MapPoint label="Depot" at={[15, 5]} />))

		expect(fine(bySlot(container, 'map-point-hit'))).toBe(true)

		const zone = allBySlot(container, 'map-legend-item').find((item) =>
			item.textContent?.includes('Catchment'),
		)

		fireEvent.click(present(zone, 'catchment legend entry'))

		// The point is all that is still drawn on that ground, so it takes the
		// typical target back.
		expect(fine(bySlot(container, 'map-point-hit'))).toBe(false)
	})

	it('leaves the dots of a spread-out set on the whole target', () => {
		const { container } = renderUI(
			overlayPlat(<MapPoints label="Stops" points={[{ at: [2, 2] }, { at: [28, 8] }]} />),
		)

		const targets = allBySlot(container, 'map-points-hit')

		expect(targets).toHaveLength(2)

		for (const target of targets) expect(fine(target)).toBe(false)
	})

	it('floors a summary’s target at the grade it draws, however little the zone spares', () => {
		const { container } = renderUI(
			// A 60 km zone, narrower on the frame than the summary drawn over it, and
			// two stops ~4px apart so they merge into one summary at the first cluster
			// grade: wider than the dot a lone stop draws.
			catchment(<MapPoints label="Stops" points={[{ at: [15, 5] }, { at: [15.3, 5] }]} />, 60_000),
		)

		expect(bySlot(container, 'map-points-cluster')).not.toBeNull()

		const targets = allBySlot(container, 'map-points-hit')

		expect(targets).toHaveLength(1)

		// The yard's share is narrower than the mark, and a target inside its own dot
		// would leave the dot a dead rim, so the zone is what gives way, since a dot
		// no one can point at reports nothing at all. The grade the summary draws at
		// rather than one figure for every dot: `clusterRadius` is what the mark passes.
		expect(budget(targets[0] ?? null, 'summary hit target')).toBe(englishRadius(2))
	})

	it('floors a square dot’s target at its corners, not at the circle inside it', () => {
		// The square's own geometry: a closed path whose round joins are the
		// corners. A corner reaches the half side on the diagonal, plus the join.
		const { strokeWidth } = squareDotStroke({ x: 0, y: 0 }, POINT_RADIUS * 2)

		const corners = (POINT_RADIUS - strokeWidth / 2) * Math.SQRT2 + strokeWidth / 2

		// A 20 km yard spares less than the dot draws, so the floor decides the size.
		const { container } = renderUI(
			catchment(
				<>
					<MapPoint label="Depot" at={[15, 5]} shape="square" />

					<MapPoints
						label="Trips"
						shape="square"
						points={[{ at: [15, 5] }, { at: [-60, 5] }]}
						cluster={false}
					/>
				</>,
				20_000,
			),
		)

		expect(budget(bySlot(container, 'map-point-hit'), 'square point target')).toBeCloseTo(
			corners,
			5,
		)

		expect(
			budget(allBySlot(container, 'map-points-hit')[0] ?? null, 'square dot target'),
		).toBeCloseTo(corners, 5)
	})

	it.each([false, true])(
		'keeps the drawn dot off the pointer, so its hit circle is the sole target (animate %s)',
		(animate) => {
			// A drawn dot carries no `data-entry-id`. As the topmost shape where its hit
			// circle does not reach, it read nothing, picked nothing, and hid the zone or
			// region under it.
			const { container } = renderUI(
				<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} animate={animate}>
					<MapPoint label="Depot" at={[8, 5]} shape="square" />

					<MapPoints label="Stops" points={[{ at: [12, 6] }, { at: [25, 4] }]} cluster={false} />

					<MapMarker label="Haul" start={[2, 2]} end={[28, 8]} />
				</MapPlat>,
			)

			const dots = [
				getSlot(container, 'map-point'),
				...allBySlot(container, 'map-points-dot'),
				getSlot(container, 'map-marker-start'),
				getSlot(container, 'map-marker-end'),
			]

			expect(dots).toHaveLength(5)

			for (const dot of dots) expect(dot.getAttribute('pointer-events')).toBe('none')
		},
	)

	it('keeps the hit target a transparent fill, so it answers where the dot does not paint', () => {
		const { container } = renderUI(overlayPlat(<MapPoint label="Depot" at={[8, 5]} />))

		expect(bySlot(container, 'map-point-hit')?.getAttribute('fill')).toBe('transparent')
	})

	it('composes the mark’s own hit class with the target class rather than replacing it', () => {
		const { container } = renderUI(
			catchment(<MapPoint label="Depot" at={[15, 5]} onClick={() => {}} />),
		)

		const className = bySlot(container, 'map-point-hit')?.getAttribute('class') ?? ''

		// A clickable mark carries the pointer affordance; the target rides beside it.
		expect(className).toContain(k.hit.fine)

		expect(className).toContain(k.clickable)
	})

	it('keeps a short leg’s pins on the whole target, since both answer the one marker', () => {
		const { container } = renderUI(
			// About 15px apart in a 400px frame: each pin's coarse target covers the
			// face of the other. Both pins answer the marker, so neither takes a
			// readout from the other.
			overlayPlat(<MapMarker label="Shuttle" start={[15, 5]} end={[16.05, 5]} />),
		)

		for (const slot of ['map-marker-start-hit', 'map-marker-end-hit']) {
			const pin = bySlot(container, slot)

			expect(fine(pin)).toBe(false)

			expect(pin).not.toHaveAttribute('clip-path')
		}
	})

	it('leaves a long haul’s pins on the whole target', () => {
		const { container } = renderUI(
			overlayPlat(<MapMarker label="Haul" start={[2, 2]} end={[28, 8]} />),
		)

		expect(fine(bySlot(container, 'map-marker-start-hit'))).toBe(false)

		expect(fine(bySlot(container, 'map-marker-end-hit'))).toBe(false)
	})
})

/**
 * Two separate marks standing within a target's reach of one another used to keep the whole circle
 * each: a mark could see only its own dots, so the overlap belonged to whichever drew last
 * and the dot underneath silently lost a crescent of its target, and its tooltip with it.
 *
 * Each now clips its target to the ground nearer to itself, so the outward reach is untouched and only
 * the contested middle divides. Asserted on the clip's presence and its ring rather than on a hit test,
 * because jsdom performs no layout and cannot say what a pointer at a coordinate would reach.
 */
describe('crowded marks divide their targets', () => {
	function readClip(target: Element | null) {
		const reference = target?.getAttribute('clip-path')

		return reference?.match(/^url\(#(.+)\)$/)?.[1] ?? null
	}

	function ring(container: HTMLElement, id: string) {
		return container.querySelector(`clipPath#${id} polygon`)?.getAttribute('points') ?? null
	}

	/** Two points near enough that each target reaches the other: the case every clip test wants. */
	function crowded() {
		return renderUI(
			overlayPlat(
				<>
					<MapPoint label="Depot" at={[15, 5]} />

					<MapPoint label="Annex" at={[15.4, 5.2]} />
				</>,
			),
		)
	}

	it('leaves a lone point unclipped', () => {
		const { container } = renderUI(overlayPlat(<MapPoint label="Depot" at={[15, 5]} />))

		// The common case pays for nothing: no clip attribute, no clipPath element, no id.
		expect(readClip(bySlot(container, 'map-point-hit'))).toBeNull()

		expect(container.querySelector('clipPath')).toBeNull()
	})

	it('leaves two distant points unclipped', () => {
		const { container } = renderUI(
			overlayPlat(
				<>
					<MapPoint label="West" at={[-60, 5]} />

					<MapPoint label="East" at={[60, 5]} />
				</>,
			),
		)

		const targets = allBySlot(container, 'map-point-hit')

		expect(targets).toHaveLength(2)

		for (const target of targets) {
			expect(readClip(target)).toBeNull()
		}
	})

	it('declares the clip in <defs>, as every other clip in the module does', () => {
		const { container } = crowded()

		const clips = container.querySelectorAll('clipPath')

		expect(clips).toHaveLength(2)

		// A `<clipPath>` never renders wherever it sits, so this is convention rather than correctness:
		// `MapChrome`'s frame clip and `ChartLine`'s wipe both declare theirs this way, and one clip
		// declared differently from the others is a thing the next reader has to stop and check. The
		// queries above and below reach through descendants, so nothing else here would notice it move.
		for (const clip of clips) {
			expect(clip.parentElement?.tagName).toBe('defs')
		}
	})

	it('divides a point’s ground against a marker’s pin, not the middle of its leg', () => {
		// The leg runs from [5, 5] to [25, 5]: its middle is [15, 5].
		const beside = (at: [number, number]) =>
			renderUI(
				overlayPlat(
					<>
						<MapMarker label="Haul" start={[5, 5]} end={[25, 5]} />

						<MapPoint label="Depot" at={at} />
					</>,
				),
			)

		const { container: nearPin, unmount } = beside([5.4, 5.2])

		expect(readClip(bySlot(nearPin, 'map-point-hit'))).not.toBeNull()

		unmount()

		const { container: nearMiddle } = beside([15.4, 5.2])

		expect(readClip(bySlot(nearMiddle, 'map-point-hit'))).toBeNull()
	})

	it('clips both points when two separate marks crowd each other', () => {
		const { container } = crowded()

		const targets = allBySlot(container, 'map-point-hit')

		expect(targets).toHaveLength(2)

		// BOTH, and to different rings: the cut is symmetric, so neither dot's ownership depends on the
		// order the two were declared in.
		const ids = targets.map((target) => readClip(target))

		expect(ids.every((id) => id !== null)).toBe(true)

		expect(ids[0]).not.toBe(ids[1])

		const rings = ids.map((id) => (id === null ? null : ring(container, id)))

		expect(rings.every((points) => points !== null && points.length > 0)).toBe(true)

		expect(rings[0]).not.toBe(rings[1])
	})

	it('divides a marker pin’s ground against a point beside it', () => {
		const { container } = renderUI(
			overlayPlat(
				<>
					<MapPoint label="Depot" at={[5.4, 5.2]} />

					<MapMarker label="Haul" start={[5, 5]} end={[25, 5]} />
				</>,
			),
		)

		// The marker draws after the point, so a whole pin took the point's side of the
		// bisector, with its readout and its pick. Each now keeps the ground nearer to it.
		const pin = readClip(bySlot(container, 'map-marker-start-hit'))

		expect(pin).not.toBeNull()

		expect(pin).not.toBe(readClip(bySlot(container, 'map-point-hit')))

		expect(container.querySelector(`defs > clipPath#${pin}`)).not.toBeNull()

		// The far pin has no neighbor, so it draws no clip.
		expect(readClip(bySlot(container, 'map-marker-end-hit'))).toBeNull()
	})

	it('divides the pins of two markers against each other, but not a shared hub', () => {
		const { container } = renderUI(
			overlayPlat(
				<>
					<MapMarker label="North" start={[5, 5]} end={[25, 8]} />

					<MapMarker label="South" start={[5, 5]} end={[25.4, 8.2]} />
				</>,
			),
		)

		// Two pins at one position cannot be told apart by any geometry, so the hub
		// stays whole. The two ends stand apart, so each keeps its own side.
		for (const start of allBySlot(container, 'map-marker-start-hit')) {
			expect(readClip(start)).toBeNull()
		}

		const ends = allBySlot(container, 'map-marker-end-hit').map((end) => readClip(end))

		expect(ends).toHaveLength(2)

		expect(ends.every((id) => id !== null)).toBe(true)

		expect(ends[0]).not.toBe(ends[1])
	})

	it('keeps the full radius on the clipped target rather than shrinking it', () => {
		const { container } = crowded()

		const target = bySlot(container, 'map-point-hit')

		// The whole point of clipping over shrinking: the circle is still the finger-sized one, and the
		// fine-pointer narrowing is untouched, so the uncontested three quarters keep their reach.
		expect(Number.parseFloat(present(target, 'r').getAttribute('r') ?? '')).toBeCloseTo(
			POINT_HIT_RADIUS,
			5,
		)

		expect(fine(target)).toBe(false)
	})

	it('clips two dots of one set as it clips two separate points, and shrinks neither', () => {
		const { container } = renderUI(
			// Two stops 17px apart in a 400px frame: past the 14px merge distance, so
			// each draws its own dot, and inside the 22px coarse reach of the other.
			// Spaced off the merge distance rather than onto it, so a change to the
			// last bit of the fit does not merge them.
			overlayPlat(<MapPoints label="Stops" points={[{ at: [15, 5] }, { at: [16.5, 5] }]} />),
		)

		const targets = allBySlot(container, 'map-points-hit')

		expect(targets).toHaveLength(2)

		// The bisector divides the contested middle, so each dot keeps the finger
		// target outward, on a mouse as on a touch screen.
		for (const target of targets) {
			expect(fine(target)).toBe(false)

			expect(Number.parseFloat(present(target, 'r').getAttribute('r') ?? '')).toBeCloseTo(
				POINT_HIT_RADIUS,
				5,
			)
		}

		const ids = targets.map((target) => readClip(target))

		expect(ids.every((id) => id !== null)).toBe(true)

		expect(ids[0]).not.toBe(ids[1])
	})

	it('divides the ground again when a point moves in beside a neighbor', () => {
		const plat = (annex: LngLat) =>
			overlayPlat(
				<>
					<MapPoint label="Depot" at={[15, 5]} />

					<MapPoint label="Annex" at={annex} />
				</>,
			)

		const { container, rerender } = renderUI(plat([60, 5]))

		for (const target of allBySlot(container, 'map-point-hit')) {
			expect(readClip(target)).toBeNull()
		}

		// The move changes no entry of the ledger, so only the moved stops can tell the pool to gather
		// again. Before that, the depot kept the whole target over ground the annex now stands on.
		rerender(plat([15.4, 5.2]))

		for (const target of allBySlot(container, 'map-point-hit')) {
			expect(readClip(target)).not.toBeNull()
		}

		rerender(plat([60, 5]))

		for (const target of allBySlot(container, 'map-point-hit')) {
			expect(readClip(target)).toBeNull()
		}
	})

	it('divides the ground again when a dot of a plural mark moves in beside a point', () => {
		const plat = (annex: LngLat) =>
			overlayPlat(
				<>
					<MapPoint label="Depot" at={[15, 5]} />

					<MapPoints label="Fleet" points={[{ at: annex }]} />
				</>,
			)

		const { container, rerender } = renderUI(plat([60, 5]))

		expect(readClip(bySlot(container, 'map-point-hit'))).toBeNull()

		rerender(plat([15.4, 5.2]))

		expect(readClip(bySlot(container, 'map-point-hit'))).not.toBeNull()
	})

	/** The ordinates of a ring along the x axis, off its `points` attribute. */
	function xs(points: string) {
		return points.split(' ').map((point) => Number.parseFloat(point))
	}

	/**
	 * A pair of stops on one parallel that draws as one summary, and a point to the east of it on
	 * the same parallel. The summary draws midway between its stops, so each stop stands to one side
	 * of that place.
	 *
	 * @param spread - The degrees of longitude between the two stops.
	 * @param width - The width of the frame, in px.
	 */
	function besideSummary(spread: number, width = 400) {
		return (
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={width}>
				<MapPoints label="Fleet" points={[{ at: [5, 5] }, { at: [5 + spread, 5] }]} />

				<MapPoint label="Depot" at={[6.9, 5]} />
			</MapPlat>
		)
	}

	/** The ring of the summary, then the ring of the point beside it: the `points` of each. */
	function summaryRings(container: HTMLElement) {
		expect(allBySlot(container, 'map-points-cluster')).toHaveLength(1)

		return ['map-points-hit', 'map-point-hit'].map((slot) => {
			const clip = container.querySelector(`clipPath#${readClip(bySlot(container, slot))} polygon`)

			return present(clip, `the clip of ${slot}`).getAttribute('points') ?? ''
		})
	}

	it('cuts a summary and the point beside it along one line', () => {
		const { container } = renderUI(besideSummary(0.9))

		const [summary = '', point = ''] = summaryRings(container)

		// The three dots stand on one parallel, so the cut is a line of one x. The summary keeps the
		// ground to the west of it and the point keeps the ground to the east. The pool held the
		// summary at one of its stops, so the point cut against a place where nothing draws, and a
		// strip between the two lines answered both marks or neither.
		expect(Math.max(...xs(summary))).toBe(Math.min(...xs(point)))
	})

	it('cuts a point against a summary beside it again when the frame resizes', () => {
		// A pair close enough to stay one summary in the wider frame.
		const plat = (width: number) => besideSummary(0.5, width)

		const { container, rerender, unmount } = renderUI(plat(400))

		const before = summaryRings(container)

		// A set gives the pool the frame positions that it draws, and a resize moves each of them. The
		// set therefore restakes its dots, and the point cuts again before the new frame paints.
		rerender(plat(600))

		const resized = summaryRings(container)

		expect(resized).not.toEqual(before)

		unmount()

		expect(resized).toEqual(summaryRings(renderUI(plat(600)).container))
	})

	it('does not let a route or a zone contest a point’s ground', () => {
		const { container } = renderUI(catchment(<MapPoint label="Depot" at={[15, 5]} />))

		// A zone's claim is a `spare` budget, not a boundary: it paints a face rather than a dot, so
		// there is no line to divide along and nothing here to clip against.
		expect(readClip(bySlot(container, 'map-point-hit'))).toBeNull()
	})
})

/**
 * A dot over a region layer that answers the pointer narrows for a mouse, because the dot is the
 * topmost thing at its own pixels: a 44px target over such a shape puts a 44px hole in it, and a dot
 * near the middle of a small region can put that region out of reach altogether.
 *
 * Answering is not clicking alone: a matched region reads out under the pointer, and a right-click
 * can open a menu on it. Read as clicks alone, the several county maps a coverage drill tiles kept the
 * full finger target on every pin: they take no county pick, because a pick could only be read back
 * onto one of them.
 *
 * The third claimant on the same ground the zones and the neighbors claim, arriving through the same
 * budget, which is why `dotTarget` needed to learn nothing for it.
 */
describe('a dot over regions that answer the pointer', () => {
	/**
	 * A frame narrow enough that the fixture's squares are small shapes. The three
	 * ten-degree squares span the drawn geography, so one draws a third of it:
	 * roomy in absolute pixels at 400, and a shape with something to lose here.
	 */
	const TIGHT = 150

	/**
	 * How wide one of those squares draws in a frame `width` px wide. The frame
	 * reserves the fixture's own ratio, and the fit keeps an inset off each edge,
	 * so the geography takes less than the whole width. The fit itself says how
	 * much less.
	 */
	function squareSide(width: number) {
		const canonical = canonicalFit('mercator', FIXTURE_GEOJSON.features)

		const aspect = MAP_CANONICAL_WIDTH / (canonical?.height ?? Number.NaN)

		const frame = canonical && measuredMapFit(canonical, width, width / aspect)

		const [west] = canonical?.projection([0, 5]) ?? [Number.NaN]

		const [east] = canonical?.projection([30, 5]) ?? [Number.NaN]

		return ((east - west) * (frame?.k ?? Number.NaN)) / 3
	}

	/**
	 * What one of those squares can spare a dot standing on it. A square of side
	 * `s` holds `2 · area / perimeter` = `s / 2` inscribed, and the dot takes half
	 * of that.
	 */
	const SQUARE_SPARE = (squareSide(TIGHT) / 2) * AREA_SPARE_FRACTION

	function clickable(children: ReactNode, width = TIGHT) {
		return (
			<MapPlat
				aria-label="Test map"
				geography={FIXTURE_GEOJSON}
				width={width}
				onRegionClick={() => {}}
			>
				{children}
			</MapPlat>
		)
	}

	/** Regions that read out and nothing more: no pick to make, and a readout to lose. */
	function reading(children: ReactNode) {
		return (
			<MapPlat
				aria-label="Test map"
				geography={FIXTURE_GEOJSON}
				data={FIXTURE_ROWS}
				regionKey="state"
				categoryKey="zone"
				width={TIGHT}
			>
				{children}
			</MapPlat>
		)
	}

	it('narrows the mouse target so the region behind stays pickable', () => {
		const { container } = renderUI(clickable(<MapPoint label="Depot" at={[15, 5]} />))

		const target = bySlot(container, 'map-point-hit')

		expect(fine(target)).toBe(true)

		// Half of what the square itself holds, so the region keeps at least as much as it gives:
		// the fixture's own geometry rather than a constant.
		expect(budget(target, 'style')).toBeCloseTo(SQUARE_SPARE, 0)
	})

	it('scales the claim with the region rather than fixing it', () => {
		const tight = renderUI(clickable(<MapPoint label="Depot" at={[15, 5]} />))

		const wide = renderUI(clickable(<MapPoint label="Depot" at={[15, 5]} />, TIGHT * 2))

		// The whole of what a fixed figure could not do. Region areas on a real atlas run three
		// orders of magnitude apart, so the claim has to be a share of the shape: a square that
		// draws wider holds more room in proportion, so the dot may take more of it in the same
		// proportion.
		expect(budget(bySlot(wide.container, 'map-point-hit'), 'style')).toBeCloseTo(
			(budget(bySlot(tight.container, 'map-point-hit'), 'style') * squareSide(TIGHT * 2)) /
				squareSide(TIGHT),
			0,
		)
	})

	it('leaves a region with room to spare the whole target', () => {
		const { container } = renderUI(clickable(<MapPoint label="Depot" at={[15, 5]} />, 400))

		// A dot narrows to give ground back, so a shape with ground to spare is owed nothing: at this
		// width the square runs 116px across and a 44px target is a hole in it a reader cannot miss.
		// The fixed figure this replaced charged every dot on every map alike, this one included.
		expect(fine(bySlot(container, 'map-point-hit'))).toBe(false)
	})

	it('floors at the drawn dot where the region has nothing to spare', () => {
		const { container } = renderUI(clickable(<MapPoint label="Depot" at={[15, 5]} />, 80))

		// New Jersey's case, and every smaller state's: the mark is wider than the ground under it, so
		// the share works out under what the dot paints and `dotTarget` floors it there. The region
		// keeps everything outside the pixels the dot literally draws, which is all it can be given.
		expect(budget(bySlot(container, 'map-point-hit'), 'style')).toBeCloseTo(POINT_RADIUS, 5)
	})

	it('narrows over regions that only read out, with no pick to make', () => {
		const { container } = renderUI(reading(<MapPoint label="Depot" at={[15, 5]} />))

		// The bug the clicks-only reading left: a readout is a thing under the dot too, and losing it
		// to a 44px hole is the same loss as losing a pick. This is the tiled county maps' own case.
		// The size is pinned by the clickable case above; what this one proves is that a layer with
		// no pick to make earns the claim at all.
		expect(fine(bySlot(container, 'map-point-hit'))).toBe(true)
	})

	it('narrows over regions that answer only a right-click', () => {
		const { container } = renderUI(
			<MapPlat
				aria-label="Test map"
				geography={FIXTURE_GEOJSON}
				width={TIGHT}
				onRegionContextMenu={() => {}}
			>
				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>,
		)

		// A menu is an output like the other two, and its handler rides the group rather than the
		// paths, so it answers on a map whose regions read nothing.
		expect(fine(bySlot(container, 'map-point-hit'))).toBe(true)
	})

	it('keeps the whole target where the regions answer nothing at all', () => {
		// At `TIGHT`, where a layer that DID answer would narrow this dot: at the wider frame the
		// squares can spare a whole finger target, so the case would pass either way and prove
		// nothing about the bit it names.
		const { container } = renderUI(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={TIGHT}>
				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>,
		)

		// The claim is the answering, not the region layer: an atlas whose rows matched none of its
		// shapes binds no pointer handlers on them and leads nowhere, so it takes nothing from the dots
		// over it, the backdrop map `regionsRead` exists to keep cheap.
		expect(fine(bySlot(container, 'map-point-hit'))).toBe(false)
	})

	it('keeps the whole target where the caller switches the layer off', () => {
		const { container } = renderUI(
			<MapPlat
				aria-label="Test map"
				geography={FIXTURE_GEOJSON}
				data={FIXTURE_ROWS}
				regionKey="state"
				categoryKey="zone"
				width={TIGHT}
				regionPointer={false}
				onRegionClick={() => {}}
				onRegionContextMenu={() => {}}
			>
				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>,
		)

		// `regionPointer={false}` withdraws all three answers at once, so every earner above is moot
		// and the dot pays nothing. A drilled map is the case: the one state on screen is the ground
		// its dots stand on, and the dots are the only thing left to reach for.
		expect(fine(bySlot(container, 'map-point-hit'))).toBe(false)
	})

	it('narrows every dot-shaped mark, not just the singular one', () => {
		const { container } = renderUI(
			clickable(
				<MapPoints label="Stops" points={[{ at: [5, 5] }, { at: [25, 4] }]} cluster={false} />,
			),
		)

		const targets = allBySlot(container, 'map-points-hit')

		expect(targets).toHaveLength(2)

		// One rule, read by every mark through `dotTarget`: the reason the region claim needed no
		// per-mark wiring.
		for (const target of targets) {
			expect(fine(target)).toBe(true)
		}
	})

	it('asks nothing of a dot standing off the geography', () => {
		const { container } = renderUI(clickable(<MapPoint label="Buoy" at={[-60, 20]} />))

		// The claim is the region under the dot, so a dot with no region under it owes nothing. The
		// map-wide reading this replaced could not tell the two apart and charged every dot alike:
		// its own stated cost, and the ocean is where a map of places puts a surprising number.
		expect(fine(bySlot(container, 'map-point-hit'))).toBe(false)
	})

	it('keeps the coarse target for a finger even over clickable regions', () => {
		const { container } = renderUI(clickable(<MapPoint label="Depot" at={[15, 5]} />))

		// The `r` attribute is still the finger-sized one; only the `k.hit.fine` override narrows it.
		// A coarse pointer cannot aim at 11px (WCAG 2.5.5), and a region is a large shape it can reach
		// elsewhere.
		expect(
			Number.parseFloat(getSlot(container, 'map-point-hit').getAttribute('r') ?? ''),
		).toBeCloseTo(POINT_HIT_RADIUS, 5)
	})
})

/**
 * A choropleth whose atlas has drawn but whose numbers have not arrived takes the no-data fill on
 * every region, which looks exactly like a map where nothing covers anywhere. `pending` makes the
 * difference visible while the request is in flight.
 */
describe('a map whose values are still loading', () => {
	it('pulses the region layer while its values are loading, and dims it instead under reduced motion', () => {
		const { container } = renderUI(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400} loading>
				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>,
		)

		const paint = bySlot(container, 'map-regions')?.getAttribute('class')

		// On the GROUP, so it inherits to every path: thousands of regions carry no class of their own,
		// the same reason the pointer cursor rides the group. `motion-safe` rather than a bare animation,
		// with a standing dim in its place rather than nothing: a reader who asked for less motion is
		// owed the loading state, not just spared the pulse.
		expect(paint).toContain('motion-safe:animate-pulse')

		expect(paint).toContain('motion-reduce:opacity-50')
	})

	it('does not pulse once the values are in', () => {
		const { container } = renderUI(
			<MapPlat aria-label="Test map" geography={FIXTURE_GEOJSON} width={400}>
				<MapPoint label="Depot" at={[15, 5]} />
			</MapPlat>,
		)

		const paint = bySlot(container, 'map-regions')?.getAttribute('class') ?? ''

		// Neither arm: the dim is the pulse's stand-in, not a second state.
		expect(paint).not.toContain('animate-pulse')

		expect(paint).not.toContain('opacity-50')
	})
})
