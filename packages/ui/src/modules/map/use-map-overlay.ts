'use client'

import type { MouseEvent, PointerEvent } from 'react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { cn } from '../../core/cn'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import type { ChartPress } from '../../plot/press'
import { clickPress } from '../../plot/press'
import type { MapSeriesColor } from '../../recipes/kata/map'
import { k } from '../../recipes/kata/map'
import {
	useMapHoverActions,
	useMapOverlaySlot,
	useMapPlat,
	useMapPointed,
	useMapZoomScale,
} from './context'
import type { MapGroundDot } from './engine/map-cluster/ground'
import type { MapClusterInput } from './engine/map-cluster/sets'
import { markAnchorAt } from './engine/map-hover/anchor'
import { mapMarkDimmed } from './engine/map-hover/target'
import { entryTarget } from './engine/map-keyboard/stops'
import { entryLegendId } from './engine/map-legend/items'
import type { MapEntryDot, MapOverlayKind, MapStopRow } from './engine/map-overlay/entry'
import { ownStop, pickedStops } from './engine/map-overlay/selection'
import type { MapSpareResolver } from './engine/map-overlay/spare'
import type { MapPoint2D, MapProjector, MapStopPlace, MapSwatchShape } from './engine/types'

/** The stop a hit shape names, read back off the element the event fired on. @internal */
function stopFrom(event: { currentTarget: Element }): number {
	return markAnchorAt(event.currentTarget)?.stop ?? 0
}

/**
 * The props every overlay mark shares: its identity, its legend text and paint,
 * and the pointer reporters. {@link MapRoute}, {@link MapPoint},
 * {@link MapMarker}, {@link MapPoints}, and {@link MapGeofence} each add their
 * own geometry to these.
 */
export type MapOverlayProps = {
	/**
	 * Stable identity for the mark, reported by {@link onClick} and
	 * {@link onContextMenu}, so a click keys straight into the caller's own rows.
	 * It is the overlays' twin of a region's `regionId`.
	 *
	 * It is also the legend key, so an explicit id survives a remount. The mark
	 * keeps its slot color and its toggled-off state, where a generated one would
	 * register afresh. Must be unique within the plat. Omitted, the mark generates
	 * its own and the identity the reporters hand back is opaque but still stable
	 * for the mount.
	 */
	id?: string
	/**
	 * Legend and tooltip name. One entry per mark however many shapes it draws,
	 * unless {@link group} merges it with the marks standing for the same place.
	 */
	label: string
	/**
	 * A name shared with the marks that stand for the same place, merging them into
	 * ONE legend entry. That is a depot's catchment and the depot inside it as a
	 * single row, rather than the same city listed twice.
	 *
	 * The group's first member names the entry and gives it its {@link detail}.
	 * The order the marks are written in decides it. That is the order a zone
	 * already has to be written in, to draw behind the marks it holds. The entry
	 * keys itself with one swatch per distinct mark shape in the group. A square beside a dot therefore says an
	 * area and a point, without a word for either. Toggling it hides every member,
	 * and pointing it emphasizes them together.
	 *
	 * The group also takes ONE slot color, its first member's. That holds whether
	 * it is an explicit {@link color} or the slot the plat assigned. Two colors
	 * under one label would read as two things. So a group of children of the plat
	 * needs no `color` at all to draw as one, and naming the first member's color
	 * names the group's. A group whose members all stand inside a component of
	 * your own names its color on each member (see {@link color}).
	 *
	 * Omitted, the mark takes an entry of its own, which is every mark's default.
	 * Merging is worth asking for where the marks are one thing to the reader, and
	 * wrong where they are separately switchable.
	 *
	 * @remarks It groups the LEGEND alone. Each mark keeps its own tooltip, its own
	 * table row, and its own keyboard stop. The pointer lands on a mark and not on
	 * a group. A reader pointing the zone still reads the zone.
	 */
	group?: string
	/**
	 * Named mark color override; defaults to the next slot after the region categories.
	 *
	 * The plat gives each of its children a slot in the order they are written,
	 * so each mark draws in its color in the server markup, before the scripts
	 * run. A mark that mounts later, such as a route whose roads load after the
	 * mount, still takes the color of its place.
	 *
	 * @remarks A component of your own that holds marks takes one slot, as one
	 * mark does. Its marks share that slot unless each names its own `color`. A
	 * member of a `group` inside it takes the color of the group's first member
	 * among the children of the plat. Where no member is a child of the plat, give
	 * each member the `color` of the group.
	 *
	 * @defaultValue `'blue'`, or the next slot color in the fixed order after the region categories and the earlier marks.
	 */
	color?: MapSeriesColor
	/** A trailing readout in the legend and tooltip: a count, a status, a mileage. */
	detail?: string
	/**
	 * Fires when a click lands on the mark (anywhere on its hit shape, the same
	 * target the tooltip reads) with the mark's {@link id} and the
	 * {@link ChartPress} that picked it. `MapPlat`'s `onRegionClick` reports in
	 * the same way, so a map whose regions and overlays are both pickable reports
	 * both the one way.
	 *
	 * Set, the mark carries a pointer cursor. The keyboard reaches it through the
	 * plot region's own cursor. That cursor visits every overlay alongside the
	 * regions, and activates the one it sits on with Enter or Space. A tap
	 * picks the mark, as a click does.
	 *
	 * Adding the reported pair to `MapPlat`'s `selectedOverlays` haloes the
	 * pick, the way `selectedRegions` rings a picked region.
	 */
	onClick?: (id: string, press: ChartPress) => void
	/**
	 * Fires when a right-click lands on the mark, with the same identity
	 * {@link onClick} reports. It serves a context menu wrapping the map, which
	 * needs to name what it opened over. Takes no pointer affordance and never
	 * prevents default, so the menu still opens.
	 *
	 * The ContextMenu key or Shift+F10 on the plot region reports the mark that
	 * the keyboard cursor sits on, through the same handler.
	 */
	onContextMenu?: (id: string) => void
}

