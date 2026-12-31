/**
 * Ugoki panel: the motion of the panel of an overlay, and of the dim that
 * follows it (`primitives/panel/panel-travel.ts`). A toast comes in on it too.
 *
 * A drawer opens on the faster `drawerEnter` spring. Other slides to rest use
 * `enter`, including a return after a swipe or a reversal of an exit.
 * `exit` takes the panel off the edge,
 * at a close and after a swipe that closes it. The exit crosses the edge at speed,
 * so the panel does not stop before it is gone.
 *
 * `fade` is the time in ms of a panel that floats, and of each panel under
 * reduced motion.
 *
 * Layer: kiso · Concern: panel motion
 */

import { duration } from './base'
import { spring } from './spring'

export const panel = {
	drawerEnter: spring.follow,
	enter: spring.page,
	exit: spring.throw,
	fade: duration[150] * 1000,
} as const
