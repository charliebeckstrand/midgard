// @vitest-environment node
import states from 'us-atlas/states-10m.json'
import { describe, expect, it } from 'vitest'
import { type MapDotMark, markTargets } from '../../modules/map/engine/map-cluster/crowd'
import { clusterAnchor, clusterSpan } from '../../modules/map/engine/map-cluster/geo'
import { clusterPoints, groupsByMember } from '../../modules/map/engine/map-cluster/group'
import { clusterRadius } from '../../modules/map/engine/map-cluster/radius'
import {
	createClusterStore,
	groupSets,
	type MapPointGrouping,
	sameClusterEntries,
} from '../../modules/map/engine/map-cluster/sets'
import {
	CLUSTER_COUNT_CHAR_WIDTH,
	CLUSTER_COUNT_INSET,
	CLUSTER_RADIUS_STEPS,
	POINT_CLUSTER_GAP,
	POINT_HIT_RADIUS,
	POINT_RADIUS,
} from '../../modules/map/engine/map-constants'
import { projectPoint } from '../../modules/map/engine/map-geometry/mark'
import { geographyFeatures } from '../../modules/map/engine/map-geometry/topology'
import { rewindFeatures } from '../../modules/map/engine/map-geometry/winding'
import { type MapOverlayEntry, sameAnchors } from '../../modules/map/engine/map-overlay/entry'
import type { LngLat, MapPoint2D } from '../../modules/map/engine/types'
import { fitProjection } from '../helpers/map-fit'
import { englishRadius, flatProjector } from '../helpers/map-flat'

/** The projection has no image past this meridian: the insets a US composite drops. */
const clipped = (position: LngLat): MapPoint2D | null =>
	position[0] > 100 ? null : flatProjector(position)

/** The clear space between mark edges these fixtures group by. */
const GAP = 9

/** Two dots merge under their own widths plus the gap. */
const DOT_REACH = POINT_RADIUS * 2 + GAP

/** The radius of the top grade: what a summary of three digits draws at. */
const TOP_GRADE = CLUSTER_RADIUS_STEPS.at(-1)?.radius ?? POINT_RADIUS

/** The count label in Spanish, which groups from five digits and with a period. */
const spanishCount = new Intl.NumberFormat('es-ES').format

/** Ten dots in a row from `at`, enough of them to grade the mark up. */
const bunch = (at: number): LngLat[] =>
	Array.from({ length: 10 }, (_, step): LngLat => [at + step, 0])

/** Every drawn mark, with the radius it paints. */
const buildMarks = (positions: LngLat[], gap: number | null) =>
	clusterPoints(positions, flatProjector, gap, englishRadius).flatMap((group) =>
		group.at === null ? [] : [{ at: group.at, radius: englishRadius(group.members.length) }],
	)

