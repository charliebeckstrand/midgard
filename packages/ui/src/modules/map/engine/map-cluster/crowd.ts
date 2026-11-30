/**
 * How far each drawn dot's pointer target reaches for a mouse, and why it is
 * ever less than the whole. The dot is the topmost thing at its own pixels, so a
 * 44px target over a shape under the dot hides that shape.
 *
 * Two things claim that ground. They are a drawn zone under the dot, and a
 * region layer that answers the pointer. A region layer answers through a
 * readout, a pick, or a menu. A zone and a region are faces, not points, so no
 * line divides the ground between one of them and the dot. The dot can only
 * give reach back evenly, as a smaller radius.
 *
 * Both claims arrive folded into the one budget that the plat hands in. The zone
 * half comes off its ledger, and the region half off the geography under the
 * dot. Both are spelled as a reach, so a new claimant needs nothing new from
 * this pass. {@link markTargets} is where the claims meet, so every dot-shaped
 * mark reads one rule rather than its own.
 *
 * A neighboring dot is not a claimant here. Two dots divide their ground along
 * the line midway between them: `ground.ts` clips both targets there and
 * shrinks neither. That rule holds alike for two dots of one set, for two
 * separate marks, and for a marker pin beside another mark.
 *
 * React-free, like the rest of the engine.
 */

import { clamp } from '../../../../utilities/clamp'
import { POINT_HIT_RADIUS } from '../map-constants'
import type { MapPoint2D } from '../types'

/**
 * One drawn dot the pass measures: where it draws in frame units, and the radius
 * it paints at in device pixels. That radius is a lone dot's, a summary's grade,
 * or a pin's. `null` where the projection has no image for it, which draws
 * nothing and claims nothing.
 *
 * @internal
 */
export type MapDotMark = {
	at: MapPoint2D | null
	radius: number
}

/**
 * The radius each drawn dot's pointer target takes, in device pixels, index for
 * index with the marks handed in. It is the one place every claim on that ground
 * meets.
 *
 * A dot takes the whole finger target where nothing else needs the ground under
 * it, and gives way as something does. That something is a zone or a region
 * that the dot stands on, with only so much room to spare. Each claim arrives as
 * the same measure: a reach in device pixels, `Infinity` where the claimant
 * wants nothing. The answer is therefore that reach, clamped between what the
 * dot paints and the reach a finger takes.
 *
 * A target narrower than its own dot leaves the dot a dead rim. A target wider
 * than the finger target is reach that no pointer asked for. A summary wide
 * enough to hold a long count can paint past the finger target, and then the
 * floor wins: the target is the dot.
 *
 * This is the one place {@link POINT_HIT_RADIUS} means the cap. Every producer
 * below it spells "I claim nothing" as the identity of the minimum instead. A
 * claimant added later therefore needs to know only its own measure.
 *
 * A measure rather than a pair of booleans. A test of whether a dot stands
 * inside a zone has no answer on the boundary. A zone drawn through its own
 * marks puts every one of them exactly there. There, the winding and the
 * concavity of the ring decide a ray cast. A measure of the room has an answer
 * everywhere, and the answer is the same for every dot on one zone. Thus the
 * four corners of one corridor all point alike.
 *
 * @param marks - The drawn dots, in the order they draw.
 * @param spare - How much reach the drawn zones and the region layer leave a mark
 * at a position. It is the plat's own resolver over its ledger, which answers the
 * legend as it toggles. It is already bound to the scale by `useMapOverlay`.
 * @returns The target radius for each dot, in device pixels.
 *
 * @internal
 */
export function markTargets(
	marks: readonly MapDotMark[],
	spare: (at: MapPoint2D) => number,
): number[] {
	return marks.map(({ at, radius }) => {
		// It draws nothing and stands nowhere, so no zone and no region can be
		// asked about it.
		if (at === null) return POINT_HIT_RADIUS

		return clamp(spare(at), radius, Math.max(radius, POINT_HIT_RADIUS))
	})
}
