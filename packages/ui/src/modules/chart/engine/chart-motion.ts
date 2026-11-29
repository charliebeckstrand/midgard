/**
 * The single source of truth for chart mount animations. It holds every reveal
 * a cartesian or radial chart plays as it first draws:
 *
 * - The line drawing itself.
 * - The area wash fading in behind it.
 * - The point pop.
 * - The bars growing from the baseline.
 * - The reference rules rising to their value.
 * - The pie sweeping round.
 *
 * It also holds the timing of the pie's legend toggle ({@link SLICE_MORPH}),
 * which moves the slices to their new shares after the first draw.
 *
 * Both the timing specs and the orientation-aware transform builders live here,
 * so an animated renderer reads a reveal rather than re-deriving one. The
 * shared draw / fade / pop / grow timings read from the ugoki `mark` family.
 * The charts, Sparkline, and maps animating side by side therefore stay one
 * motion family.
 *
 * The value-axis reveals key on {@link ChartOrientation} exactly as the
 * coordinate transpose in `chart-orientation` does: vertical runs the value axis
 * up y, horizontal along x. Each reveals from the zero baseline in the direction
 * its value points. A bar grows toward its value, and a reference rule slides
 * toward its own, so both agree on the axis and the sign. The builders return
 * plain motion targets and carry no `motion/react` import. This module therefore
 * stays a pure spec the renderers consume, and the mapping is unit-testable in
 * isolation.
 *
 * A data change replays the reveal out-then-in. The marks run their reveal in
 * reverse. A bar shrinks back to its baseline, a line un-draws, a point pops
 * out, the pie un-sweeps, and a value label fades. The incoming data then reveals
 * normally, the way AG Charts re-animated on a data update. The exit *target* of
 * every mark is the `initial` state it reveals from, so this module adds no new
 * geometry. It adds only the reverse *timings* below, quicker and delay-free, so
 * the outgoing marks clear before the incoming reveal begins. It also adds the
 * {@link seriesDataKey} signature an animated renderer swaps its generation on.
 *
 * A legend toggle that hides a series plays the same exit for that series
 * alone. The layout holds the place of the series for the longest exit of its
 * marks, so the rest of the chart moves only after the series leaves.
 */

import { k } from '../../../recipes/kata/chart'
import type { ChartOrientation } from './chart-orientation'

// The shared draw / fade / pop / grow timings read from the ugoki `mark` family
// (via `kata/chart`), the same source the Sparkline and the map module read.
// The chart-only timings compose from the same tempo primitives, so the
// data-viz surfaces animating side by side read as one family.

const { duration, ease, mark } = k.motion

/** Line-draw stroke reveal (`pathLength` 0 → 1). @internal */
export const LINE_DRAW = mark.draw

/** Area wash fade, trailing the line so it fills in as the stroke crosses it. @internal */
export const AREA_FADE = mark.fade

/** Point-marker pop, held until the line has finished drawing. @internal */
export const POINT_POP = mark.land

/** Per-bar grow from the zero baseline. @internal */
export const BAR_GROW = mark.grow

/** Delay step between adjacent bar groups, so they rise in sequence. @internal */
const BAR_STAGGER = mark.stagger

/**
 * The longest a run of bars staggers its grow, in seconds. A run of more bars
 * than the step fits in it shortens the step, so the run still rises in order
 * but in one beat. The map caps its point stagger in the same way.
 *
 * @internal
 */
const BAR_STAGGER_SPAN = 0.6

/**
 * The grow delay of the bar at `index` in a run of `count` bars: the
 * {@link BAR_STAGGER} step, shortened so the run spans at most
 * {@link BAR_STAGGER_SPAN}.
 *
 * @internal
 */
export function barGrowDelay(index: number, count: number): number {
	return index * (count > 1 ? Math.min(BAR_STAGGER, BAR_STAGGER_SPAN / (count - 1)) : BAR_STAGGER)
}

/**
 * Reference-rule rise: the rule slides in along the value axis from the baseline
 * to its value, in the direction its value points. That is the way the matching
 * bar grows. Held a beat so it lands as the marks settle.
 * @internal
 */