/**
 * The reporters as the hook takes them, naming the stop as well as the mark. A
 * singular mark passes its public `onClick` straight through, and never sees
 * the stop it does not have. A plural mark passes `onStopClick` instead, which
 * names the stop. A singular mark's public `(id) => void` menu is assignable to
 * `onContextMenu`.
 *
 * @internal
 */
type MapOverlayReporters = {
	onStopClick?: (id: string, stop: number, press: ChartPress) => void
	onContextMenu?: (id: string, stop: number) => void
}

/** What an overlay hands {@link useMapOverlay} beyond its shared props. @internal */
type MapOverlayConfig = Omit<MapOverlayProps, 'onContextMenu'> &
	MapOverlayReporters & {
		kind: MapOverlayKind
		swatch: MapSwatchShape
		/**
		 * Where the keyboard cursor can stand on this mark ({@link MapStopPlace}):
		 * a point's own position, the frame middle of a drawn line, every dot of a
		 * plural mark. Empty while the mark has no geometry yet.
		 *
		 * A thunk, so a plural mark's O(N) build lands on the one keypress that
		 * reads it rather than on every render.
		 *
		 * Hold its identity until the stops move. A new identity tells the keyboard
		 * cursor to resolve its stops again, so a thunk made inline does that on
		 * each render. A stop at `null` takes no place under the cursor (see
		 * {@link MapOverlayEntry.stopsAt}).
		 */
		stops: () => (MapStopPlace | null)[]
		/**
		 * Whether the mark has a shape to draw: `false` while its geometry is empty,
		 * or while the projection drops all of it. The legend toggle is not a part
		 * of it, because the hook reads that itself.
		 */
		drawn: boolean
		/**
		 * The dots the mark draws, for the plat's dot pool (see
		 * {@link MapOverlayEntry.dotsAt}): each where it stands, with the radius it
		 * paints at. Passed by the dot-drawing marks alone. A point passes its one
		 * dot, a marker passes its two pins, and a set passes each dot where it draws
		 * it.
		 *
		 * Hold its identity until the dots move. A new identity restakes the
		 * mark's dots in the pool, so the dots near it divide their ground again.
		 * A thunk made inline therefore gathers the mark again on each render.
		 */
		dots?: () => MapEntryDot[]
		/**
		 * The dots that the mark puts in the shared pass of the plat, and its gap
		 * (see {@link MapOverlayEntry.clusterAt}). Passed by a {@link MapPoints}
		 * that clusters, and absent on every other mark.
		 *
		 * Hold its identity until the dots or the gap change. A new identity
		 * restakes the mark in the pass, so every set groups again.
		 */
		cluster?: MapClusterInput
		/**
		 * How much reach this mark leaves a dot standing on it (see
		 * {@link MapOverlayEntry.spare}). Passed by the area-shaped marks alone, and
		 * read live like {@link stops}, so a redrawn zone never re-registers.
		 *
		 * Hold its identity until the budget changes. A new identity tells the dots
		 * to measure their targets again, so a resolver made inline does that on
		 * each render. The zoom scale is an argument, so a zoom keeps the identity.
		 */
		spare?: MapSpareResolver
		/**
		 * Per-dot readouts for a plural mark, absent on a singular one. Plain data,
		 * because the table draws it (see {@link MapOverlayEntry.stopRows}). Keyed
		 * by content below, so an inline `points` never loops the ledger.
		 */
		stopRows?: MapStopRow[]
		/**
		 * Which drawn stop holds a reported index, where the mark's clicks count in
		 * another space than its stops (see {@link MapOverlayEntry.getStop}). Passed
		 * live rather than through the ref the registration rides, because the
		 * grouping behind it answers the drawn frame. A refit that regroups must
		 * move the halo with it.
		 */
		getStop?: (index: number) => number | null
		/**
		 * The index that the mark reports for a drawn stop, where a zoom regroups
		 * its stops (see {@link MapOverlayEntry.getIndex}). Passed live like
		 * {@link getStop}.
		 */
		getIndex?: (stop: number) => number | undefined
		/**
		 * Whether a stop has an image, where some stops of the mark draw and others
		 * do not. Absent on a singular mark, whose one stop draws with {@link drawn}.
		 * Hold its identity until the stops change.
		 */
		drawsStop?: (stop: number) => boolean
	}

