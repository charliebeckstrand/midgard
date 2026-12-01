/**
 * Ugoki mark: the shared data-viz mark-reveal family, the timings charts,
 * sparklines, and maps draw their marks in with. The three animating side
 * by side therefore read as one motion family. Only timings at least two
 * data-viz surfaces share live here. Each module composes its own reveals in
 * its timing spec: slice sweep, marker sequence, the reverse exit timings. They
 * come from the tempo primitives its kata's `motion` re-exposes.
 *
 * Layer: kiso · Concern: data-viz mark reveals
 */

import { duration, ease } from './base'

/** The reveal of a line or a route stroke (`pathLength` 0 → 1). */
const draw = { duration: duration[700], ease: ease.inOut } as const

/** Point-marker pop tempo; consumers hold it (`land`) or stagger it. */
const pop = { duration: duration[250], ease: ease.out } as const

/** Delay step between adjacent marks, so a run reveals in sequence. */
const STAGGER = 0.05

/**
 * The longest that a run of marks staggers its reveal, in seconds. A run of more
 * marks than the step fits in shortens the step, so the run still reveals in
 * order, but in one beat.
 */
const STAGGER_SPAN = 0.6

/**
 * The reveal delay of the mark at `index` in a run of `count` marks: the
 * {@link STAGGER} step, shortened so the run spans at most
 * {@link STAGGER_SPAN}. Each staggered reveal of a chart, a sparkline, or a map
 * uses it. A delay never stops at a cap, so the last marks of a long run do not
 * reveal all at once.
 *
 * @param index - The place of the mark in the run, from 0.
 * @param count - The number of marks in the run.
 */
function staggerDelay(index: number, count: number): number {
	return index * (count > 1 ? Math.min(STAGGER, STAGGER_SPAN / (count - 1)) : STAGGER)
}

export const mark = {
	draw,
	/** Area wash fade, trailing the draw so it fills in as the stroke crosses it. */
	fade: { duration: duration[500], delay: duration[150], ease: ease.out },
	pop,
	/** The pop held until the draw has finished: the line's end-point landing. */
	land: { ...pop, delay: draw.duration },
	/** The growth of each bar from the zero baseline. */
	grow: { duration: duration[400], ease: ease.out },
	/** The stagger of a run of marks, so they reveal in sequence. */
	stagger: {
		/** The longest that a run takes to start its last mark, in seconds. */
		span: STAGGER_SPAN,
		delay: staggerDelay,
	},
} as const