export const REFERENCE_RISE = {
	duration: duration[500],
	ease: ease.out,
	delay: duration[200],
} as const

/**
 * The pie's reveal: the disc wipes in clockwise from the top (`pathLength`
 * 0 → 1 on a masking stroke). The pie therefore draws itself around its angular
 * axis, the way the line draws itself along x.
 *
 * @internal
 */
export const SLICE_SWEEP = { duration: duration[800], ease: ease.inOut } as const

/** Label fade-in as the sweep passes its slice. @internal */
export const SLICE_FADE = { duration: duration[300], ease: ease.out } as const

/**
 * The pie's legend toggle: each slice turns from its old angles to its new
 * ones. A hidden slice shrinks to nothing where it stands, and a shown slice
 * grows from its own place. The labels fade in again when it ends.
 *
 * @internal
 */
export const SLICE_MORPH = { duration: duration[500], ease: ease.inOut } as const

// Reverse timings for the data-change exit: the outgoing marks running their
// reveal backwards. Each is quicker than its reveal and carries no delay, so an
// outgoing generation clears fully before the incoming one begins (the
// `mode="wait"` sequence the marks layer orchestrates), rather than dragging its
// stagger and hold beats into the transition.

/** Bar shrink back to the baseline: the reverse of {@link BAR_GROW}. @internal */
export const BAR_SHRINK = { duration: duration[300], ease: ease.in } as const

/** Line un-draw (`pathLength` 1 → 0): the reverse of {@link LINE_DRAW}. @internal */
export const LINE_UNDRAW = { duration: duration[400], ease: ease.inOut } as const

/** Area wash fade-out: the reverse of {@link AREA_FADE}. @internal */
export const AREA_UNFADE = { duration: duration[300], ease: ease.in } as const

/** Point-marker pop-out: the reverse of {@link POINT_POP}. @internal */
export const POINT_UNPOP = { duration: duration[200], ease: ease.in } as const

/**
 * The fade of a value label or a callout, as the motion props of its `m`
 * element. It fades in on the beat of the point markers, after its mark grows,
 * and fades out with {@link POINT_UNPOP}.
 *
 * @internal
 */
export const LABEL_FADE = {
	initial: { opacity: 0 },
	animate: { opacity: 1 },
	exit: { opacity: 0, transition: POINT_UNPOP },
	transition: POINT_POP,
}

/** {@link LABEL_FADE} at rest on the first render, for a reduced-motion preference. @internal */
export const LABEL_FADE_STILL = { ...LABEL_FADE, initial: false }

/**
 * Reference-rule fall: the reverse of {@link REFERENCE_RISE}. A rule toggled off
 * through its legend chip slides back to the baseline and fades as it goes.
 * @internal
 */
export const REFERENCE_FALL = { duration: duration[300], ease: ease.in } as const

/** Pie un-sweep (`pathLength` 1 → 0): the reverse of {@link SLICE_SWEEP}. @internal */
export const SLICE_UNSWEEP = { duration: duration[500], ease: ease.inOut } as const

/** Pie label / callout fade-out: the reverse of {@link SLICE_FADE}. @internal */
export const SLICE_UNFADE = { duration: duration[200], ease: ease.in } as const

/**
 * Whether the value axis runs vertically for this orientation. It is the one
 * place the mount reveals decide which screen axis to animate. It mirrors the
 * coordinate transpose the rest of the frame reads from `chart-orientation`.
 *
 * @internal
 */
function valueVertical(orientation: ChartOrientation): boolean {
	return orientation === 'vertical'
}

/**
 * The mount grow for one bar: it scales in along the value axis from its
 * baseline end. That is up y for vertical (origin the bottom of a positive
 * bar), and out x for horizontal (origin the left of a positive bar).
 *
 * @internal
 */
export function barGrow(orientation: ChartOrientation, positive: boolean) {
	return valueVertical(orientation)
		? { initial: { scaleY: 0 }, animate: { scaleY: 1 }, style: { originY: positive ? 1 : 0 } }
		: { initial: { scaleX: 0 }, animate: { scaleX: 1 }, style: { originX: positive ? 0 : 1 } }
}