describe('clusterPoints', () => {
	it('groups the dots inside the reach and leaves the rest apart', () => {
		const groups = clusterPoints(
			[
				[0, 0],
				[10, 0],
				[20, 0],
				[400, 0],
			],
			flatProjector,
			GAP,
			englishRadius,
		)

		expect(groups.map((group) => group.members)).toEqual([[0, 1, 2], [3]])
	})

	it('keeps a chain of dots one reach apart as separate marks', () => {
		// Two dots exactly one reach apart touch at the gap and do not overlap, so
		// the rule keeps them apart. The broad phase must not merge them either.
		const groups = clusterPoints(
			[
				[0, 0],
				[DOT_REACH, 0],
				[DOT_REACH * 2, 0],
			],
			flatProjector,
			GAP,
			englishRadius,
		)

		expect(groups.map((group) => group.members)).toEqual([[0], [1], [2]])
	})

	it('merges no chain through one seed that the rule would split', () => {
		// The middle dot comes first, and each outer dot stands just inside one
		// reach of it. The outer dots stand two reaches apart. The rule merges the
		// middle dot with one of them, and the grown mark stands clear of the other.
		const near = DOT_REACH - 0.1

		const groups = clusterPoints(
			[
				[0, 0],
				[-near, 0],
				[near, 0],
			],
			flatProjector,
			GAP,
			englishRadius,
		)

		expect(groups.map((group) => group.members)).toEqual([[0, 1], [2]])
	})

	it('draws a group at the mean of its members', () => {
		const [group] = clusterPoints(
			[
				[0, 0],
				[8, 0],
				[4, 12],
			],
			flatProjector,
			GAP,
			englishRadius,
		)

		expect(group?.at).toEqual({ x: 4, y: 4 })
	})

	it('holds every point one per group with the grouping off', () => {
		// Off, two dots that plainly cover one another still draw as two: the
		// caller asked for every dot, and nothing may merge behind that.
		const positions: LngLat[] = [
			[0, 0],
			[1, 0],
			[2, 0],
		]

		const groups = clusterPoints(positions, flatProjector, null, englishRadius)

		expect(groups.map((group) => group.members)).toEqual([[0], [1], [2]])
	})

	it('keeps a dot the projection drops as its own group, drawn nowhere', () => {
		// The group holds the readout: a stop the map cannot draw still owes the
		// table a row, and the dots around it must go on reporting the indices the
		// caller passed.
		const groups = clusterPoints(
			[
				[0, 0],
				[200, 0],
				[10, 0],
			],
			clipped,
			GAP,
			englishRadius,
		)

		expect(groups.map((group) => group.members)).toEqual([[0, 2], [1]])

		expect(groups[1]?.at).toBeNull()
	})

	it('merges the summaries whose marks would cover one another', () => {
		// Two bunches the broad phase keeps apart (their first members stand well
		// past a dot's reach) until ten stops each grade the marks up to where they
		// draw over the space between them.
		const reach = englishRadius(10) * 2 + GAP

		expect(
			clusterPoints([...bunch(0), ...bunch(reach - 1)], flatProjector, GAP, englishRadius),
		).toHaveLength(1)
	})

	it('leaves the summaries that stand clear of one another alone', () => {
		const reach = englishRadius(10) * 2 + GAP

		expect(
			clusterPoints([...bunch(0), ...bunch(reach + 1)], flatProjector, GAP, englishRadius),
		).toHaveLength(2)
	})

	it('merges two summaries whose counts grow them into one another', () => {
		// 1,200 stops each, packed onto one spot, with the two spots far enough apart
		// that summaries at the top grade would stand clear, but close enough that
		// the summaries the labels grow overlap.
		const pile = (x: number): LngLat[] => Array.from({ length: 1_200 }, (): LngLat => [x, 0])

		const apart = TOP_GRADE * 2 + GAP + 1

		expect(englishRadius(1_200) * 2 + GAP).toBeGreaterThan(apart)

		const groups = clusterPoints([...pile(0), ...pile(apart)], flatProjector, GAP, englishRadius)

		expect(groups.map((group) => group.members.length)).toEqual([2_400])
	})

	it('leaves no two marks drawing over one another, however the merging chains', () => {
		// The rule the whole pass exists for, on a field dense enough to chain:
		// merging moves a center and grades its mark up, which can then reach a
		// neighbor the broad phase left alone. However that settles, no pair of the
		// marks it draws may come within the gap of one another.
		const field: LngLat[] = []

		for (let x = 0; x < 10; x++) {
			for (let y = 0; y < 10; y++) field.push([x * 18, y * 18])
		}

		const marks = buildMarks(field, GAP)

		expect(marks.length).toBeGreaterThan(1)

		for (const [index, mark] of marks.entries()) {
			for (const other of marks.slice(index + 1)) {
				const span = Math.hypot(mark.at.x - other.at.x, mark.at.y - other.at.y)

				expect(span).toBeGreaterThanOrEqual(mark.radius + other.radius + GAP)
			}
		}
	})
})

