/**
 * The room that the ground under a dot leaves its target, and the rule that sizes the target from
 * it. The plat folds the claims of the region layer and of each visible zone into one resolver, and
 * gives it out as a store. Each dot-shaped mark reads the resolver at its own position and gives
 * the answer to {@link dotTarget}.
 *
 * A neighboring dot is not a claim here. Two dots divide their ground along the line midway between
 * them: `map-cluster/ground.ts` clips both targets there and shrinks neither.
 *
 * React-free, like the rest of the engine.
 */

import { clamp } from '../../../../utilities/clamp'
import { createEmitter } from '../../../../utilities/emitter'
import { POINT_HIT_RADIUS } from '../map-constants'
import type { MapPoint2D } from '../types'

/**
 * How much reach the ground leaves a mark at a frame position, in device pixels.
 * It is `Infinity` where nothing claims ground, which is the identity of the
 * minimum that the plat folds each claim into (`map-plat.tsx`).
 *
 * @internal
 */
export type MapSpareResolver = (at: MapPoint2D, unitsPerPixel: number) => number

/**
 * The radius of the pointer target of one drawn dot, in device pixels.
 *
 * A dot takes the whole finger target where nothing needs the ground under it, and gives way where
 * a zone or a region under it has only so much room to spare. The target is that room, clamped
 * between what the dot paints and the reach of a finger. A target narrower than its dot leaves the
 * dot a dead rim. A target wider than the finger target is reach that no pointer asked for. A
 * summary wide enough to hold a long count can paint past the finger target, and then the floor
 * wins: the target is the dot.
 *
 * This is the one place where {@link POINT_HIT_RADIUS} is the cap. Each claim below it spells "I
 * claim nothing" as `Infinity`, so a claim added later needs to know only its own measure.
 *
 * The claim is a measure, not a test of whether the dot is inside a zone. Such a test has no answer
 * on the boundary, and a zone drawn through its own marks puts each of them there. A measure has an
 * answer everywhere, and it is the same for each dot on one zone.
 *
 * @param radius - What the dot paints out to, in device pixels: a lone dot, a summary, or a pin.
 * @param room - What the ground under the dot spares it: the {@link MapSpareResolver} at the dot.
 * @returns The target radius, in device pixels.
 * @internal
 */
export function dotTarget(radius: number, room: number): number {
	return clamp(room, radius, Math.max(radius, POINT_HIT_RADIUS))
}

/**
 * The resolver of a plat, as a store that a mark reads through `useSyncExternalStore`.
 *
 * @remarks
 * The plat makes a new store each time the anchors of its ledger (`sameAnchors`), its toggles, or
 * its region layer change. A zone whose ground changes changes none of these. It registers its
 * budget behind a stable getter, so that a redrawn zone does not write the ledger again
 * (`MapOverlayEntry.spare`). The zone therefore calls {@link MapSpareStore.reground} when its
 * budget changes. The store then gives its readers a new resolver, and each dot measures its
 * target again.
 *
 * @internal
 */
export type MapSpareStore = {
	/**
	 * The snapshot: the resolver. The identity of this function changes with each reground, so a
	 * reader can hold its result in a memo.
	 */
	spare: () => MapSpareResolver
	/** Calls `listener` after each reground, and returns the unsubscribe. */
	subscribe: (listener: () => void) => () => void
	/** Records that the budget of a zone changed. */
	reground: () => void
}

/**
 * A new {@link MapSpareStore} over the resolver of a plat.
 *
 * @param resolve - The resolver, which reads the live budget of each zone.
 * @returns The store.
 * @internal
 */
export function createSpareStore(resolve: MapSpareResolver): MapSpareStore {
	const changed = createEmitter()

	let spare = resolve

	return {
		spare: () => spare,
		subscribe: changed.subscribe,
		reground: () => {
			spare = (at, unitsPerPixel) => resolve(at, unitsPerPixel)

			changed.emit()
		},
	}
}
