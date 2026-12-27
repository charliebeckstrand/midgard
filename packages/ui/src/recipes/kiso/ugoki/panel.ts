/**
 * Ugoki panel: the motion of the panel of an overlay, and of the dim that
 * follows it (`primitives/panel/panel-travel.ts`). A toast comes in on it too.
 *
 * A panel on an edge slides on a spring. `enter` takes it to its rest, at an
 * open and after a swipe that does not close it. `exit` takes it off the edge,
 * at a close and after a swipe that closes it. A spring starts slowly from rest,
 * so a late first frame skips little of the slide. The exit crosses the edge at
 * speed, so the panel does not stop before it is gone.
 *
 * `fade` is the time in ms of a panel that floats, and of each panel under
 * reduced motion.
 *
 * Layer: kiso · Concern: panel motion
 */

import { duration } from './base'
import { spring } from './spring'

export const panel = {
	enter: spring.page,
	exit: spring.throw,
	fade: duration[150] * 1000,
} as const