describe('clusterAnchor', () => {
	it('anchors a group at the member nearest its spherical centroid', () => {
		const row: LngLat[] = [
			[0, 0],
			[1, 0],
			[3, 0],
		]

		expect(clusterAnchor([0, 1, 2], row)).toEqual([1, 0])
	})

	it('anchors a summary across the albers-usa insets where the composite draws', () => {
		// Ten records on Maui and ten in Presidio, Texas: the Hawaii inset sits
		// beside West Texas in the frame, so the two summaries merge at a phone
		// width. Their spherical centroid lies in the Pacific off Mexico, which the
		// composite does not draw. A group anchored there has no keyboard stop and
		// leaves the dot pool.
		const features = rewindFeatures(geographyFeatures(states))

		const projection = fitProjection('albers-usa', features, 320, 188)

		const project = (at: LngLat) => projectPoint(projection, at)

		const near = (lon: number, lat: number): LngLat[] =>
			Array.from({ length: 10 }, (_, step): LngLat => [lon + step * 0.01, lat])

		const positions = [...near(-156.47, 20.89), ...near(-104.37, 29.56)]

		const grouping = groupSets(
			[{ id: 'records', input: { positions, gap: POINT_CLUSTER_GAP } }],
			project,
			englishRadius,
			1,
		)

		const groups = grouping.sets.get('records')?.groups ?? []

		expect(groups.map(({ members }) => members.length)).toEqual([20])

		const [group] = groups

		expect(project(clusterAnchor(group?.members ?? [], positions))).not.toBeNull()
	})

	it('leaves a lone dot its own position', () => {
		expect(clusterAnchor([0], [[7, 3]])).toEqual([7, 3])
	})
})

describe('clusterSpan', () => {
	it('measures the diameter about the centroid', () => {
		const pair: LngLat[] = [
			[0, 0],
			[1, 0],
		]

		// A degree of longitude at the equator is ~111 km, and the span is the
		// diameter about the centroid, so the pair spans the degree between them.
		expect(clusterSpan([0, 1], pair)).toBeGreaterThan(111_000)

		expect(clusterSpan([0, 1], pair)).toBeLessThan(111_400)
	})

	it('spreads a lone dot over nothing, without a spherical pass', () => {
		expect(clusterSpan([0], [[7, 3]])).toBe(0)
	})
})

describe('clusterRadius', () => {
	/** Half the label at the estimated width, plus the inset on its end. */
	const labelRadius = (label: string) =>
		(label.length * CLUSTER_COUNT_CHAR_WIDTH) / 2 + CLUSTER_COUNT_INSET

	it('grades the mark by how many stops it stands for', () => {
		expect(englishRadius(1)).toBe(POINT_RADIUS)

		const grades = [2, 5, 10, 25].map(englishRadius)

		expect(grades).toEqual([...grades].sort((a, b) => a - b))

		expect(new Set(grades).size).toBe(grades.length)
	})

	it('holds the top grade through every count of three digits', () => {
		expect(englishRadius(999)).toBe(TOP_GRADE)
	})

	it('grows a summary past the top grade to hold a longer count', () => {
		// `1,200` is five characters: wider than the top grade holds.
		expect(englishRadius(1_200)).toBe(labelRadius('1,200'))

		expect(englishRadius(1_200)).toBeGreaterThan(TOP_GRADE)

		expect(englishRadius(12_000)).toBe(labelRadius('12,000'))
	})

	it('sizes the summary to the label the locale writes', () => {
		// Spanish writes no separator under five digits, and a period from five up.
		expect(clusterRadius(1_200, spanishCount)).toBe(labelRadius('1200'))

		expect(clusterRadius(12_000, spanishCount)).toBe(labelRadius('12.000'))

		expect(clusterRadius(1_200, spanishCount)).toBeLessThan(englishRadius(1_200))
	})

	it('never shrinks as the count rises', () => {
		const counts = [1, 2, 9, 99, 999, 1_000, 9_999, 10_000, 99_999, 1_000_000]

		for (const format of [String, spanishCount]) {
			const radii = counts.map((count) => clusterRadius(count, format))

			expect(radii).toEqual([...radii].sort((a, b) => a - b))
		}
	})
})

