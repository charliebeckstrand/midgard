'use client'

import type { ReactNode, RefObject } from 'react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useHoverAcrossScroll } from '../../hooks/use-hover-across-scroll'
import { samePoint } from '../../plot/coords'
import { createValueStore } from '../../utilities/emitter'
import { sameElements } from '../../utilities/same-elements'
import type { MapHoverActions, MapHoverState } from './context'
import { MapHoverActionsContext, MapHoverStateContext, MapPointedMarkContext } from './context'
import { targetAt } from './engine/map-hover/anchor'
import type { MapHoverTarget, MapOverlayTarget, MapPointed } from './engine/map-hover/target'
import { sameMark, sameTarget } from './engine/map-hover/target'
import { useMapRegionPreload } from './use-map-region-preload'

/** Props for {@link MapHoverProvider}. @internal */
type MapHoverProviderProps = {
	/**
	 * Whether the pointer can drive the readout or the pointed emphasis; gates the
	 * scroll listener on a stable flag.
	 */
	enabled: boolean
	/** Whether the region paths take the pointer. A switched-off layer gives the scroll-settle resolve no region target. */
	regionsTracked: boolean
	plotRef: RefObject<HTMLDivElement | null>
	/** Whether a region's category is matched and shown: the pointed-emphasis gate. Another region has no legend entry to light. */
	regionActive: (index: number) => boolean
	/**
	 * The ids of the marks that an overlay target names: its own, or each set of a
	 * shared summary. The marks light by it. Hold its identity until the ledger
	 * changes.
	 */
	targetMarks: (target: MapOverlayTarget) => readonly string[]
	/** The legend id under emphasis. It rides the pointed-mark store, so a legend hover renders only the marks it dims or lights. */
	emphasis: string | null
	/** Warms the region the pointer settles on; `undefined` on a plat that asked for no warming. */
	preloadRegion: ((index: number) => void) | undefined
	/**
	 * The identity of the geography that a region target indexes. A change clears
	 * the readout, because a region index means nothing against features it did
	 * not come from. The plot under the provider can remount on the same change,
	 * so the provider is the one place that sees it.
	 */
	subject: unknown
	children: ReactNode
}

/** The readout at rest. @internal */
const NO_HOVER: MapHoverState = { target: null, point: null }

/** The pointed mark at rest: no mark and no emphasis. @internal */
const NO_POINTED: MapPointed = { target: null, marks: [], emphasis: null }

/**
 * Owns the pointer readout and hands it down split three ways:
 *
 * - the stable mover through {@link MapHoverActionsContext}: the marks read it, so
 *   they never repaint as the pointer travels
 * - the live {@link MapHoverState} through its own context, which only the
 *   tooltip reads
 * - the pointed mark through {@link MapPointedMarkContext}, whose identity holds
 *   across a same-mark move so the marks reading it repaint only on discrete
 *   crossings
 *
 * The state sits here, below {@link MapPlat} and around the plot and its legend.
 * A pointer move therefore stays off the plat, the legend, and the region layer. The provider
 * re-renders and its stable `children` bail, so the tooltip is the sole subtree
 * that repaints.
 *
 * @internal
 */