/**
 * The DOM props one of a mark's hit shapes spreads: {@link MapOverlay.hit}'s
 * return. Named here so the hit-props factories take exactly what a mark
 * produces, and nothing a caller could widen the target with. Named once, so
 * the dot's factory and the line's read one type.
 *
 * @internal
 */
export type MapOverlayHit = ReturnType<MapOverlay['hit']>

/** The resolved plat state and DOM props an overlay draws itself from. @internal */
export type MapOverlay = {
	/** The slot color, from the place of the mark in the children of the plat. */
	slot: MapSeriesColor
	/** Whether the legend has toggled this mark off. */
	hidden: boolean
	/**
	 * How much reach the drawn zones and the region layer leave a mark at a
	 * position. It is the plat's whole ledger asked at one point, tightest budget
	 * winning. A dot-shaped mark reads it per dot to size its hit target. A dot
	 * gives a zone only as much room as that zone can spare. It takes it all back
	 * the moment the legend puts the zone away.
	 *
	 * Bound to the zoom scale here, which the plat's own resolver takes as a second
	 * argument it cannot supply (see {@link MapPlatContextValue.spare}).
	 */
	spare: (at: MapPoint2D) => number
	/** Projects lon/lat to frame coordinates; `null` off the projection. */
	project: MapProjector
	/**
	 * What one CSS pixel spans in frame units under the plat's zoom: `1` at
	 * rest. Every pixel spec a mark draws multiplies by it: its stroke widths,
	 * its hit shapes, and a summary's count. Published here so a mark reads the
	 * rule off the seam it already consumes, rather than each one remembering to
	 * reach for the scale itself. `MapZoomScaleContext` states the rule.
	 */
	unitsPerPixel: number
	/**
	 * Asks for every OTHER visible dot-drawing mark's dots, in frame units, each with the radius it
	 * paints at (see
	 * {@link MapPlatContextValue.pool}). A dot-shaped mark divides its pointer target's ground
	 * against these, so two marks standing on top of one another no longer overlap.
	 *
	 * A resolver rather than the pool itself, and bound to this mark's id. The exclusion is the one
	 * part a mark could get wrong, and it is still not the mark's to state. Lazy because only a
	 * dot-shaped mark reads it, and the pool invokes every other entry's `dotsAt`. `MapPoints`
	 * registers that as a thunk, so the pass lands on the one reader.
	 *
	 * Resolved eagerly here, every mark triggers that pass for every other mark: M² of them. Where
	 * no dot-shaped mark is mounted, each of the M marks then discards the answer. Memoize the result
	 * at the call site. The resolver is stable until the plat's ledger, toggles or fit change, or
	 * until the dots of another mark move.
	 */
	neighbors: () => MapGroundDot[]
	/** Whether the plat animates; the mark enters its shapes when it does. */
	animate: boolean
	/**
	 * The place of the mark in the children of the plat, and the number of
	 * children, so a mount reveal can stagger by it.
	 */
	order: { index: number; count: number }
	/** The dim class for the mark's group, under the shared emphasis. */
	dim: string
	/**
	 * Whether the plat holds a stop of the mark selected. A pick that names
	 * another mark, or an index the mark has no stop for, does not count. A
	 * singular mark haloes itself while it holds. A plural mark resolves its own
	 * halos against its grouping, because a pick can name a shared summary that
	 * another set draws.
	 */
	selected: boolean
	/** Clears the hover as the pointer leaves the mark's group. */
	onPointerLeave: () => void
	/**
	 * Props for one invisible hit shape, named by which of the mark's stops it
	 * covers: `0` for a singular mark. Carries the anchor the scroll-settle
	 * resolve reads, the hover tracker, and the click reporters with their cursor
	 * affordance.
	 */
	hit: (stop?: number) => {
		'data-entry-id': string
		'data-entry-stop': number
		className: string | undefined
		onPointerEnter: (event: PointerEvent<SVGElement>) => void
		onPointerMove: (event: PointerEvent<SVGElement>) => void
		onClick: ((event: MouseEvent<SVGElement>) => void) | undefined
		onContextMenu: ((event: MouseEvent<SVGElement>) => void) | undefined
	}
}

