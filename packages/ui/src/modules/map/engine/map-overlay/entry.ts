/**
 * The overlay ledger's data shape: what a mark registers with the plat, and
 * what every reader of that ledger reads. Held in the engine rather than with
 * the hook that owns the list (`use-map-legend-registry.ts`). The readout, the
 * selection, and the keyboard cursor all resolve against this shape, and none
 * of them needs React to do it.
 */

import type { ChartPress } from '../../../../plot/press'
import type { MapSeriesColor } from '../../../../recipes/kata/map'
import type { MapClusterInput } from '../map-cluster/sets'
import type { LngLat, MapPoint2D, MapStopPlace, MapSwatchShape } from '../types'
import type { MapSpareResolver } from './spare'

/** The overlay kinds that register legend entries. @internal */
export type MapOverlayKind = 'route' | 'point' | 'marker' | 'geofence'

/**
 * One stop's own readout. Each field can stand alone. A dot that carries a
 * count but no name of its own is as ordinary as one that carries a name.
 *
 * @internal
 */
export type MapStopRow = {
	label?: string
	detail?: string
	/** The swatch of the stop, where the shape of its dot is not the shape of the mark. */
	swatch?: MapSwatchShape
	/** The color of the stop, where its dot has a color of its own. */
	color?: MapSeriesColor
	/**
	 * Every part of the shared summary that the stop is a part of, in the order of
	 * the ledger, the stop itself included. Absent where the summary holds the dots
	 * of one set. The tooltip reads each part, because one drawn summary is one
	 * readout to the pointer.
	 */
	parts?: readonly MapStopPart[]
}

/**
 * One part of a shared summary, by the mark that holds it and the stop of that
 * mark.
 *
 * @internal
 */
export type MapStopPart = {
	id: string
	stop: number
}

/**
 * One dot that a mark draws, as it registers it for the plat's dot pool: where it stands, and how
 * far it paints from its center in device pixels. A dot near it divides ground by both
 * (`ground.ts`).
 *
 * The dot stands in one of two forms, because the pool must hold the place where the mark draws
 * the dot:
 *
 * - `at` is a position in lon/lat, which the pool projects. A point and a pin draw at the image of
 *   their position, so they give this form. After a refit, the pool projects the position again,
 *   and the mark tells it nothing.
 * - `drawn` is the frame position where the mark draws the dot. A summary draws at the mean of the
 *   frame positions of its members, which is not the image of a position that the summary holds.
 *   A set therefore gives each dot in this form, and restakes its dots when a refit moves them.
 *
 * @internal
 */
export type MapEntryDot = { radius: number } & ({ at: LngLat } | { drawn: MapPoint2D })

/**
 * One overlay mark's registration: what the legend draws for it, and what the
 * keyboard cursor needs to stand on it. The mark registers the slot color of
 * its place in the children of the plat, so the ledger and the first render of
 * the mark give one color.
 *
 * The ledger is one list rather than two. A second registry for the cursor would
 * double the state writes per mark. It would also split one identity across
 * two lists that must hold the same order. The legend and the cursor therefore
 * read the same entry.
 *
 * @internal
 */