describe('groupsByMember', () => {
	// Two dots inside the reach and one clear of them: groups [0, 1] and [2].
	const groups = clusterPoints(
		[
			[0, 0],
			[1, 0],
			[100, 0],
		],
		flatProjector,
		GAP,
		englishRadius,
	)

	it('reads back which drawn mark holds each dot, and holds none it never had', () => {
		// The resolution a pick needs: a click names the point a caller passed, and
		// the summary it merged into is what the map draws. Asserted whole, so the
		// entries it does not hold are proved by the same expectation.
		expect([...groupsByMember(groups)]).toEqual([
			[0, 0],
			[1, 0],
			[2, 1],
		])
	})
})

/** A dot of the default size at one frame position. */
const dot = (x: number): MapDotMark => ({ at: { x, y: 0 }, radius: POINT_RADIUS })

/**
 * The one rule every dot-shaped mark sizes its pointer target by. The claims on
 * the ground under a dot arrive folded into one measure (a reach in device
 * pixels). The target is that reach, floored at what the dot paints and capped
 * at the reach a finger takes.
 */
describe('markTargets', () => {
	/** A zone that spares every dot the same room, whatever the position. */
	const spares = (room: number) => () => room

	/** The plat's answer where no zone is drawn at all: the identity of its fold. */
	const open = spares(Number.POSITIVE_INFINITY)

	it('keeps the whole target where nothing claims the ground', () => {
		// Both claims arrive unbounded, so the cap is the only thing left to answer,
		// which is what says the cap lives here and nowhere below.
		expect(markTargets([dot(0)], open)).toEqual([POINT_HIT_RADIUS])
	})

	it('takes what the zone spares, and gives no reach to a neighbor', () => {
		// Two dots 15px apart, each inside the coarse reach of the other. The clip
		// of `ground.ts` divides their ground, so only the zone narrows them.
		expect(markTargets([dot(0), dot(15)], spares(14))).toEqual([14, 14])

		expect(markTargets([dot(0), dot(15)], open)).toEqual([POINT_HIT_RADIUS, POINT_HIT_RADIUS])
	})

	it('floors the target at the radius the dot draws', () => {
		// A zone smaller than the mark on it would leave the dot a dead rim, so the
		// zone gives way: a dot no one can point at reports nothing at all.
		const summary: MapDotMark = { at: { x: 0, y: 0 }, radius: TOP_GRADE }

		expect(markTargets([summary], spares(2))).toEqual([TOP_GRADE])
	})

	it('takes the whole of a summary wider than the finger target', () => {
		// A count of seven characters grows the dot past the 22px cap, and a target
		// held at the cap would leave the dot a dead rim.
		const wide = englishRadius(120_000)

		expect(wide).toBeGreaterThan(POINT_HIT_RADIUS)

		const summary: MapDotMark = { at: { x: 0, y: 0 }, radius: wide }

		expect(markTargets([summary], open)).toEqual([wide])
	})

	it('gives a dot the projection dropped the whole target, unmeasured', () => {
		// It draws nothing and stands nowhere, so no zone can be asked about it.
		expect(markTargets([{ at: null, radius: POINT_RADIUS }], spares(2))).toEqual([POINT_HIT_RADIUS])
	})
})