/** Whether two lists of stop rows read the same: each field of each row, in order. @internal */
function sameStopRows(prev: MapStopRow[] | undefined, next: MapStopRow[] | undefined): boolean {
	if (prev === undefined || next === undefined) return prev === next

	return (
		prev.length === next.length &&
		next.every(
			(row, index) =>
				row.label === prev[index]?.label &&
				row.detail === prev[index]?.detail &&
				row.swatch === prev[index]?.swatch &&
				row.color === prev[index]?.color &&
				sameParts(row.parts, prev[index]?.parts),
		)
	)
}

/** Whether two lists of the parts of a shared summary name the same stops, in order. @internal */
function sameParts(
	prev: MapStopRow['parts'] | undefined,
	next: MapStopRow['parts'] | undefined,
): boolean {
	if (prev === undefined || next === undefined) return prev === next

	return (
		prev.length === next.length &&
		next.every((part, index) => part.id === prev[index]?.id && part.stop === prev[index]?.stop)
	)
}

/**
 * The plumbing every overlay mark shares: identity, legend registration, the
 * resolved paint and toggle state, the hover tracker, and the click reporters.
 * Each overlay keeps only its own geometry and its own drawn shapes.
 *
 * The mark registers its keyboard stops and its activation alongside its legend
 * entry. The plat's cursor can therefore step onto it, and Enter can pick it
 * without the plat knowing what kind of mark it is. A mark can hold more than
 * one stop, every dot of a {@link MapPoints}. The cursor, the tooltip, and the
 * click all name the stop. The legend, the toggle, and the emphasis stay with
 * the mark as a whole.
 *
 * The stops and the reporters ride stable getters over a ref, so a moving mark
 * (or an inline handler) never re-registers.
 *
 * @internal
 */