export type MapOverlayEntry = {
	/** The mark's identity: its caller-supplied `id`, else a generated one. Re-registering replaces in place. */
	id: string
	/** Legend and tooltip name. */
	label: string
	kind: MapOverlayKind
	swatch: MapSwatchShape
	/**
	 * The legend entry this mark shares with its siblings (see
	 * {@link MapOverlayProps.group}). Marks naming one group merge into a single
	 * entry, take one slot color, and answer that entry's toggle and emphasis
	 * together. Absent, the mark holds an entry of its own.
	 */
	group?: string
	/** The slot color the mark paints in, from its place in the children of the plat (`MapOverlaySlot`). */
	slot: MapSeriesColor
	/** The position of the mark's child in the children of the plat. The ledger keeps this order. */
	index: number
	/** A trailing readout: a route's mileage, a point's value. */
	detail?: string
	/**
	 * Every place the keyboard cursor can stand on this mark: a position, or a
	 * frame point for a line ({@link MapStopPlace}). That is one for a singular
	 * mark, one per dot for a plural one, and none where the mark has no
	 * geometry yet.
	 *
	 * A getter rather than a value, and stable across renders. A mark that moves
	 * (a route whose geometry lands from the network) therefore needs no
	 * re-registration. An inline `at={[lon, lat]}` never churns the ledger.
	 *
	 * Required, like the sibling `getStop`. One hook registers every mark on the
	 * map, and it always passes this. An optional field only bought the reader
	 * a fallback for a mark that cannot exist. A mark with no geometry yet
	 * answers with the empty list. A stop at `null` keeps its index and takes no
	 * place under the cursor: a part of a shared summary that another set draws.
	 */
	stopsAt: () => (MapStopPlace | null)[]
	/**
	 * The dots the mark draws, which the plat's dot pool holds: each one where it stands, with the
	 * radius it paints at in device pixels. A point's dot is its stop. A `MapMarker` draws two pins
	 * but has one stop, the middle of its leg. A set gives each dot where it draws it, which is not
	 * where the keyboard stands on a summary. Absent on the line and area marks: a route's waypoints
	 * and a zone's ring paint nothing a pointer could be aimed at instead of. Stable like
	 * {@link stopsAt}.
	 */
	dotsAt?: () => MapEntryDot[]
	/**
	 * The dots that the mark puts in the shared pass of the plat (`sets.ts`), and
	 * the gap that it asks for. Registered by a {@link MapPoints} that clusters,
	 * and absent on every other mark. Stable like {@link stopsAt}: the mark
	 * restakes its dots in the pass when they move.
	 */
	clusterAt?: () => MapClusterInput
	/**
	 * What each of this mark's stops reads out, where that differs from the mark's
	 * own `label` and `detail`. That is a plural mark's dots, each naming its own
	 * stop. Absent on every singular mark, whose one stop reads the mark.
	 *
	 * Plain data, not a getter like {@link stopsAt}. The table draws this during
	 * its own render, so it has to change the ledger to reach the screen. The
	 * positions can stay behind a getter because nothing draws them: the cursor
	 * reads them on a keypress.
	 */
	stopRows?: MapStopRow[]
	/**
	 * Picks one of the mark's stops: what Enter or Space calls with the keyboard
	 * cursor on it, and what a click reports. Stable like {@link stopsAt}, and
	 * registered only where the mark answers a pick, so its presence is the
	 * question the plat's tab-stop gate asks.
	 */
	activate?: (stop: number, press: ChartPress) => void
	/**
	 * Reports a right-click on one of the mark's stops, as a click on the stop
	 * reports a pick. Stable like {@link activate}, and registered only where the
	 * mark answers a right-click. The plat reports a right-click on a shared
	 * summary to each of its parts through it (`targetParts`).
	 */
	menu?: (stop: number) => void
	/**
	 * The reach, in device pixels, a dot at this frame position can take before it
	 * starts eating ground this mark needs to stay pointable. It is `Infinity`
	 * where the dot competes with nothing here, the identity of the minimum the
	 * plat folds these into. Registered by the area-shaped marks alone, which
	 * spares the plat a call per dot for every mark that holds no ground. Absence
	 * and a claim of `Infinity` are the same answer. The gate is therefore a cost
	 * the ledger declines to pay, rather than a distinction the rule reads.
	 *
	 * A measure rather than a membership, because the question a dot is really
	 * asking is how much room it has. The in-or-out form could not answer it at
	 * the boundary. That is exactly where a zone drawn through its own marks
	 * puts them. A ray cast at a vertex is decided by the ring's winding and its
	 * concavity, so four corners of one zone answered four different ways.
	 *
	 * Stable like {@link stopsAt}, and reading the mark's live geometry, so a zone
	 * that moves or is redrawn never re-registers. The ledger's every write
	 * re-sorts it and re-renders the legend, which a field typed into would
	 * otherwise pay on each keystroke.
	 *
	 * The zoom scale is the second argument, as it is for the resolver that the
	 * plat folds these into. A zoom therefore changes no budget.
	 */
	spare?: MapSpareResolver
	/**
	 * Which drawn stop holds an index the mark reported. The two part on a
	 * {@link MapPoints}, whose clicks name a dot in the caller's own points. Its
	 * stops are the drawn groups those dots merged into. `null` where the mark
	 * has no stop for that index.
	 *
	 * Every mark registers one, `ownStop` where it draws the stops it reports. The
	 * plat therefore asks one question of every entry, to mark the picked stop's
	 * table row. Stable like {@link stopsAt}, so a regrouping never re-registers;
	 * the mark itself resolves off the live grouping it holds.
	 */
	getStop: (index: number) => number | null
	/**
	 * The index that the mark reports for one of its drawn stops: the inverse of
	 * {@link getStop}. Registered only by a mark whose stops regroup, a
	 * {@link MapPoints}, which reports the first point of a dot. A target on such
	 * a mark holds this index, so the cursor and the readout stay on the point
	 * after a zoom regroups the dots. Stable like {@link stopsAt}.
	 */
	getIndex?: (stop: number) => number | undefined
}

/**
 * The fields of an entry that the geometry readers of the plat read. The
 * readers are the slot colors, the toggles, the order, the dot pool, the spare
 * resolver, and the keyboard stops. The readout fields are not in the list:
 * `label`, `detail`, `swatch`, and `stopRows`.
 *
 * One list, so that the type and the comparison below cannot disagree.
 *
 * @internal
 */
const ANCHOR_FIELDS = [
	'id',
	'group',
	'slot',
	'stopsAt',
	'dotsAt',
	'spare',
	'getIndex',
] as const satisfies readonly (keyof MapOverlayEntry)[]

/** As much of a registered mark as the geometry readers of the plat read. @internal */
export type MapOverlayAnchor = Pick<MapOverlayEntry, (typeof ANCHOR_FIELDS)[number]>

/**
 * Whether two ledgers hold the same anchors in the same order, so the plat can
 * keep what it derived from them. A regroup changes the stop rows of a set, and
 * a new readout changes a label or a detail. Each one writes the ledger, but
 * neither changes an anchor.
 *
 * @internal
 */
export function sameAnchors(
	prev: readonly MapOverlayAnchor[],
	next: readonly MapOverlayAnchor[],
): boolean {
	return (
		prev.length === next.length &&
		prev.every((entry, index) => {
			const other = next[index]

			return other !== undefined && ANCHOR_FIELDS.every((field) => entry[field] === other[field])
		})
	)
}