export function MapHoverProvider({
	enabled,
	regionsTracked,
	plotRef,
	regionActive,
	targetMarks,
	emphasis,
	preloadRegion,
	subject,
	children,
}: MapHoverProviderProps) {
	const [state, setState] = useState<MapHoverState>(NO_HOVER)

	// A new geography clears the readout in the render that brings it, so no
	// mark, preload, or tooltip reads the old index against the new features.
	const [stateSubject, setStateSubject] = useState(subject)

	if (stateSubject !== subject) {
		setStateSubject(subject)

		setState(NO_HOVER)
	}

	// Whether a pinch or a wheel zoom holds the readout.
	// See {@link MapHoverActions.hold}.
	const held = useRef(false)

	// The target of the last write that `set` took. See {@link MapHoverActions.get}.
	const hovered = useRef<MapHoverTarget | null>(null)

	const set = useCallback<MapHoverActions['set']>((target, point) => {
		if (held.current && target !== null) return

		hovered.current = target

		// Bail on a no-op so a scroll's repeated clears cost one render, and a
		// page scroll far from this map costs none. A same-mark move keeps the
		// held target's identity (every tracked pointer event builds a fresh
		// target object), so the pointed-mark context below changes only on a
		// crossing, never per pixel.
		setState((prev) => {
			const same = sameTarget(prev.target, target)

			if (same && samePoint(prev.point, point)) return prev

			return { target: same ? prev.target : target, point }
		})
	}, [])

	const hold = useCallback<MapHoverActions['hold']>(
		(on) => {
			held.current = on

			if (on) set(null, null)
		},
		[set],
	)

	const target = state.target

	// Warming reads the target above rather than the gated `pointed` below, and
	// runs here because this is where the pointer and the keyboard cursor already
	// meet: the plat sits above this provider and could not see either.
	useMapRegionPreload(target, preloadRegion)

	// The pointed mark the marks dim against: the hover target, gated so a
	// region outside every live group (no data, or its category toggled
	// off) takes no emphasis; isolating the neutral fill would read as a
	// broken map, the way a chart never dims against a hidden series.
	const pointed =
		target !== null && target.kind === 'region' && !regionActive(target.index) ? null : target

	// The marks read the pointed mark from a store, each for its own answer. The
	// store keeps one identity, so the context holds and a crossing renders only
	// the marks whose answer changed.
	const [pointedStore] = useState(() =>
		createValueStore(
			NO_POINTED,
			(a, b) =>
				a.target === b.target && a.emphasis === b.emphasis && sameElements(a.marks, b.marks),
		),
	)

	// The write pins the mark, the way the chart frame pins its own pointed mark:
	// it names the mark, never the stop within it. A move to another stop of the
	// same mark keeps the held target, so it calls no reader. Without the pin, a
	// sweep across the dots of one plural mark renders every mark (the regions,
	// the range legend, all the overlays) again on each crossing.
	useLayoutEffect(() => {
		const held = pointedStore.get().target

		pointedStore.set({
			target: sameMark(held, pointed) ? held : pointed,
			// Read from the live target, not from the held one: a set can hold a dot of
			// its own and a shared summary, and the two name different marks.
			marks: pointed?.kind === 'entry' ? targetMarks(pointed) : NO_POINTED.marks,
			emphasis,
		})
	}, [pointedStore, pointed, targetMarks, emphasis])

	// The committed target, for a reader that runs after a clear that `set`
	// did not make: the clear of a new geography above.
	useLayoutEffect(() => {
		if (target === null) hovered.current = null
	}, [target])

	const get = useCallback(() => hovered.current, [])

	// The functions keep their identity, so the value does too.
	const actions = useMemo<MapHoverActions>(() => ({ set, get, hold }), [set, get, hold])

	const clear = useCallback(() => set(null, null), [set])

	// A scroll slides the marks under a stationary pointer without firing a pointer
	// event; recompute at its last position once the scroll settles, reading the
	// mark now under it straight off the DOM: a synthetic move never reaches the
	// region handlers.
	const resolveAt = useCallback(
		(clientX: number, clientY: number) => {
			const plot = plotRef.current

			const under = plot === null ? null : document.elementFromPoint(clientX, clientY)

			if (plot === null || under === null || !plot.contains(under)) {
				set(null, null)

				return
			}

			const mark = targetAt(under)

			// A region layer that takes no pointer reads as the ocean here, as it does
			// to the pointer. Its paths stay hit-testable, but they have no handlers.
			const target = mark?.kind === 'region' && !regionsTracked ? null : mark

			// Over the plat but between marks (the ocean) reads nothing.
			set(target, target === null ? null : { x: clientX, y: clientY })
		},
		[plotRef, regionsTracked, set],
	)

	useHoverAcrossScroll(enabled, clear, resolveAt)

	return (
		<MapHoverActionsContext value={actions}>
			<MapPointedMarkContext value={pointedStore}>
				<MapHoverStateContext value={state}>{children}</MapHoverStateContext>
			</MapPointedMarkContext>
		</MapHoverActionsContext>
	)
}