export function useMapOverlay({
	id: given,
	label,
	group,
	color,
	detail,
	onClick,
	onStopClick,
	onContextMenu,
	kind,
	swatch,
	stops,
	drawn,
	dots,
	cluster,
	spare: ownSpare,
	stopRows,
	getStop,
	getIndex,
	drawsStop,
}: MapOverlayConfig): MapOverlay {
	const generated = useId()

	const id = given ?? generated

	// Which id this mark's emphasis answers to: its group's legend id where it
	// merged into one, else its own. `mapMarkDimmed` compares the focused id of
	// the legend with the group id that its caller passes, so a grouped mark is
	// not a case that it learns.
	//
	// The toggle reads it too. The plat expands a group that the legend switched
	// off into its members for the readers that hold no group of their own (the
	// keyboard stops, the dot pool, the cluster pass, the zone budgets, the
	// tooltip). That expansion reads the ledger, which is empty until the marks
	// register. The switchboard holds the group id itself from the first render,
	// so a mark that a default hides draws nothing on the server either.
	const groupId = entryLegendId({ id, group })

	// The place of the mark among the children of the plat. A group paints the
	// color that its first member among the children claimed, wherever the
	// member stands. Otherwise the mark paints its own color, then the slot of
	// its place.
	const place = useMapOverlaySlot()

	const claimed = group === undefined ? undefined : place.groups.get(group)

	const slot = claimed ?? color ?? place.color

	const {
		project,
		register,
		hidden,
		spare,
		pool,
		clusters,
		moves,
		animate,
		recede,
		selectedOverlays,
	} = useMapPlat()

	const { set, get } = useMapHoverActions()

	// Only whether this mark dims. A crossing or a legend hover that leaves the
	// answer as it was, such as one between two regions, renders no overlay mark.
	// A plat that does not recede dims no mark.
	const dimmed = useMapPointed(
		(pointed, emphasis) =>
			recede && mapMarkDimmed(pointed, { kind: 'entry', id, stop: 0 }, emphasis, groupId),
	)

	const unitsPerPixel = useMapZoomScale()

	// The mark's own stop resolution, defaulted once: a mark that draws the stops
	// it reports holds one, its own. Spelling the fallback here rather than at each
	// reader is what makes the halo below and the plat's picked row the same
	// question: the drift `engine/map-overlay/selection.ts` exists to prevent.
	const resolveStop = getStop ?? ownStop

	// The live stops, read when each one runs rather than captured in the
	// registration: a mark's geometry changes as it lands, and that cannot churn the
	// ledger, whose every write re-sorts it and re-renders the legend. `stopsAt` also
	// runs during render: a neighbor pools the dots of this mark for its ground
	// (`map-point.tsx`). So the values are in a ref, not in an effect event, which
	// throws when it runs during render.
	//
	// Synced in a layout effect rather than in render. Every render-time reader
	// runs off the ledger or off a store that this effect tells after the sync: the
	// plat gathers the dot pool once per `entries`, `hidden`, or projection, and the
	// table resolves its picked row once per `entries` or pick. By the time any of
	// those runs again, this effect has written the committed values.
	const live = useRef({ stops, dots, cluster, resolveStop, getIndex, ownSpare })

	useLayoutEffect(() => {
		const last = live.current

		live.current = { stops, dots, cluster, resolveStop, getIndex, ownSpare }

		// A move changes no entry of the ledger, so it cannot reach a store of the
		// plat through the ledger. Each store holds what it read last: the pool holds
		// the dots, the shared pass holds the input of the set, the keyboard cursor
		// holds the stops, and the resolver of the plat holds the budget of the zone.
		// The mark therefore tells each store when the identity of the value that the
		// store reads changes. Each store reads the new value through `live`, so the
		// tells come after the write. The effect is a layout effect, so that each
		// reader has the new answer before the move paints.
		if (last.dots !== dots) pool.restake(id)

		if (last.cluster !== cluster) clusters.restake(id)

		if (last.stops !== stops) moves.set(moves.get() + 1)

		if (last.ownSpare !== ownSpare) spare.reground()
	}, [stops, dots, cluster, resolveStop, getIndex, ownSpare, pool, clusters, moves, spare, id])

	const stopsAt = useCallback(() => live.current.stops(), [])

	const dotsAt = useCallback(() => live.current.dots?.() ?? [], [])

	// The fallback is the input of a set with its grouping off, which the pass
	// leaves out. It cannot fire in fact, because only a set that clusters
	// registers this getter.
	const clusterAt = useCallback(() => live.current.cluster ?? { positions: [], gap: null }, [])

	// Registered by the dot-drawing marks alone, a fact fixed per mark kind.
	const ownDots = dots === undefined ? undefined : dotsAt

	// Registered by a set that clusters alone. A set that turns its grouping on
	// or off registers again, because the pass must learn of it.
	const ownCluster = cluster === undefined ? undefined : clusterAt

	// The view of the pool that this mark reads. The pool keeps the view through a restake of this
	// mark, so a mark that regroups does not divide its ground again against dots that did not move.
	const readNeighbors = useCallback(() => pool.neighbors(id), [pool, id])

	const neighbors = useSyncExternalStore(pool.subscribe, readNeighbors, readNeighbors)

	const resolveSpare = useSyncExternalStore(spare.subscribe, spare.spare, spare.spare)

	const spareAt = useCallback(
		// The identity of the minimum the plat folds these into, so the fallback and
		// the resolver state one rule rather than two. It cannot fire in fact (only a
		// mark that passed a resolver registers this wrapper), but a mark that claims
		// nothing and a mark that never claimed have to answer alike either way.
		(at: MapPoint2D, unitsPerPixel: number) =>
			live.current.ownSpare?.(at, unitsPerPixel) ?? Number.POSITIVE_INFINITY,
		[],
	)

	// Bound here because this hook is the first reader below `MapZoomScaleContext`
	// that already holds the scale (see `MapPlatContextValue.spare` for why the
	// plat cannot bind it itself).
	const spareHere = useCallback(
		(at: MapPoint2D) => resolveSpare(at, unitsPerPixel),
		[resolveSpare, unitsPerPixel],
	)

	const stopAt = useCallback((index: number) => live.current.resolveStop(index), [])

	const indexAt = useCallback((stop: number) => live.current.getIndex?.(stop), [])

	// Registered only by a mark whose stops regroup, a fact fixed per mark kind.
	const ownIndex = getIndex === undefined ? undefined : indexAt

	// The reporters run only in events, so they are stable events: a consumer's
	// inline handler is a fresh identity every render, and it cannot churn the ledger.
	const pick = useStableEvent((stop: number, press: ChartPress) => {
		if (onStopClick !== undefined) onStopClick(id, stop, press)
		else onClick?.(id, press)
	})

	// Registered only where the mark answers a pick, so its presence is the
	// question the plat's tab-stop gate asks. The handler itself is a stable
	// event: this depends on whether there is one, a boolean that changes only when
	// a consumer adds or drops the prop.
	const pickable = onClick !== undefined || onStopClick !== undefined

	const activate = pickable ? pick : undefined

	// The right-click reporter, on the terms of `pick`: a stable event, registered
	// only where the mark answers a right-click.
	const menu = useStableEvent((stop: number) => onContextMenu?.(id, stop))

	const menuable = onContextMenu !== undefined

	const ownMenu = menuable ? menu : undefined

	// Registered only where the mark holds ground, on the same terms as `activate`:
	// its presence is what the plat's resolver asks of an entry, so a dot never
	// measures itself against a mark that holds no face. The wrapper rides the ref,
	// so this depends on whether there is one: a fact fixed per mark kind.
	const budget = ownSpare === undefined ? undefined : spareAt

	// The standing picks, resolved off the live mapper rather than the ref the
	// ledger rides: a refit that regroups a plural mark moves a picked dot, and
	// the halo has to move with it on that same render. The table resolves the
	// picked rows through this same mapper, so a halo and its row cannot disagree.
	const selected = pickedStops(selectedOverlays, id, resolveStop).length > 0

	// The readout text is the one registered field the table draws, so it has to
	// reach the ledger to reach the screen. Held by content rather than by the
	// array's identity: an inline `points` would otherwise re-register on every
	// render, and each registration re-renders this mark (a loop).
	const heldRows = useStableValue(stopRows, sameStopRows)

	useEffect(
		() =>
			register({
				id,
				label,
				kind,
				swatch,
				group,
				slot,
				index: place.index,
				detail,
				stopsAt,
				dotsAt: ownDots,
				clusterAt: ownCluster,
				stopRows: heldRows,
				activate,
				menu: ownMenu,
				spare: budget,
				getStop: stopAt,
				getIndex: ownIndex,
			}),
		[
			register,
			id,
			label,
			kind,
			swatch,
			group,
			slot,
			place.index,
			detail,
			stopsAt,
			ownDots,
			ownCluster,
			heldRows,
			activate,
			ownMenu,
			budget,
			stopAt,
			ownIndex,
		],
	)

	// A mark that leaves the map under the pointer fires no leave, and the keyboard
	// cursor cannot re-anchor on a stop that left the list. So the mark clears a
	// hover target that names it when it unmounts, when the legend puts it away,
	// and when its geometry goes. Otherwise the target names nothing, and the rest
	// of the map stays dimmed behind it. Not keyed on the registration: a mark
	// that registers again after a prop change keeps its hover.
	const shown = drawn && !hidden.has(groupId)

	useEffect(() => {
		if (!shown) return

		return () => {
			const target = get()

			if (target?.kind === 'entry' && target.id === id) set(null, null)
		}
	}, [get, set, id, shown])

	// A plural mark can also lose the one dot under the pointer while the rest of
	// it stays, because the dot left the set or moved where the projection has no
	// image. The target then names a stop that the mark does not draw.
	useEffect(() => {
		const target = get()

		if (target?.kind !== 'entry' || target.id !== id) return

		const stop = resolveStop(target.reported ?? target.stop)

		if (stop === null || drawsStop?.(stop) === false) set(null, null)
	}, [get, set, id, resolveStop, drawsStop])

	const track = useCallback(
		(event: PointerEvent<SVGElement>) => {
			// A touch reads nothing from the map. See `useMapTouchTap`.
			if (event.pointerType === 'touch') return

			set(entryTarget({ id, getIndex: indexAt }, stopFrom(event)), {
				x: event.clientX,
				y: event.clientY,
			})
		},
		[set, id, indexAt],
	)

	// The pointer's route to the reporter the keyboard already reaches through
	// `pick`: one spelling of the call, so an activation cannot come to mean two
	// different things depending on which input made it.
	const clickMark = useCallback(
		(event: MouseEvent<SVGElement>) => pick(stopFrom(event), clickPress(event)),
		[pick],
	)

	// Bubbles, and never prevents default: a wrapping menu still opens, and this
	// only names which mark it opened over.
	const menuMark = useCallback((event: MouseEvent<SVGElement>) => menu(stopFrom(event)), [menu])

	// One handler set per mark, not one per hit shape: each reads its own stop
	// back off the element it fired on, through the same anchor the scroll-settle
	// resolve reads. A plural mark draws one shape per dot, so building these per
	// shape would allocate them by the hundred on every render.
	//
	// The factory itself is held across renders, which is what lets a plural
	// mark's dots sit behind a memo: the memo holds, so the dots never call it
	// again at all. (Each call still returns a fresh object; nothing compares
	// those.) Both reporters are stable events for it: a consumer's inline
	// handler is a fresh identity every render, and what this depends on instead
	// is whether there is one at all (a boolean a consumer changes by adding or
	// dropping the prop).
	const hit = useCallback(
		(stop = 0) => ({
			'data-entry-id': id,
			'data-entry-stop': stop,
			className: pickable ? k.clickable : undefined,
			onPointerEnter: track,
			onPointerMove: track,
			onClick: pickable ? clickMark : undefined,
			onContextMenu: menuable ? menuMark : undefined,
		}),
		[id, pickable, track, clickMark, menuable, menuMark],
	)

	return {
		slot,
		hidden: hidden.has(groupId),
		project,
		spare: spareHere,
		// The resolver, left uncalled (see {@link MapOverlay.neighbors} for why it stays lazy).
		neighbors,
		unitsPerPixel,
		animate,
		order: { index: place.index, count: place.count },
		// Spread, not passed whole: `cn` memoizes on string arguments and sends an
		// array straight to the merge, and this resolves per mark on every crossing.
		dim: cn(...k.group(dimmed)),
		selected,
		onPointerLeave: () => set(null, null),
		hit,
	}
}