describe('clusterPoints with a gap for each dot', () => {
	it('groups as one gap does where every dot asks for the same gap', () => {
		const positions: LngLat[] = [[0, 0], [10, 0], [20, 0], [400, 0], ...bunch(600)]

		expect(
			clusterPoints(
				positions,
				flatProjector,
				positions.map(() => GAP),
				englishRadius,
			),
		).toEqual(clusterPoints(positions, flatProjector, GAP, englishRadius))
	})

	it('keeps the larger gap of a pair', () => {
		// The dots stand 14px apart: clear of each other under a gap of 1, and inside
		// a gap of 9. One dot that asks for 9 merges the pair.
		const pair: LngLat[] = [
			[0, 0],
			[14, 0],
		]

		expect(clusterPoints(pair, flatProjector, [1, 1], englishRadius)).toHaveLength(2)

		expect(clusterPoints(pair, flatProjector, [1, GAP], englishRadius)).toHaveLength(1)

		expect(clusterPoints(pair, flatProjector, [GAP, 1], englishRadius)).toHaveLength(1)
	})
})

describe('groupSets', () => {
	const set = (id: string, positions: LngLat[], gap: number | null = GAP) => ({
		id,
		input: { positions, gap },
	})

	it('groups one set alone as clusterPoints does', () => {
		const positions: LngLat[] = [[0, 0], [10, 0], [400, 0], ...bunch(600)]

		const grouping = groupSets([set('a', positions)], flatProjector, englishRadius, 1)

		const groups = grouping.sets.get('a')?.groups ?? []

		expect(groups.map(({ members, at }) => ({ members, at }))).toEqual(
			clusterPoints(positions, flatProjector, GAP, englishRadius),
		)

		expect(groups.every((group) => group.shared === undefined)).toBe(true)
	})

	it('shares a summary between two sets on one place, with a part for each', () => {
		const grouping = groupSets(
			[
				set('stops', [
					[2, 0],
					[400, 0],
					[4, 0],
				]),
				set('depots', [[0, 0]]),
			],
			flatProjector,
			englishRadius,
			1,
		)

		const stops = grouping.sets.get('stops')?.groups ?? []

		const depots = grouping.sets.get('depots')?.groups ?? []

		// The stops keep their own order, by their first dots.
		expect(stops.map((group) => group.members)).toEqual([[0, 2], [1]])

		expect(depots.map((group) => group.members)).toEqual([[0]])

		const summary = stops[0]?.shared

		expect(summary).toBeDefined()

		// One summary, one drawn mark: both parts point at it.
		expect(depots[0]?.shared).toBe(summary)

		expect(depots[0]?.mark).toBe(stops[0]?.mark)

		expect(grouping.marks).toHaveLength(2)

		expect(summary?.count).toBe(3)

		expect(summary?.parts.map(({ id, stop, members }) => ({ id, stop, members }))).toEqual([
			{ id: 'stops', stop: 0, members: [0, 2] },
			{ id: 'depots', stop: 0, members: [0] },
		])

		// The summary draws at the mean of all its dots, and its anchor is the dot
		// nearest their center.
		expect(stops[0]?.at).toEqual({ x: 2, y: 0 })

		expect(summary?.anchor()).toEqual([2, 0])
	})

	it('gives the part of each set the stop it holds in that set', () => {
		const grouping = groupSets(
			[
				set('a', [
					[400, 0],
					[0, 0],
				]),
				set('b', [[2, 0]]),
			],
			flatProjector,
			englishRadius,
			1,
		)

		// The shared summary is the second group of `a`, by its first dot.
		expect(grouping.sets.get('a')?.groups[1]?.shared?.parts[0]?.stop).toBe(1)

		expect(grouping.sets.get('a')?.groups[1]?.shared?.parts[1]?.stop).toBe(0)
	})
})