/**
 * The mount reveal for one cell bar (`cells` of BarChart). A scale would squash
 * each cell, so a clip opens along the value axis from the baseline end
 * instead. The clip takes the fill box of the bar, the box of its lit cells. An
 * SVG element with no box keyword clips against the view box, so the steps of
 * {@link cellSteps} would not meet the gaps between the cells.
 *
 * @internal
 */
export function cellReveal(orientation: ChartOrientation, positive: boolean) {
	const shown = 'inset(0% 0% 0% 0%) fill-box'

	if (valueVertical(orientation)) {
		return {
			initial: {
				clipPath: positive ? 'inset(100% 0% 0% 0%) fill-box' : 'inset(0% 0% 100% 0%) fill-box',
			},
			animate: { clipPath: shown },
		}
	}

	return {
		initial: {
			clipPath: positive ? 'inset(0% 100% 0% 0%) fill-box' : 'inset(0% 0% 0% 100%) fill-box',
		},
		animate: { clipPath: shown },
	}
}

/**
 * The ease of a {@link cellReveal}: it moves in `count` even steps, so the clip
 * stops only in the gaps between cells, and each cell lights whole.
 *
 * @internal
 */
export function cellSteps(count: number): (progress: number) => number {
	const steps = Math.max(1, count)

	return (progress) => Math.ceil(progress * steps) / steps
}

/**
 * The mount rise for one reference rule: it slides in along the value axis from
 * the baseline to its value. `offset` is the signed gap from the value back to
 * the baseline. Its sign points the reveal the way the value does: up or down
 * for vertical, right or left for horizontal. A rule therefore animates like
 * the bar that would reach it.
 *
 * @internal
 */
export function referenceRise(orientation: ChartOrientation, offset: number) {
	return valueVertical(orientation)
		? { initial: { y: offset }, animate: { y: 0 } }
		: { initial: { x: offset }, animate: { x: 0 } }
}

/** One float, seen as its two 32-bit words, for {@link seriesDataKey}. @internal */
const FLOAT = new Float64Array(1)

/** The two words of {@link FLOAT}. @internal */
const WORDS = new Uint32Array(FLOAT.buffer)

/** A word that no finite float writes into its high half, which stands for `null`. @internal */
const NULL_WORD = 0x7ff80001

/**
 * A stable signature of a chart's resolved series values. It is the generation
 * key an animated renderer swaps on to replay its reveal out-then-in when the
 * data changes. It reads the *values*, not the drawn geometry. It therefore
 * holds through a resize (same numbers at new coordinates), and a legend toggle
 * (the caller feeds every series, visible or not). It changes only when the
 * underlying data does.
 *
 * @remarks Two 32-bit hashes over the bits of each value, not a joined string.
 * Each chart render reads the key, so a string of every value cost a
 * conversion for each point and a key the size of the data. Each row folds its
 * length in first, so `[[1], [2]]` and `[[1, 2]]` differ. A `null` gap folds a
 * word that no number writes, so a value going missing counts as a change. A
 * collision only skips one replay of the reveal.
 * @internal
 */
export function seriesDataKey(values: readonly (readonly (number | null)[])[]): string {
	let a = 0x811c9dc5

	let b = 0x9747b28c

	for (const row of values) {
		a = Math.imul(a ^ row.length, 0x01000193)

		b = Math.imul(b ^ row.length, 0x5bd1e995)

		for (const value of row) {
			let high = NULL_WORD

			let low = 0

			if (value !== null) {
				// Adds zero so -0 keys as 0, which reads the same.
				FLOAT[0] = value + 0

				low = WORDS[0] as number

				high = WORDS[1] as number
			}

			a = Math.imul(Math.imul(a ^ low, 0x01000193) ^ high, 0x01000193)

			b = Math.imul(Math.imul(b ^ high, 0x5bd1e995) ^ low, 0x5bd1e995)
		}
	}

	return `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`
}

/**
 * The generation key of animated content that has no data signature. A
 * constant, so the generation never swaps and the content reconciles in place.
 *
 * @internal
 */
export const STATIC_GENERATION = 'static'
