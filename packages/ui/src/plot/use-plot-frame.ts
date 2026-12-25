'use client'

import type { RefCallback, RefObject } from 'react'
import {
	startTransition,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { observeResizeBeforePaint } from '../utilities/observe-resize-before-paint'

/**
 * Frame sizing and measurement for the plot-bearing modules (chart, map). A
 * {@link FrameSizing} policy drives {@link usePlotFrame}, which measures only
 * the axes the policy consumes. It resolves that policy to a concrete box
 * through {@link resolveFrameSizing}. Each module resolves the policy from its
 * own props, through `chartFrameSizing` or `mapFrameSizing`.
 */

/**
 * How a frame's drawing height comes to be. One value drives measurement,
 * observation, and height resolution, so no two places disagree about what the
 * frame needs.
 *
 * `fixed` is an explicit pixel height. `aspect` derives the height from the
 * drawing width by a constant ratio. `aspect-fill` applies a ratio to the
 * whole figure, and the drawing takes the height that the legend leaves.
 * `fill` takes the measured height of the plot box: the free-form case, and
 * the only one where the container height is worth a measurement. `content`
 * derives the height from the width and a pair of margins, for content whose
 * natural shape is not a fixed ratio. A circle boxed by an asymmetric
 * horizontal and vertical margin is one. Its optional `wide` step takes other
 * margins from a pixel width and up. An example is a column of labels beside
 * the circle where the width holds it.
 *
 * A width-derived height (`aspect`, `content`) is a preference. With `cap`, a
 * parent of definite height can make the box shorter than the preference, and
 * the drawing then takes the measured height of the box. `aspect-fill` is
 * always capped, because the figure carries its ratio.
 *
 * @internal
 */
export type FrameSizing =
	| { mode: 'fixed'; height: number }
	| { mode: 'aspect'; ratio: number; cap?: boolean }
	| {
			/**
			 * The ratio governs the whole figure (plot and legend together) through a
			 * CSS `aspect-ratio` the figure wrapper carries. The plot measures the
			 * height that leaves, so the drawing fills it.
			 *
			 * Until that measurement lands it falls back to the full `width / ratio`.
			 * A server render, an explicit `width`, or a test frame therefore resolves
			 * a deterministic height from the width alone. The browser then refines it
			 * to the legend-adjusted remainder. This is the whole-chart ratio a legend
			 * shares: the width-driven twin of the measured box height of `fill`.
			 */
			mode: 'aspect-fill'
			ratio: number
	  }
	| { mode: 'fill' }
	| { mode: 'content'; hMargin: number; vMargin: number; wide?: FrameStep; cap?: boolean }

/**
 * The margins of a `content` frame from `from` px wide and up. Below that width
 * the frame keeps its own margins.
 *
 * @internal
 */
export type FrameStep = { from: number; hMargin: number; vMargin: number }

/** The CSS reserve of one `content` fit: the offset and the floor. */
type ContentReserve = { offset: number; min: number }

/**
 * How a width-derived frame reserves its drawing height from its own width
 * through CSS. The reservation holds the box steady before the width is known,
 * and across every animation replay.
 *
 * `aspect` reserves a `width / height` ratio (CSS `aspect-ratio`). The box of a
 * pixel drawing takes the height of the ratio in whole px, as the measure gives
 * it (`PlotBox`). `content`
 * reserves the affine `max(min, width + offset)` that a bare ratio cannot
 * express. `offset` shifts an `aspect-ratio` of 1, and `min` floors the height
 * where the width-bound radius would otherwise go negative. A narrow box then
 * holds that floor and does not collapse. A `wide` reserve takes over from
 * `from` px wide and up, through a container query. A `fixed` or `fill` frame
 * reserves nothing, because its height is a pixel value the box takes
 * directly.
 *
 * @internal
 */
export type FrameReserve =
	| { mode: 'aspect'; ratio: number }
	| ({ mode: 'content'; wide?: ContentReserve & { from: number } } & ContentReserve)

/** A resolved frame box: the drawing height, and how the box reserves it. @internal */
export type ResolvedFrameSizing = {
	/** The frame's drawing height in px; `0` until the width is measured. */
	height: number
	/**
	 * The height that the policy gives the width, before a cap. It is the same
	 * as `height` when no parent caps the box. A caller reads it for a decision
	 * that changes the chrome around the box, because the capped height moves
	 * with that chrome.
	 */
	natural: number
	/**
	 * How the plot box reserves its height from its own width through CSS. It is
	 * `null` under `fixed`, `fill`, and `aspect-fill`.
	 */
	reserve: FrameReserve | null
}

/** The CSS reserve of a pair of `content` margins. @internal */
function contentReserve({
	hMargin,
	vMargin,
}: {
	hMargin: number
	vMargin: number
}): ContentReserve {
	return { offset: 2 * (vMargin - hMargin), min: 2 * vMargin }
}

/**
 * Applies a {@link FrameSizing} policy: the drawing height, and how the plot
 * box holds it. `aspect` derives the height from the measured `width` and
 * reserves that same ratio through CSS. Taking the height from the box's own
 * width keeps it steady before the width is measured, and across every
 * animation replay. A pixel height off the yet-unmeasured width would collapse
 * to zero and jump. `content` derives from the width too, but its
 * `width → height` is affine (a pair of margins), not a pure ratio. It reserves
 * an `aspect-ratio` of 1 shifted by a constant pixel `offset`. Its box
 * therefore holds as steady as `aspect`, rather than collapsing to a pixel
 * `0`. `fill` takes the measured height of the plot box, `aspect-fill` takes
 * the remainder that the legend leaves, and `fixed` is its own pixel value.
 * None of them reserves anything.
 *
 * A pixel drawing (a chart) takes an `aspect` height and a `fixed` height in
 * whole px, so the prepaint, which rounds its box, draws at the same height.
 * Its `aspect` box takes the same height in CSS, from the width in whole px,
 * so the box and each drawing read one height.
 * A drawing that scales with its box (`exact`, a map) takes the height that the CSS
 * ratio gives the box, with no rounding. The server drawing meets the exact
 * box, so a fit to a rounded height scales the drawing by the rounding. The
 * drawing then moves by a part of a pixel when it changes from the server frame
 * to the measured one.
 *
 * @internal
 */
export function resolveFrameSizing(
	sizing: FrameSizing,
	width: number,
	boxHeight: number,
	exact = false,
): ResolvedFrameSizing {
	if (sizing.mode === 'fixed') return uncapped(drawingLength(sizing.height, exact), null)

	if (sizing.mode === 'fill') return uncapped(boxHeight, null)

	if (sizing.mode === 'aspect-fill') {
		// The figure's CSS aspect-ratio drives the whole-chart height; the plot
		// measures the remainder the legend leaves. Before that measurement lands
		// (a server render, an explicit width, a test frame) fall back to the full
		// `width / ratio`, so the frame draws from the width alone rather than
		// collapsing. The browser refines to the measured remainder once it does.
		const remainder = boxHeight > 0 ? boxHeight : Math.round(width / sizing.ratio)

		return uncapped(width > 0 ? remainder : 0, null)
	}

	if (sizing.mode === 'content') {
		const { wide } = sizing

		const reserve: FrameReserve = {
			mode: 'content',
			...contentReserve(sizing),
			...(wide && { wide: { from: wide.from, ...contentReserve(wide) } }),
		}

		if (width <= 0) return uncapped(0, reserve)

		// height = 2·radius + 2·vMargin and radius = max(0, width/2 − hMargin), so
		// the box is aspect-ratio 1 shifted by `offset`, floored at `min`. It is
		// reserved from the width the same way an aspect ratio is, so it holds
		// before the width is measured and never collapses. The drawing takes the
		// same height and the same step, so the box does not clip it.
		const fit = wide && width >= wide.from ? wide : sizing

		const radius = Math.max(0, width / 2 - fit.hMargin)

		return capped(Math.round(2 * radius + 2 * fit.vMargin), boxHeight, sizing.cap, reserve)
	}

	return capped(aspectHeight(width, sizing.ratio, exact), boxHeight, sizing.cap, {
		mode: 'aspect',
		ratio: sizing.ratio,
	})
}

/** A resolved box that no parent caps. @internal */
function uncapped(height: number, reserve: FrameReserve | null): ResolvedFrameSizing {
	return { height, natural: height, reserve }
}

/**
 * A resolved width-derived box. With `cap`, a measured box shorter than the
 * preference by more than the rounding of a pixel gives the drawing height. A
 * box that is not measured yet (`0`) keeps the preference, so a server render
 * and a test frame draw from the width alone.
 *
 * @internal
 */
function capped(
	natural: number,
	boxHeight: number,
	cap: boolean | undefined,
	reserve: FrameReserve,
): ResolvedFrameSizing {
	const height = cap && boxHeight > 0 && boxHeight < natural - 1 ? boxHeight : natural

	return { height, natural, reserve }
}

/**
 * A length of a drawing: in whole px, or the exact value for a drawing that
 * scales with its box.
 *
 * @internal
 */
function drawingLength(length: number, exact: boolean): number {
	return exact ? length : Math.round(length)
}

/**
 * The height that a `ratio` gives a box `width` px wide ({@link drawingLength}).
 * `0` until the width is measured.
 *
 * @internal
 */
function aspectHeight(width: number, ratio: number, exact: boolean): number {
	return width > 0 ? drawingLength(width / ratio, exact) : 0
}

/**
 * The measuring handle {@link usePlotFrame} returns: a callback ref, so
 * attachment itself re-targets the hook's ResizeObserver whenever React swaps
 * the plot node. It is intersected with the object-ref view whose `.current`
 * readers of the live node keep dereferencing. Those readers are tooltip
 * hit-testing and hover geometry.
 *
 * @internal
 */
export type PlotFrameRef = RefCallback<HTMLDivElement> & RefObject<HTMLDivElement | null>

/** The measured size of a plot frame: whole px, or the exact box of a scaled drawing. @internal */
type FrameSize = { width: number; height: number; containerWidth: number; containerHeight: number }

/**
 * The box of the nearest ancestor of `el` that a frame marks with `marker`. It
 * is `0` on each axis where no ancestor has the mark.
 *
 * @internal
 */
function markedBox(el: HTMLElement, marker: string): { width: number; height: number } {
	const box = el.closest<HTMLElement>(`[${marker}]`)

	return { width: box?.clientWidth ?? 0, height: box?.clientHeight ?? 0 }
}

/** Whether two frame sizes are the same on each axis. @internal */
function sameSize(a: FrameSize, b: FrameSize): boolean {
	return (
		a.width === b.width &&
		a.height === b.height &&
		a.containerWidth === b.containerWidth &&
		a.containerHeight === b.containerHeight
	)
}

/**
 * Resolves a plot frame's drawing size from its {@link FrameSizing} policy. It
 * measures only the dimensions the policy consumes, so a resize re-renders the
 * frame only when it must. An explicit `width` is returned as-is with no
 * measurement, the deterministic path for fixed frames, SSR output, and
 * tests. Otherwise the container's width is measured and the frame fills
 * it. A height is measured only where the policy reads one: the plot box under
 * `fill`, `aspect-fill`, and a capped `aspect` or `content`, and the own box
 * of the frame under `fill` and `aspect-fill`. `fixed` and an uncapped
 * `aspect` or `content` ignore it, so tracking it would re-render the frame on
 * every resize for a value the policy discards. A frame whose
 * size is fully fixed by props observes nothing at all, so a resize never
 * reaches it.
 *
 * A side legend takes a share of an explicit `width`, so the plot box is
 * narrower than that width. With `sharedWidth` set, the plot measures its own
 * width, and the explicit `width` stands only until that measurement lands.
 * A server render and a test frame therefore still draw from the width alone.
 *
 * The frame tracks its container live, with no settle window and no timers.
 * A drawing at the pixel size of the frame (a chart) commits each resize
 * before the paint, through `observeResizeBeforePaint`. A later commit paints
 * the box at the new size around the old drawing, which clips it on each frame
 * that narrows the box. A drawing that scales with its box through its
 * `viewBox` (a map) commits each resize as a transition instead. React
 * coalesces a burst by abandoning renders whose size is already stale. Thus a
 * window drag on a slow frame refits at the pace the machine can afford, and
 * always lands on the final size. A measurement of a node a commit has already
 * detached (a layout branch re-arranged around the plot mid-notification) is
 * skipped rather than committed as zero. The frame therefore holds its last
 * real size until the live node reports one. The mount measurement instead settles in a layout
 * effect that re-runs on each size change. A size can resolve a tier which
 * mounts or drops the header and legend, reflowing the plot the drawing height
 * reads. It reaches its fixed point before the first paint, rather than
 * flashing a size it is about to abandon.
 *
 * @param width - An explicit drawing width, or `undefined` to fill and
 * measure the container.
 * @param sizing - The frame's sizing policy, from `chartFrameSizing` or
 * `mapFrameSizing`.
 * @param sharedWidth - A side legend shares the width with the plot. With an
 * explicit `width`, the plot thus measures the width that remains. The plot
 * also measures the width of the box that it shares (`containerWidth`).
 * @param scaled - The drawing scales with its box through its `viewBox`, so a
 * resize commits as a transition rather than before the paint. The frame is
 * then the exact box, not the box in whole px, so the measured drawing meets
 * the box as the server drawing does.
 * @returns The wrapper `ref` to attach, and the resolved drawing box. The ref
 * is a callback ref that re-targets the observer if React swaps the node, still
 * readable through `.current`. An unmeasured `width` stays `0`, which renders
 * the frame shell without marks for that first paint (server and client agree,
 * so no hydration mismatch).
 *
 * @internal
 */
export function usePlotFrame(
	width: number | undefined,
	sizing: FrameSizing,
	sharedWidth = false,
	scaled = false,
): {
	ref: PlotFrameRef
	width: number
	height: number
	/** The height that the policy gives the width, before a cap ({@link ResolvedFrameSizing.natural}). */
	natural: number
	/**
	 * The frame's own box height, measured from the nearest ancestor marked
	 * `data-plot-fill-container`: the box of a `fill` frame, or the figure of an
	 * `aspect-fill` frame. It is the chrome-independent height a tier decision
	 * can read without the plot's chrome feeding back into it (see the chart
	 * callers). `0` in the other modes, where no such ancestor is marked.
	 */
	containerHeight: number
	/**
	 * The width of the box that the plot shares with a side legend, measured
	 * from the nearest ancestor marked `data-plot-shared-container`. The legend
	 * takes a part of it, but does not change it, so a decision that mounts or
	 * drops the legend can read it without a loop. `0` when the plot does not
	 * share its width, or when no such ancestor is marked.
	 */
	containerWidth: number
	reserve: FrameReserve | null
} {
	// The observed node is state, not a bare ref: measurement and observation
	// must follow the node React attaches, and a layout re-arrangement can
	// recreate the plot element positionally without ever unmounting this hook.
	// An object ref read by policy-keyed effects would keep the observer on the
	// detached node through such a swap: the frame frozen at its last committed
	// size while its CSS box resizes on.
	const [node, setNode] = useState<HTMLDivElement | null>(null)

	const [size, setSize] = useState<FrameSize>({
		width: 0,
		height: 0,
		containerWidth: 0,
		containerHeight: 0,
	})

	// The policy decides what the frame consumes: the width feeds every
	// sizing but `fixed` unless the consumer fixes it directly, and a height
	// feeds only the height-measured cases (`fill` and `aspect-fill`). A side
	// legend takes a share of a fixed width, so that plot measures its own.
	const measureWidth = width === undefined || sharedWidth

	// `fill` and `aspect-fill` both read the height of the plot box. Under
	// `aspect-fill`, it is the remainder that the aspect-ratio of the figure
	// leaves once the legend takes its size. A capped `aspect` or `content` box
	// reads it too, because a parent can make it shorter than its preference.
	const cappedReserve =
		(sizing.mode === 'aspect' || sizing.mode === 'content') && sizing.cap === true

	const measureHeight = sizing.mode === 'fill' || sizing.mode === 'aspect-fill' || cappedReserve

	// A free-form fill frame and an aspect-fill frame measure their own box too:
	// the tier resolves against a height, and the plot's own remainder shifts with
	// the chrome the tier drops, so read the chrome-independent box instead. The
	// box of an aspect-fill figure is its `width / ratio`. A parent of definite
	// height can cap it, and a root that its caller grows can make it taller.
	const measureContainer = sizing.mode === 'fill' || sizing.mode === 'aspect-fill'

	// The size of the plot element. An axis the policy ignores stays 0, so it
	// never re-renders the frame. A pixel drawing reads whole px. A scaled
	// drawing reads the exact box (`getBoundingClientRect`), because the server
	// drawing meets that box, and a rounded frame scales it by the rounding.
	const readSize = useCallback(
		(el: HTMLDivElement): FrameSize | null => {
			// A node the commit just detached (a layout branch re-arranged around
			// the plot) measures 0 × 0: garbage that would flip every size-driven
			// policy downstream (spark shedding, legend placement) and can feed a
			// remount loop. Skip it; the replacement node measures on attach.
			if (!el.isConnected) return null

			// The frame's own box: the nearest ancestor the frame marks. Its height
			// holds steady as the tier mounts or drops the chrome inside it, so a tier
			// read off it can't oscillate the way the plot's chrome-shrunk remainder does.
			const container = measureContainer ? markedBox(el, 'data-plot-fill-container').height : 0

			// The box that the plot shares with a side legend. The legend takes a part
			// of it, but the tier that drops the legend does not change it.
			const shared = sharedWidth ? markedBox(el, 'data-plot-shared-container').width : 0

			const box = scaled ? el.getBoundingClientRect() : null

			return {
				width: measureWidth ? (box?.width ?? Math.round(el.clientWidth)) : 0,
				height: measureHeight ? (box?.height ?? Math.round(el.clientHeight)) : 0,
				containerWidth: shared,
				containerHeight: Math.round(container),
			}
		},
		[measureWidth, measureHeight, measureContainer, sharedWidth, scaled],
	)

	const measures = measureWidth || measureHeight

	// The attachment handle: a callback ref, so React reports every attach and
	// detach into `node`, carrying the object-ref `.current` view consumers read
	// outside the render cycle (tooltip hit-testing, hover geometry). It keeps
	// its identity while the measured axes hold. A frame that measures reads its
	// size as the node attaches, so the first size lands in the render that the
	// attach already costs, not in one more render after it.
	const ref = useMemo<PlotFrameRef>(() => {
		const handle = Object.assign(
			(next: HTMLDivElement | null) => {
				handle.current = next

				setNode(next)

				const measured = next && measures ? readSize(next) : null

				if (measured) setSize((prev) => (sameSize(prev, measured) ? prev : measured))
			},
			{ current: null as HTMLDivElement | null },
		)

		return handle
	}, [readSize, measures])

	// Settle the size before the browser paints, and re-settle on every size
	// change: the mount measure can resolve a tier that mounts or drops the
	// header and legend, reflowing the plot the drawing height is read from, so a
	// single measure would paint the first size, then jump when the reflow
	// re-measures. Re-running on `size` drives that measure → reflow → re-measure
	// chain to a fixed point before the first paint, so the frame never flashes a
	// size it is about to abandon. The chrome-affecting decisions resolve from
	// chrome-independent inputs: an aspect-fill tier from the figure's own
	// `width / ratio`, and a fill frame's spark and legend-row grants from the
	// width alone (see `chartPolicy` callers). So the chain converges rather than
	// oscillating, and the equality-guarded `setSize` stops it once it lands. A
	// layout effect, not passive, so the settle precedes paint the way the
	// legend's own fit measure does, and `node` lands here as state pre-paint
	// too, so a mount or swap measures before the browser shows it. Each run
	// reads the DOM afresh and compares the reading with the committed `size`, so
	// the chain stops at the first reading that matches it.
	useLayoutEffect(() => {
		if (!node || !measures) return

		const next = readSize(node)

		if (next !== null && !sameSize(next, size)) setSize(next)
	}, [node, readSize, measures, size])

	// The size that the drawing shows, so the observer compares a reading with it.
	const shown = useRef(size)

	useLayoutEffect(() => {
		shown.current = size
	}, [size])

	// Observe only while a measured axis feeds the sizing: a fully fixed
	// frame constructs no observer, so a resize never re-renders it. Keyed on
	// `node`, so a swapped plot element re-targets the observer: the detached
	// node is let go and the live one watched. The effect no-ops instead of
	// delegating to `useResizeObserver` because the conditionality is this
	// hook's policy, not the shared hook's contract.
	//
	// A drawing at the pixel size of the frame commits a resize before the paint, so
	// the frame that narrows the box does not clip it, as when a rail slides open
	// beside a chart. The commit costs the same geometry rebuild, in the frame of the
	// resize. A scaled drawing already follows its box in that frame, so its refit
	// rides a transition, and a burst coalesces.
	useEffect(() => {
		if (!node || !measures) return

		if (scaled) {
			const observer = new ResizeObserver(() => {
				startTransition(() => {
					const next = readSize(node)

					if (next !== null) setSize((prev) => (sameSize(prev, next) ? prev : next))
				})
			})

			observer.observe(node)

			return () => observer.disconnect()
		}

		return observeResizeBeforePaint(node, () => {
			const next = readSize(node)

			return next === null || sameSize(next, shown.current) ? undefined : () => setSize(next)
		})
	}, [node, readSize, measures, scaled])

	// The explicit width stands until a shared plot has a measurement.
	const resolvedWidth = width === undefined || (sharedWidth && size.width > 0) ? size.width : width

	const { height, natural, reserve } = resolveFrameSizing(
		sizing,
		resolvedWidth,
		size.height,
		scaled,
	)

	return {
		ref,
		width: resolvedWidth,
		height,
		natural,
		containerHeight: size.containerHeight,
		containerWidth: size.containerWidth,
		reserve,
	}
}
