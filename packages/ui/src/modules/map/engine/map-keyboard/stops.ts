/**
 * The stop list the keyboard cursor walks: every drawn region and every drawn
 * overlay mark, flattened into one field in frame coordinates. Building it here
 * rather than at either reader is what lets the cursor cross geography and
 * overlays the way the pointer does.
 */

import type { ValueStore } from '../../../../utilities/emitter'
import type { MapHoverTarget } from '../map-hover/target'
import type { MapOverlayEntry } from '../map-overlay/entry'
import type { LngLat, MapPoint2D, MapProjector, MapStopPlace } from '../types'

/**
 * One place the keyboard cursor can stand, in frame coordinates: a region at its
 * centroid, or an overlay mark at its own anchor. The list is flat and already
 * filtered. A region the geometry dropped, a mark the projection has no image
 * for, and a mark the legend has toggled off never become stops. The cursor
 * therefore steps geography and overlays as one field, the way the pointer
 * crosses them, and only ever stands where the map draws.
 *
 * The target is {@link MapHoverTarget} itself, not a copy of its shape. The hook
 * hands it straight to the hover context, so a third mark kind must reach both
 * or neither.
 *
 * @internal
 */
export type MapStop = {
	target: MapHoverTarget
	at: MapPoint2D
}

/** As much of a registered mark as its stops need. @internal */
type MapAnchoredEntry = Pick<MapOverlayEntry, 'id' | 'stopsAt' | 'getIndex'>

/**
 * The cursor's stop list: every region at its centroid, then every registered
 * overlay at its own anchor, each in frame coordinates. A position goes through
 * the projection, and a frame point stays as it is. Regions lead, so Home and
 * End read as the geography's own ends and the marks drawn over it follow.
 *
 * Four things keep a stop out. At each, the mark draws nothing of its own:
 *
 * - a region whose geometry carries no centroid
 * - a mark the projection has no image for (the US composite drops points
 *   outside its insets)
 * - a mark the legend has toggled off, which unmounts its shapes while its
 *   registration stands
 * - a stop at `null`: a part of a shared summary that another set draws, which
 *   the stop of that set stands for
 *
 * A toggled-off region is not one of them (it still paints, in the neutral
 * fill), so the geography stays whole under the cursor.
 *
 * @internal
 */
export function mapStops(
	centroids: (LngLat | null)[],
	entries: readonly MapAnchoredEntry[],
	hidden: ReadonlySet<string>,
	project: MapProjector,
): MapStop[] {
	const stops: MapStop[] = []

	for (const [index, at] of centroids.entries()) {
		const point = placeStop(at, project)

		if (point !== null) stops.push({ target: { kind: 'region', index }, at: point })
	}

	for (const entry of entries) {
		if (hidden.has(entry.id)) continue

		// A mark holds one stop, or one per dot where it is plural, and the stop
		// keeps its own ordinal even when an earlier one drops off the projection
		// or stands at `null`, so the index the cursor reports always names the
		// caller's own point.
		for (const [stop, at] of entry.stopsAt().entries()) {
			const point = placeStop(at, project)

			if (point !== null) stops.push({ target: entryTarget(entry, stop), at: point })
		}
	}

	return stops
}

/**
 * Where a stop draws: a frame point as it is, and a position through the
 * projection. `null` where it has no place or the projection drops it.
 *
 * @internal
 */
function placeStop(at: MapStopPlace | null, project: MapProjector): MapPoint2D | null {
	if (at === null) return null

	return Array.isArray(at) ? project(at) : at
}

/**
 * The target of one stop of a mark. A mark whose stops regroup gives the index
 * that it reports for the stop. Thus the target holds the point, and not only
 * the position of its stop.
 *
 * @internal
 */
export function entryTarget(
	entry: Pick<MapOverlayEntry, 'id' | 'getIndex'>,
	stop: number,
): MapHoverTarget {
	const reported = entry.getIndex?.(stop)

	return reported === undefined
		? { kind: 'entry', id: entry.id, stop }
		: { kind: 'entry', id: entry.id, stop, reported }
}

/**
 * The moves of the overlay marks on a plat, as a store that the keyboard cursor
 * reads through `useSyncExternalStore`. The value is the version: a count that
 * grows by one with each move.
 *
 * @remarks
 * A mark reads its stops through a stable getter, so that a move does not write
 * the ledger again, as the dot pool states (`MapDotPool`). The plat therefore sees no change
 * when a mark moves, and the cursor holds the stop list that it resolved last.
 * The mark adds one to the version when its stops change, and the cursor
 * resolves the list again from the next version.
 *
 * @internal
 */
export type MapStopMoves = ValueStore<number>