describe('createClusterStore', () => {
	// A pair 12 units apart, and one dot clear of a merge with them. The pair
	// merges while the reach of two dots spans more than 12 units, which is each
	// scale above 0.6.
	const input = {
		positions: [
			[0, 0],
			[12, 0],
			[36, 0],
		] as LngLat[],
		gap: GAP,
	}

	const set: MapOverlayEntry = {
		id: 'a',
		label: 'Stops',
		kind: 'point',
		swatch: 'dot',
		stopsAt: () => [],
		getStop: (index) => index,
		clusterAt: () => input,
	}

	const bind = () => createClusterStore([set], new Set(), flatProjector, englishRadius).grouping()

	const members = (grouping: MapPointGrouping) =>
		grouping.sets.get('a')?.groups.map((group) => group.members)

	it('holds the grouping of the last scale', () => {
		const at = bind()

		expect(at(1)).toBe(at(1))
	})

	it('keeps the grouping through a scale that moves no dot to another group', () => {
		const at = bind()

		const fit = at(1)

		const near = at(0.8)

		expect(members(near)).toEqual([[0, 1], [2]])

		expect(near).toBe(fit)
	})

	it('gives new sets and new marks for a scale that regroups', () => {
		const at = bind()

		const fit = at(1)

		const close = at(0.5)

		expect(members(close)).toEqual([[0], [1], [2]])

		expect(close.sets).not.toBe(fit.sets)

		expect(close.marks).not.toBe(fit.marks)

		// The way back regroups too, so it is not the first grouping.
		expect(at(1).sets).not.toBe(fit.sets)
	})
})

describe('sameClusterEntries', () => {
	const clusterAt = () => ({ positions: [], gap: 4 })

	const set: MapOverlayEntry = {
		id: 'stops',
		label: 'Stops',
		kind: 'point',
		swatch: 'dot',
		stopsAt: () => [],
		getStop: (index) => index,
		clusterAt,
	}

	const route: MapOverlayEntry = {
		id: 'leg',
		label: 'Leg',
		kind: 'route',
		swatch: 'line',
		stopsAt: () => [],
		getStop: () => 0,
	}

	it('holds through a change that the pass does not read', () => {
		// A regroup gives the set new stop rows, and a route that does not cluster
		// joins the ledger.
		expect(sameClusterEntries([set], [{ ...set, stopRows: [{ label: 'Stops' }] }, route])).toBe(
			true,
		)
	})

	it('changes with a set that the pass reads', () => {
		expect(sameClusterEntries([set], [set, { ...set, id: 'depots' }])).toBe(false)

		expect(sameClusterEntries([set], [{ ...set, group: 'fleet' }])).toBe(false)

		expect(sameClusterEntries([set], [{ ...set, activate: () => {} }])).toBe(false)
	})
})

describe('sameAnchors', () => {
	const stopsAt = () => []

	const set: MapOverlayEntry = {
		id: 'stops',
		label: 'Stops',
		kind: 'point',
		swatch: 'dot',
		stopsAt,
		dotsAt: () => [],
		getStop: (index) => index,
	}

	it('holds through a change of a readout', () => {
		// A regroup gives the set new stop rows, and a new label is a readout too.
		const read: MapOverlayEntry = {
			...set,
			label: 'Depots',
			detail: '3',
			stopRows: [{ label: 'A' }],
		}

		expect(sameAnchors([set], [read])).toBe(true)
	})

	it('changes with each field that a geometry reader of the plat reads', () => {
		expect(sameAnchors([set], [set, { ...set, id: 'depots' }])).toBe(false)

		expect(sameAnchors([set], [{ ...set, id: 'depots' }])).toBe(false)

		expect(sameAnchors([set], [{ ...set, group: 'fleet' }])).toBe(false)

		expect(sameAnchors([set], [{ ...set, color: 'blue' }])).toBe(false)

		expect(sameAnchors([set], [{ ...set, stopsAt: () => [] }])).toBe(false)

		expect(sameAnchors([set], [{ ...set, dotsAt: undefined }])).toBe(false)

		expect(sameAnchors([set], [{ ...set, spare: () => 0 }])).toBe(false)

		expect(sameAnchors([set], [{ ...set, getIndex: (stop) => stop }])).toBe(false)
	})
})
