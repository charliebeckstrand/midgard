/**
 * Ugoki spring: the spring vocabulary, keyed by character. Each entry is a
 * complete Framer `transition` value. A kata exposes the one its unit moves
 * on, so every spring in the system is named and tuned here.
 *
 * Layer: kiso · Concern: spring transitions
 */

export const spring = {
	/** Fluid glide: the travel of a `Mark`, and a `layoutId` morph. */
	slide: { type: 'spring', stiffness: 300, damping: 30 },
	/**
	 * A page that slides into the box of the page before it, such as a tab panel.
	 * It is about as fast as `slide`, but it is critically damped. The box clips
	 * its content, so an overshoot cuts the border of content at the edge.
	 */
	page: { type: 'spring', stiffness: 400, damping: 40 },
	/** Close follow with no give: a `Mark` that keeps up with a flow of text, such as a read-along. */
	follow: { type: 'spring', stiffness: 900, damping: 60 },
	/** Soft settle onto a value: the progress bar and gauge sweeping to their fill. */
	settle: { type: 'spring', stiffness: 100, damping: 20 },
	/** Stack reflow: neighbors re-packing after a toast dismissal. */
	reflow: { type: 'spring', stiffness: 500, damping: 25 },
	/** Snappy, lightly-damped glide: settles fast with a touch of give, not a bounce. */
	snap: { type: 'spring', stiffness: 600, damping: 38 },
	/**
	 * A panel traveling between two content heights: the drawer growing or
	 * shrinking to what it now holds.
	 *
	 * Overdamped, where most of the vocabulary gives. The edge carries the
	 * content with it, so an overshoot is not a flourish here. Past the target on
	 * the way in it clips what the panel is arriving at. On the way out it opens a
	 * strip of nothing under the last line.
	 */
	fit: { type: 'spring', stiffness: 260, damping: 34 },
	/** A panel that a swipe throws off its edge: critically damped, so it keeps the speed of the finger and does not turn. */
	throw: { type: 'spring', stiffness: 160, damping: 25.3 },
	/**
	 * The pan of the page that iOS runs with its on-screen keyboard, measured on an
	 * iPhone. iOS reports the pan about 0.03 s after it starts, so the spring starts
	 * at that time.
	 */
	pan: { type: 'spring', stiffness: 400, damping: 40, delay: -0.03 },
} as const
