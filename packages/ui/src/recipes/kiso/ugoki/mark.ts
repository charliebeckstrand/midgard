/**
 * Ugoki mark: the shared data-viz mark-reveal family, the timings charts,
 * sparklines, and maps draw their marks in with. The three animating side
 * by side therefore read as one motion family. Only timings at least two
 * data-viz surfaces share live here, with the CSS entry of each shared reveal
 * (`entry`). Each module composes its own reveals in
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
	/**
	 * The CSS entry of each reveal above, for a mark that mounts in an entry
	 * window (`useEntryWindow`). Each class acts only through `in-data-entry`:
	 * the transition, and the `@starting-style` that it leaves. The timing of
	 * each class is the timing of its reveal, and `chart-entry.test.ts` holds
	 * the two equal. A from state that Motion also writes inline at rest takes
	 * `!`, because an inline style beats a `@starting-style` rule.
	 */
	entry: {
		/**
		 * The grow of a bar from its baseline end: {@link mark.grow}. The bar gives
		 * its origin, and its delay in the {@link mark.stagger} as `--mark-delay`.
		 * The delay acts only in the window, so a later change of the bar does not
		 * wait for it.
		 */
		bar: {
			grow: {
				transition:
					'motion-safe:in-data-entry:[transition:scale_400ms_cubic-bezier(0,0,0.58,1)_var(--mark-delay,0s)]',
				from: {
					vertical: 'motion-safe:in-data-entry:starting:[scale:1_0]',
					horizontal: 'motion-safe:in-data-entry:starting:[scale:0_1]',
				},
			},
		},
		/**
		 * The draw of a solid line along its own length: {@link mark.draw}. The
		 * line has a `pathLength` of 1. The dash starts at zero length, so the
		 * stroke paints only the cap at its start. Its gap starts at 2, longer than
		 * the line, so no second dash paints a cap at the end. The line rests at a
		 * whole dash (`1 1`), because no dash (`none`) does not interpolate. A line
		 * that waits for another mark gives its delay as `--mark-delay`.
		 */
		line: {
			draw: [
				'motion-safe:in-data-entry:[transition:stroke-dasharray_700ms_cubic-bezier(0.42,0,0.58,1)_var(--mark-delay,0s)]',
				'motion-safe:in-data-entry:starting:[stroke-dasharray:0_2]',
			],
		},
		/** The fade of an area wash: {@link mark.fade}. */
		area: {
			fade: [
				'motion-safe:in-data-entry:[transition:opacity_500ms_cubic-bezier(0,0,0.58,1)_150ms]',
				'motion-safe:in-data-entry:starting:opacity-0!',
			],
		},
		/**
		 * The pop of a disc from its center, with no line to wait for:
		 * {@link mark.pop}. A disc in a run gives its delay in the
		 * {@link mark.stagger} as `--mark-delay`.
		 */
		disc: {
			pop: [
				'motion-safe:in-data-entry:[transition:scale_250ms_cubic-bezier(0,0,0.58,1)_var(--mark-delay,0s)]',
				'motion-safe:in-data-entry:starting:[scale:0]',
				'[transform-box:fill-box] origin-center',
			],
		},
		/** The pop of a point marker, after its line draws: {@link mark.land}. */
		point: {
			pop: [
				'motion-safe:in-data-entry:[transition:scale_250ms_cubic-bezier(0,0,0.58,1)_700ms,opacity_250ms_cubic-bezier(0,0,0.58,1)_700ms]',
				'motion-safe:in-data-entry:starting:[scale:0]',
				'motion-safe:in-data-entry:starting:opacity-0!',
				'[transform-box:fill-box] origin-center',
			],
		},
	},
} as const
